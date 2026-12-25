package floci

import (
	"cmp"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"os"
	"path"
	"path/filepath"
	"slices"
	"sort"
	"strconv"
	"strings"

	"github.com/hashicorp/hcl/v2"
	"github.com/hashicorp/hcl/v2/hclsyntax"
	"github.com/zclconf/go-cty/cty"
)

// Provider is a provider block of the project that must be redirected.
type Provider struct {
	Name        string   // as written: google-beta also belongs to google
	Alias       string   // "" = default
	Credentials []string // arguments of ownCredentials it sets
}

// Layout describes how the staging copy redirects the project to the emulators.
type Layout struct {
	Clouds    []string              // clouds in use, in the order of clouds
	Providers map[string][]Provider // provider blocks found, by cloud
	OCISource bool                  // the project says where the oci provider comes from
}

// Generated reports whether the project uses cloud without a provider block.
func (l Layout) Generated(cloud string) bool { return len(l.Providers[cloud]) == 0 }

// Isolated reports whether Terraform must run in a container without internet.
func (l Layout) Isolated() bool { return isolated(l.Clouds) }

// Target is the emulator a staging copy is redirected to.
type Target struct {
	Emulator string
	Endpoint string // of AWS, seen from this computer
	CABundle string // certificate for https endpoints ("" for Floci)
}

const valuesFile = "zz_terradock.auto.tfvars.json"

// Stage replaces the .tf and tfvars files in dir with the project files, the
// project's own tfvars, the values entered in TerraDock and the emulator
// overrides. State, lock and .terraform data in dir are kept between runs.
func Stage(dir string, files map[string]string, target Target, tfvars map[string]string, values map[string]string) (Layout, error) {
	layout, err := inspect(files)
	if err != nil {
		return layout, err
	}
	if layout.Clouds, err = usedClouds(dir, files, target.Emulator); err != nil {
		return layout, err
	}
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return layout, errors.New("no se pudo preparar la copia de trabajo")
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		return layout, errors.New("no se pudo leer la copia de trabajo")
	}
	for _, entry := range entries {
		if !entry.IsDir() && (strings.HasSuffix(entry.Name(), ".tf") || strings.HasSuffix(entry.Name(), ".tf.json") || isTFVars(entry.Name())) {
			if err := os.Remove(filepath.Join(dir, entry.Name())); err != nil {
				return layout, errors.New("no se pudo limpiar la copia de trabajo")
			}
		}
	}
	for name, body := range files {
		if name == overrideFile || name == providerFile || filepath.Base(name) != name {
			return layout, fmt.Errorf("nombre de archivo no permitido: %s", name)
		}
		if err := os.WriteFile(filepath.Join(dir, name), []byte(body), 0o600); err != nil {
			return layout, errors.New("no se pudo escribir la copia de trabajo")
		}
	}
	for name, body := range tfvars {
		if !isTFVars(name) || name == valuesFile || filepath.Base(name) != name {
			continue
		}
		if err := os.WriteFile(filepath.Join(dir, name), []byte(body), 0o600); err != nil {
			return layout, errors.New("no se pudo copiar las variables del proyecto")
		}
	}
	if len(values) > 0 {
		encoded := map[string]any{}
		for name, value := range values {
			var parsed any
			// Numbers, booleans, lists and objects may be typed as JSON.
			if json.Unmarshal([]byte(value), &parsed) == nil {
				encoded[name] = parsed
			} else {
				encoded[name] = value
			}
		}
		body, _ := json.MarshalIndent(encoded, "", "  ")
		if err := os.WriteFile(filepath.Join(dir, valuesFile), body, 0o600); err != nil {
			return layout, errors.New("no se pudo escribir las variables")
		}
	}
	endpoint := target.Endpoint
	if layout.Isolated() {
		endpoint = awsInside
	}
	override, provider := Overrides(layout, endpoint, target.CABundle)
	if err := os.WriteFile(filepath.Join(dir, overrideFile), []byte(override), 0o600); err != nil {
		return layout, errors.New("no se pudo escribir la configuración del emulador")
	}
	if provider != "" {
		if err := os.WriteFile(filepath.Join(dir, providerFile), []byte(provider), 0o600); err != nil {
			return layout, errors.New("no se pudo escribir la configuración del emulador")
		}
	}
	return layout, nil
}

// cloudBlocks calls visit for every top-level block that belongs to a cloud
// provider, in file order. Files with errors are read as far as possible.
func cloudBlocks(files map[string]string, visit func(file, provider string, block *hclsyntax.Block)) {
	for _, name := range slices.Sorted(maps.Keys(files)) {
		parsed, _ := hclsyntax.ParseConfig([]byte(files[name]), name, hcl.InitialPos)
		if parsed == nil {
			continue
		}
		for _, block := range parsed.Body.(*hclsyntax.Body).Blocks {
			if len(block.Labels) == 0 {
				continue
			}
			switch block.Type {
			case "provider", "resource", "data", "ephemeral":
				visit(name, providerOf(block.Labels[0]), block)
			}
		}
	}
}

// providerOf returns the provider in a resource type or provider name:
// azurerm_subnet → azurerm, google-beta → google.
func providerOf(name string) string {
	name, _, _ = strings.Cut(name, "_")
	name, _, _ = strings.Cut(name, "-")
	return name
}

// otherClouds are the providers that reach a real account and that no
// emulator here simulates.
var otherClouds = map[string]string{
	"azuread": "Microsoft Entra ID", "azapi": "Azure con el provider azapi", "googleworkspace": "Google Workspace",
}

// usedClouds lists the clouds a project needs simulated: the ones in its files
// and the ones it left deployed in dir. It fails when one of them would reach
// a real account, because the emulator does not simulate it.
func usedClouds(dir string, files map[string]string, emulator string) ([]string, error) {
	found := map[string]bool{}
	var refused error
	cloudBlocks(files, func(file, provider string, _ *hclsyntax.Block) {
		found[provider] = true
		switch {
		case refused != nil:
		case otherClouds[provider] != "":
			refused = fmt.Errorf("%s declara recursos de %s, que los emuladores no simulan: Terraform los crearía en tu cuenta real, así que TerraDock no lo ejecuta", file, otherClouds[provider])
		case emulator == EmulatorAWS && provider != cloudAWS && slices.Contains(clouds, provider):
			refused = fmt.Errorf("AWS Emulator solo simula AWS y %s declara recursos de %s; elige Floci, que simula las dos nubes", file, cloudNames[provider])
		}
	})
	if refused != nil {
		return nil, refused
	}
	// Removing the last Azure resource from the files still needs its
	// provider, to delete it from the emulator.
	var state struct {
		Resources []struct {
			Provider string `json:"provider"`
		} `json:"resources"`
	}
	if data, err := os.ReadFile(filepath.Join(dir, "terraform.tfstate")); err == nil && json.Unmarshal(data, &state) == nil {
		for _, resource := range state.Resources {
			// provider["registry.terraform.io/hashicorp/azurerm"].west
			if parts := strings.Split(resource.Provider, `"`); len(parts) == 3 {
				found[providerOf(path.Base(parts[1]))] = true
			}
		}
	}
	var used []string
	for _, cloud := range clouds {
		if found[cloud] {
			used = append(used, cloud)
		}
	}
	if len(used) == 0 {
		used = []string{cloudAWS}
	}
	return used, nil
}

// checkInstalled refuses to go on when init installed the provider of a cloud
// that the staging copy does not redirect: a module brought it.
func checkInstalled(dir string, used []string) error {
	data, err := os.ReadFile(filepath.Join(dir, ".terraform.lock.hcl"))
	if errors.Is(err, os.ErrNotExist) {
		return nil // the project needs no provider
	}
	if err != nil {
		return errors.New("no se pudo comprobar qué providers usa el proyecto")
	}
	parsed, diags := hclsyntax.ParseConfig(data, ".terraform.lock.hcl", hcl.InitialPos)
	if diags.HasErrors() || parsed == nil {
		return errors.New("no se pudo comprobar qué providers usa el proyecto")
	}
	for _, block := range parsed.Body.(*hclsyntax.Body).Blocks {
		if block.Type != "provider" || len(block.Labels) != 1 {
			continue
		}
		provider := providerOf(path.Base(block.Labels[0]))
		if name := otherClouds[provider]; name != "" {
			return fmt.Errorf("un módulo usa %s, que los emuladores no simulan: Terraform lo crearía en tu cuenta real, así que TerraDock no lo ejecuta", name)
		}
		if provider != cloudAWS && slices.Contains(clouds, provider) && !slices.Contains(used, provider) {
			return fmt.Errorf("un módulo usa %s: declara provider %q en tu proyecto para que TerraDock lo dirija al emulador", cloudNames[provider], provider)
		}
	}
	return nil
}

func inspect(files map[string]string) (Layout, error) {
	layout := Layout{Providers: map[string][]Provider{}}
	for _, name := range slices.Sorted(maps.Keys(files)) {
		parsed, diags := hclsyntax.ParseConfig([]byte(files[name]), name, hcl.InitialPos)
		if diags.HasErrors() || parsed == nil {
			return layout, fmt.Errorf("corrige los errores HCL de %s antes de desplegar en local", name)
		}
		for _, block := range parsed.Body.(*hclsyntax.Body).Blocks {
			switch {
			case block.Type == "terraform":
				for _, nested := range block.Body.Blocks {
					switch nested.Type {
					case "cloud":
						return layout, errors.New("el bloque terraform { cloud } no es compatible con el despliegue local; usa un backend estándar")
					case "required_providers":
						if _, ok := nested.Body.Attributes[cloudOCI]; ok {
							layout.OCISource = true
						}
					}
				}
			case block.Type == "provider" && len(block.Labels) == 1 && slices.Contains(clouds, providerOf(block.Labels[0])):
				cloud := providerOf(block.Labels[0])
				provider := Provider{Name: block.Labels[0]}
				if attr, ok := block.Body.Attributes["alias"]; ok {
					value, diags := attr.Expr.Value(nil)
					if diags.HasErrors() || value.Type() != cty.String || !value.IsKnown() || value.IsNull() {
						return layout, fmt.Errorf("el alias del provider %s debe ser un texto literal", cloud)
					}
					provider.Alias = value.AsString()
				}
				for _, secret := range ownCredentials[cloud] {
					if _, ok := block.Body.Attributes[secret]; ok {
						provider.Credentials = append(provider.Credentials, secret)
					}
				}
				if !slices.ContainsFunc(layout.Providers[cloud], func(p Provider) bool { return p.Name == provider.Name && p.Alias == provider.Alias }) {
					layout.Providers[cloud] = append(layout.Providers[cloud], provider)
				}
			}
		}
	}
	for _, found := range layout.Providers {
		slices.SortFunc(found, func(a, b Provider) int {
			return cmp.Or(strings.Compare(a.Name, b.Name), strings.Compare(a.Alias, b.Alias))
		})
	}
	return layout, nil
}

// ownCredentials are the arguments that would add the user's credentials to
// the test ones; they are cleared when the project sets them.
var ownCredentials = map[string][]string{
	cloudAzure: {
		"auxiliary_tenant_ids", "client_certificate", "client_certificate_password", "client_certificate_path",
		"client_id_file_path", "client_secret_file_path", "oidc_request_token", "oidc_request_url", "oidc_token",
		"oidc_token_file_path", "use_aks_workload_identity",
	},
	cloudGCP: {"credentials", "impersonate_service_account", "impersonate_service_account_delegates"},
	cloudOCI: {"config_file_profile", "private_key", "private_key_password"},
}

// Overrides renders the override file (backend + provider redirection) and a
// standalone provider file for the clouds the project uses without declaring
// their provider. endpoint and caBundle are the ones of the AWS emulator.
func Overrides(layout Layout, endpoint, caBundle string) (override, provider string) {
	var b, generated strings.Builder
	b.WriteString("# Generado por TerraDock solo en la copia de trabajo del emulador local.\n")
	b.WriteString("terraform {\n  backend \"local\" {\n    path = \"terraform.tfstate\"\n  }\n")
	if slices.Contains(layout.Clouds, cloudOCI) && !layout.OCISource {
		// Without it, Terraform looks for hashicorp/oci, which is outdated.
		b.WriteString("  required_providers {\n    oci = {\n      source = \"oracle/oci\"\n    }\n  }\n")
	}
	b.WriteString("}\n")
	for _, cloud := range layout.Clouds {
		if layout.Generated(cloud) {
			fmt.Fprintf(&generated, "# Generado por TerraDock: el proyecto no declara provider %q.\n", cloud)
			writeProvider(&generated, cloud, Provider{}, true, endpoint, caBundle)
			continue
		}
		for _, found := range layout.Providers[cloud] {
			writeProvider(&b, cloud, found, false, endpoint, caBundle)
		}
	}
	return b.String(), generated.String()
}

// writeProvider renders a provider block that points at the emulator. A
// generated one also has what the project would have to write.
func writeProvider(b *strings.Builder, cloud string, found Provider, generated bool, endpoint, caBundle string) {
	fmt.Fprintf(b, "provider %q {\n", cmp.Or(found.Name, cloud))
	set := func(name string, value any) {
		if text, ok := value.(string); ok {
			value = strconv.Quote(text)
		}
		fmt.Fprintf(b, "  %-27s = %v\n", name, value)
	}
	if found.Alias != "" {
		fmt.Fprintf(b, "  alias = %s\n", strconv.Quote(found.Alias))
	}
	switch cloud {
	case cloudAWS:
		if generated {
			b.WriteString("  region = \"us-east-1\"\n")
		}
		set("access_key", "test")
		set("secret_key", "test")
		set("skip_credentials_validation", true)
		set("skip_metadata_api_check", true)
		set("skip_requesting_account_id", true)
		set("s3_use_path_style", true)
		if caBundle != "" {
			set("custom_ca_bundle", caBundle)
		}
		b.WriteString("  endpoints {\n")
		for _, service := range services {
			fmt.Fprintf(b, "    %s = %s\n", service, strconv.Quote(endpoint))
		}
		b.WriteString("  }\n")
	case cloudAzure:
		if generated {
			b.WriteString("  features {}\n")
		}
		set("use_cli", false)
		set("use_msi", false)
		set("use_oidc", false)
		set("environment", "stack")
		set("metadata_host", azureHost)
		set("subscription_id", azureSubscription)
		set("tenant_id", azureTenant)
		set("client_id", azureClient)
		set("client_secret", azureSecret)
	case cloudGCP:
		set("access_token", gcpToken)
	case cloudOCI:
		set("auth", "ApiKey")
		set("tenancy_ocid", ociTenancy)
		set("user_ocid", ociUser)
		set("fingerprint", ociFingerprint)
		set("private_key_path", ociKeyPath)
		set("region", ociRegion)
		set("disable_auto_retries", true)
	}
	for _, name := range found.Credentials {
		fmt.Fprintf(b, "  %-27s = null\n", name)
	}
	b.WriteString("}\n")
}

// suggestions are values the emulators accept, by the argument that uses them.
var suggestions = map[string]map[string]string{
	cloudAzure: {
		"client_id": azureClient, "client_secret": azureSecret, "subscription_id": azureSubscription, "tenant_id": azureTenant,
	},
	cloudGCP: {
		"billing_project": gcpProject, "location": gcpRegion, "project": gcpProject, "region": gcpRegion, "zone": gcpZone,
	},
	cloudOCI: {
		"availability_domain": "Floc:US-ASHBURN-AD-1", "compartment_id": ociTenancy, "fingerprint": ociFingerprint,
		"image_id": ociImage, "namespace": "floci-local", "private_key_path": ociKeyPath, "region": ociRegion,
		"source_id": ociImage, "tenancy_id": ociTenancy, "tenancy_ocid": ociTenancy, "user_ocid": ociUser,
	},
}

// suggestValues fills in the variables whose value has to exist in the
// emulator, such as the compartment, from the arguments they are used in.
func suggestValues(files map[string]string, variables []Variable) {
	byName := map[string]string{}
	cloudBlocks(files, func(_, provider string, block *hclsyntax.Block) {
		var walk func(body *hclsyntax.Body)
		walk = func(body *hclsyntax.Body) {
			for name, attr := range body.Attributes {
				value := suggestions[provider][name]
				reference, ok := attr.Expr.(*hclsyntax.ScopeTraversalExpr)
				if value == "" || !ok || len(reference.Traversal) != 2 || reference.Traversal.RootName() != "var" {
					continue
				}
				if variable, ok := reference.Traversal[1].(hcl.TraverseAttr); ok {
					byName[variable.Name] = value
				}
			}
			for _, nested := range body.Blocks {
				walk(nested.Body)
			}
		}
		walk(block.Body)
	})
	for i := range variables {
		variables[i].Suggestion = byName[variables[i].Name]
	}
}

func isTFVars(name string) bool {
	return name == "terraform.tfvars" || name == "terraform.tfvars.json" ||
		strings.HasSuffix(name, ".auto.tfvars") || strings.HasSuffix(name, ".auto.tfvars.json")
}

// ReadTFVars loads the tfvars files Terraform reads automatically from a local
// project folder. Symlinks and oversized files are skipped.
func ReadTFVars(dir string) map[string]string {
	out := map[string]string{}
	if dir == "" {
		return out
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		return out
	}
	for _, entry := range entries {
		if !entry.Type().IsRegular() || !isTFVars(entry.Name()) {
			continue
		}
		info, err := entry.Info()
		if err != nil || info.Size() > 1<<20 {
			continue
		}
		body, err := os.ReadFile(filepath.Join(dir, entry.Name()))
		if err == nil {
			out[entry.Name()] = string(body)
		}
	}
	return out
}

// Variables lists root input variables and whether tfvars files set them.
func Variables(files map[string]string, tfvars map[string]string) []Variable {
	provided := map[string]bool{}
	for name, body := range tfvars {
		if strings.HasSuffix(name, ".json") {
			var parsed map[string]any
			if json.Unmarshal([]byte(body), &parsed) == nil {
				for key := range parsed {
					provided[key] = true
				}
			}
			continue
		}
		if parsed, diags := hclsyntax.ParseConfig([]byte(body), name, hcl.InitialPos); !diags.HasErrors() && parsed != nil {
			for key := range parsed.Body.(*hclsyntax.Body).Attributes {
				provided[key] = true
			}
		}
	}
	var out []Variable
	names := make([]string, 0, len(files))
	for name := range files {
		names = append(names, name)
	}
	sort.Strings(names)
	for _, name := range names {
		parsed, diags := hclsyntax.ParseConfig([]byte(files[name]), name, hcl.InitialPos)
		if diags.HasErrors() || parsed == nil {
			continue
		}
		for _, block := range parsed.Body.(*hclsyntax.Body).Blocks {
			if block.Type != "variable" || len(block.Labels) != 1 {
				continue
			}
			v := Variable{Name: block.Labels[0], Provided: provided[block.Labels[0]]}
			_, hasDefault := block.Body.Attributes["default"]
			v.Required = !hasDefault
			if attr, ok := block.Body.Attributes["description"]; ok {
				if value, d := attr.Expr.Value(nil); !d.HasErrors() && value.Type() == cty.String && value.IsKnown() && !value.IsNull() {
					v.Description = value.AsString()
				}
			}
			out = append(out, v)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Name < out[j].Name })
	if out == nil {
		out = []Variable{}
	}
	return out
}
