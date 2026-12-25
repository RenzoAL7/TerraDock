package terraform

import (
	"fmt"
	"math"
	"sort"
	"strconv"
	"strings"

	"github.com/hashicorp/hcl/v2"
	"github.com/hashicorp/hcl/v2/hclsyntax"
	"github.com/zclconf/go-cty/cty"
)

type declaration struct {
	resource Resource
	block    *hclsyntax.Block
	source   []byte
	// attr is set for a local value: the declaration is one key of a locals
	// block, and only that attribute belongs to it.
	attr *hclsyntax.Attribute
}

// Parse analyzes the supplied files as one root module. Callers must select the
// module directory; subdirectories must not be flattened into the same input.
func Parse(files map[string]string) Analysis {
	a := Analysis{
		Resources: []Resource{}, Edges: []Edge{}, Diagnostics: []Diagnostic{},
		Findings: []Finding{}, Practices: []Practice{}, Valid: true,
	}
	names := make([]string, 0, len(files))
	for name := range files {
		names = append(names, name)
	}
	sort.Strings(names)
	decls := make([]declaration, 0)
	byID := map[string]int{}
	settings := []settingsBlock{}
	partial := false
	for _, name := range names {
		if strings.HasSuffix(name, ".tf.json") {
			a.Diagnostics = append(a.Diagnostics, Diagnostic{"warning", "Los archivos .tf.json no se interpretan en esta versión.", name, 1})
			partial = true
			continue
		}
		if !strings.HasSuffix(name, ".tf") {
			continue
		}
		source := []byte(files[name])
		parsed, diagnostics := hclsyntax.ParseConfig(source, name, hcl.InitialPos)
		for _, d := range diagnostics {
			severity := "warning"
			if d.Severity == hcl.DiagError {
				severity = "error"
				a.Valid = false
			}
			line := 1
			if d.Subject != nil {
				line = d.Subject.Start.Line
			}
			a.Diagnostics = append(a.Diagnostics, Diagnostic{severity, d.Summary + ": " + d.Detail, name, line})
		}
		if parsed == nil {
			continue
		}
		body, ok := parsed.Body.(*hclsyntax.Body)
		if !ok {
			continue
		}
		for _, block := range body.Blocks {
			if block.Type == "terraform" {
				settings = append(settings, settingsBlock{file: name, block: block})
			}
			for _, entry := range declarationsOf(block, source, name, &a) {
				id := entry.resource.ID
				if previous, exists := byID[id]; exists {
					a.Valid = false
					a.Diagnostics = append(a.Diagnostics, Diagnostic{"error", fmt.Sprintf("Declaración duplicada %s; también existe en %s:%d.", id, decls[previous].resource.File, decls[previous].resource.Line), name, entry.resource.Line})
					continue
				}
				byID[id] = len(decls)
				decls = append(decls, entry)
			}
		}
	}
	edgeKeys := map[string]bool{}
	for i := range decls {
		d := &decls[i]
		if d.block.Type == "resource" && d.resource.ParentID == "" {
			// Read from the block: its own ParentID may already be cleared.
			if at, exists := byID[networkInterface(d.resource.Type, d.block.Body)]; exists && decls[at].resource.Type == "azurerm_network_interface" {
				d.resource.ParentID = directParent(decls[at].resource.Type, decls[at].block.Body)
			}
		}
		if d.resource.ParentID != "" {
			parent, exists := byID[d.resource.ParentID]
			// Only managed resources can be layout containers. A network (VPC
			// or VCN) cannot be nested, and a subnet can only be nested in a
			// network, making cycles impossible even when the source
			// configuration is invalid.
			if !exists || d.block.Type != "resource" || isNetwork(d.resource.Type) ||
				decls[parent].block.Type != "resource" ||
				(!isNetwork(decls[parent].resource.Type) && !isSubnet(decls[parent].resource.Type)) ||
				(isSubnet(d.resource.Type) && !isNetwork(decls[parent].resource.Type)) {
				d.resource.ParentID = ""
			}
		}
		seenDepends := map[string]bool{}
		seenUnresolved := map[string]bool{}
		visit := func(attr *hclsyntax.Attribute) {
			kind := "reference"
			if attr.Name == "depends_on" {
				kind = "dependency"
			}
			// provider = aws.west (resources, data) and providers = { aws = aws.west }
			// (modules) name provider configurations, not resources.
			providerRef := (attr.Name == "provider" && (d.resource.Block == "resource" || d.resource.Block == "data")) ||
				(attr.Name == "providers" && d.resource.Block == "module")
			for _, traversal := range attr.Expr.Variables() {
				ref := referenceID(traversal)
				if providerRef {
					ref = providerReference(traversal)
				}
				if ref == "" || ref == d.resource.ID {
					continue
				}
				if !seenDepends[ref] {
					d.resource.DependsOn = append(d.resource.DependsOn, ref)
					seenDepends[ref] = true
				}
				if _, exists := byID[ref]; !exists {
					// The default configuration of a provider may be implicit.
					if providerRef && strings.Count(ref, ".") < 2 {
						continue
					}
					if !seenUnresolved[ref] {
						a.Diagnostics = append(a.Diagnostics, Diagnostic{"warning", fmt.Sprintf("%s referencia %s, que no se encontró en este módulo.", d.resource.ID, ref), d.resource.File, attr.NameRange.Start.Line})
						seenUnresolved[ref] = true
					}
					continue
				}
				key := ref + "→" + d.resource.ID + ":" + kind
				if edgeKeys[key] {
					continue
				}
				edgeKeys[key] = true
				a.Edges = append(a.Edges, Edge{key, ref, d.resource.ID, kind, attr.Name})
			}
		}
		if d.attr != nil {
			visit(d.attr)
		} else {
			walkAttributes(d.block.Body, visit)
		}
		sort.Strings(d.resource.DependsOn)
		a.Resources = append(a.Resources, d.resource)
	}
	a.Findings = findIssues(decls, byID)
	a.Practices = checkPractices(module{decls: decls, byID: byID, settings: settings, partial: partial})
	return a
}

// blockIdentity names a top-level block as the diagram shows it. IDs use the
// same syntax Terraform uses to reference them (var.x, output.x…), so edges
// resolve without special cases. An empty id with no problem means the block
// is not drawn (terraform, moved, import…).
func blockIdentity(block *hclsyntax.Block) (id, kind, resourceType, name, problem string) {
	labels := block.Labels
	missing := "La declaración " + block.Type + " no tiene las etiquetas requeridas."
	switch block.Type {
	case "resource", "data":
		if len(labels) != 2 {
			return "", "", "", "", missing
		}
		id = labels[0] + "." + labels[1]
		if block.Type == "data" {
			id = "data." + id
		}
		return id, block.Type, labels[0], labels[1], ""
	case "module", "variable", "output", "provider":
		if len(labels) != 1 {
			return "", "", "", "", missing
		}
	default:
		return "", "", "", "", ""
	}
	switch block.Type {
	case "module":
		return "module." + labels[0], "module", "module", labels[0], ""
	case "variable":
		return "var." + labels[0], "variable", "variable", labels[0], ""
	case "output":
		return "output." + labels[0], "output", "output", labels[0], ""
	}
	// A provider block configures the default provider, or an alias of it.
	alias := block.Body.Attributes["alias"]
	if alias == nil {
		return "provider." + labels[0], "provider", "provider", labels[0], ""
	}
	value, literal := literalValue(alias.Expr)
	if text, ok := value.(string); literal && ok && text != "" {
		return "provider." + labels[0] + "." + text, "provider", "provider", labels[0] + "." + text, ""
	}
	return "", "", "", "", "El alias del proveedor " + labels[0] + " debe ser un texto literal."
}

// declarationsOf turns one top-level block into diagram declarations: one per
// block, or one per key for locals. Problems are added to the analysis.
func declarationsOf(block *hclsyntax.Block, source []byte, file string, a *Analysis) []declaration {
	line := block.TypeRange.Start.Line
	if block.Type == "locals" {
		if len(block.Labels) != 0 {
			a.Valid = false
			a.Diagnostics = append(a.Diagnostics, Diagnostic{"error", "El bloque locals no lleva etiquetas.", file, line})
			return nil
		}
		out := []declaration{}
		for _, attr := range orderedAttributes(block.Body) {
			out = append(out, declaration{
				resource: Resource{
					ID: "local." + attr.Name, Block: "local", Type: "local", Name: attr.Name, File: file,
					Line: attr.NameRange.Start.Line, EndLine: attr.SrcRange.End.Line, Category: "local", Label: attr.Name,
					Properties: []Property{propertyOf(source, "local", "value", attr)}, DependsOn: []string{},
				},
				block: block, source: source, attr: attr,
			})
		}
		return out
	}
	id, kind, resourceType, resourceName, problem := blockIdentity(block)
	if problem != "" {
		a.Valid = false
		a.Diagnostics = append(a.Diagnostics, Diagnostic{"error", problem, file, line})
		return nil
	}
	if id == "" {
		return nil
	}
	resource := Resource{
		ID: id, Block: kind, Type: resourceType, Name: resourceName, File: file,
		Line: line, EndLine: block.Range().End.Line, Category: blockCategory(kind, resourceType),
		Label: resourceLabel(block, resourceName), Properties: []Property{}, DependsOn: []string{},
	}
	for _, attr := range orderedAttributes(block.Body) {
		resource.Properties = append(resource.Properties, propertyOf(source, kind, attr.Name, attr))
		if attr.Name == "count" || attr.Name == "for_each" {
			a.Diagnostics = append(a.Diagnostics, Diagnostic{"warning", fmt.Sprintf("%s usa %s: se muestra un bloque declarado, sin expandir sus instancias.", id, attr.Name), file, attr.NameRange.Start.Line})
		}
	}
	// Nested blocks remain inspectable as original HCL and read-only.
	for _, nested := range block.Body.Blocks {
		resource.Properties = append(resource.Properties, Property{
			Name: nested.Type, Expression: sourceRange(source, nested.Range()), Kind: "expression",
			Line: nested.TypeRange.Start.Line, ReadOnlyReason: "Es un bloque anidado: se edita en el código.",
		})
	}
	if kind == "module" {
		a.Diagnostics = append(a.Diagnostics, Diagnostic{"warning", fmt.Sprintf("El módulo %s se muestra sin expandir su código interno.", resourceName), file, line})
	}
	resource.ParentID = directParent(resourceType, block.Body)
	return []declaration{{resource: resource, block: block, source: source}}
}

// propertyOf describes one attribute; only allowlisted literals of managed
// resources are editable, and every other property says why it is not.
func propertyOf(source []byte, kind, name string, attr *hclsyntax.Attribute) Property {
	value, literal := literalValue(attr.Expr)
	p := Property{
		Name: name, Expression: sourceRange(source, attr.Expr.Range()), Value: value, Kind: "expression",
		Editable: literal && kind == "resource" && editableProperty(attr.Name), Line: attr.NameRange.Start.Line,
	}
	if literal {
		p.Kind = "literal"
	}
	if !p.Editable {
		p.ReadOnlyReason = readOnlyReason(kind, attr.Expr, literal)
	}
	return p
}

var blockNames = map[string]string{
	"data": "una fuente de datos", "module": "un módulo", "variable": "una variable",
	"local": "un valor local", "output": "una salida", "provider": "un proveedor",
}

func readOnlyReason(kind string, expr hclsyntax.Expression, literal bool) string {
	if literal {
		if kind != "resource" {
			return "El inspector solo edita propiedades de recursos; este valor de " + blockNames[kind] + " se edita en el código."
		}
		return "Esta propiedad no está entre los literales que el inspector sabe editar; se edita en el código."
	}
	if len(expr.Variables()) > 0 {
		return "Usa una referencia o variable: se edita en el código para no perder la expresión."
	}
	switch value := expr.(type) {
	case *hclsyntax.FunctionCallExpr:
		return "Llama a una función que calcula Terraform: se edita en el código."
	case *hclsyntax.LiteralValueExpr:
		if value.Val.IsNull() {
			return "Es null: se edita en el código."
		}
		if value.Val.Type() == cty.Number {
			return "Es un número que el navegador no representa sin perder precisión: se edita en el código."
		}
	case *hclsyntax.TupleConsExpr, *hclsyntax.ObjectConsExpr:
		return "Es una lista o un objeto: se edita en el código."
	}
	return "Es una expresión calculada: se edita en el código."
}

func orderedAttributes(body *hclsyntax.Body) []*hclsyntax.Attribute {
	attrs := make([]*hclsyntax.Attribute, 0, len(body.Attributes))
	for _, attr := range body.Attributes {
		attrs = append(attrs, attr)
	}
	sort.Slice(attrs, func(i, j int) bool { return attrs[i].NameRange.Start.Byte < attrs[j].NameRange.Start.Byte })
	return attrs
}

func walkAttributes(body *hclsyntax.Body, visit func(*hclsyntax.Attribute)) {
	for _, attr := range orderedAttributes(body) {
		visit(attr)
	}
	for _, block := range body.Blocks {
		walkAttributes(block.Body, visit)
	}
}

// literalValue deliberately checks syntax before evaluation, so constant-looking
// function calls, interpolations, and computed expressions remain read-only.
func literalValue(expr hclsyntax.Expression) (any, bool) {
	switch value := expr.(type) {
	case *hclsyntax.LiteralValueExpr:
		if value.Val.IsNull() || !value.Val.IsKnown() {
			return nil, false
		}
		if value.Val.Type() == cty.Bool {
			return value.Val.True(), true
		}
		if value.Val.Type() == cty.Number {
			return browserNumber(value.Val)
		}
	case *hclsyntax.TemplateExpr:
		if !value.IsStringLiteral() {
			return nil, false
		}
		result, diagnostics := value.Value(nil)
		if !diagnostics.HasErrors() && result.IsKnown() && !result.IsNull() && result.Type() == cty.String {
			return result.AsString(), true
		}
	case *hclsyntax.UnaryOpExpr:
		if value.Op == hclsyntax.OpNegate {
			if operand, ok := value.Val.(*hclsyntax.LiteralValueExpr); ok && operand.Val.Type() == cty.Number {
				result, diagnostics := value.Value(nil)
				if !diagnostics.HasErrors() {
					return browserNumber(result)
				}
			}
		}
	}
	return nil, false
}

// The client uses JavaScript numbers. Only expose numeric literals when their
// decimal value survives that round trip, so opening/saving the inspector can
// never silently round a large integer or a high-precision decimal. The original
// expression remains available for every other number in the code editor.
func browserNumber(value cty.Value) (any, bool) {
	number, _ := value.AsBigFloat().Float64()
	if math.IsInf(number, 0) || math.IsNaN(number) || math.Abs(number) > 9007199254740991 {
		return nil, false
	}
	roundTrip, err := cty.ParseNumberVal(strconv.FormatFloat(number, 'g', -1, 64))
	if err != nil || !roundTrip.RawEquals(value) {
		return nil, false
	}
	return number, true
}

func sourceRange(source []byte, r hcl.Range) string {
	if r.Start.Byte < 0 || r.End.Byte < r.Start.Byte || r.End.Byte > len(source) {
		return ""
	}
	return string(source[r.Start.Byte:r.End.Byte])
}

func referenceID(traversal hcl.Traversal) string {
	if len(traversal) < 2 {
		return ""
	}
	root, ok := traversal[0].(hcl.TraverseRoot)
	if !ok {
		return ""
	}
	name, ok := traversal[1].(hcl.TraverseAttr)
	if !ok {
		return ""
	}
	switch root.Name {
	case "path", "terraform", "each", "count", "self":
		return ""
	case "var", "local":
		// Declared in this module: variables and locals are diagram nodes.
		return root.Name + "." + name.Name
	case "data":
		if len(traversal) > 2 {
			if dataName, ok := traversal[2].(hcl.TraverseAttr); ok {
				return "data." + name.Name + "." + dataName.Name
			}
		}
		return ""
	default:
		return root.Name + "." + name.Name
	}
}

// providerReference reads a provider meta-argument: aws or aws.west.
func providerReference(traversal hcl.Traversal) string {
	root, ok := traversal[0].(hcl.TraverseRoot)
	if !ok {
		return ""
	}
	if len(traversal) == 1 {
		return "provider." + root.Name
	}
	if alias, ok := traversal[1].(hcl.TraverseAttr); ok && len(traversal) == 2 {
		return "provider." + root.Name + "." + alias.Name
	}
	return ""
}

func blockCategory(kind, resourceType string) string {
	switch kind {
	case "variable", "output", "provider":
		return kind
	default:
		return category(resourceType)
	}
}

func resourceLabel(block *hclsyntax.Block, fallback string) string {
	if tags := block.Body.Attributes["tags"]; tags != nil {
		if object, ok := tags.Expr.(*hclsyntax.ObjectConsExpr); ok {
			for _, item := range object.Items {
				key, diagnostics := item.KeyExpr.Value(nil)
				if diagnostics.HasErrors() || !key.IsKnown() || key.IsNull() || key.Type() != cty.String || key.AsString() != "Name" {
					continue
				}
				if label, ok := literalValue(item.ValueExpr); ok {
					if text, ok := label.(string); ok && text != "" {
						return text
					}
				}
			}
		}
	}
	// Most OCI resources take their name in display_name.
	for _, name := range []string{"name", "display_name"} {
		if text, ok := stringAttribute(block.Body, name); ok && text != "" {
			return text
		}
	}
	return fallback
}

// isNetwork and isSubnet name the containers of the diagram.
func isNetwork(resourceType string) bool {
	return resourceType == "aws_vpc" || resourceType == "oci_core_vcn" || resourceType == "azurerm_virtual_network" || resourceType == "google_compute_network"
}

func isSubnet(resourceType string) bool {
	return resourceType == "aws_subnet" || resourceType == "oci_core_subnet" || resourceType == "azurerm_subnet" || resourceType == "google_compute_subnetwork"
}

// directParent is the container a block names, or "".
func directParent(resourceType string, body *hclsyntax.Body) string {
	for _, attr := range parentAttributes(resourceType, body) {
		if traversal, direct := attr.Expr.(*hclsyntax.ScopeTraversalExpr); direct {
			// A variable or local value is not a layout container; keep looking.
			if id := referenceID(traversal.Traversal); id != "" && !strings.HasPrefix(id, "var.") && !strings.HasPrefix(id, "local.") {
				return id
			}
		}
	}
	return ""
}

// parentAttributes lists what can say where a resource is, the closest
// container first. Some types say their subnet inside a nested block.
func parentAttributes(resourceType string, body *hclsyntax.Body) []*hclsyntax.Attribute {
	var found []*hclsyntax.Attribute
	add := func(from *hclsyntax.Body, name string) {
		if attr := from.Attributes[name]; attr != nil {
			found = append(found, attr)
		}
	}
	add(body, "subnet_id")
	if place, ok := nestedSubnets[resourceType]; ok {
		for _, nested := range body.Blocks {
			if nested.Type == place.block {
				add(nested.Body, place.attribute)
			}
		}
	}
	add(body, "delegated_subnet_id")
	add(body, "vpc_id")
	add(body, "vcn_id")
	add(body, "virtual_network_name")
	if strings.HasPrefix(resourceType, "google_") {
		// Other providers use these names for other things.
		add(body, "subnetwork")
		add(body, "network")
		for _, nested := range body.Blocks {
			if nested.Type == "network_interface" {
				add(nested.Body, "network")
			}
		}
	}
	return found
}

// nestedSubnets: the block and the argument with the subnet of a type.
var nestedSubnets = map[string]struct{ block, attribute string }{
	"oci_core_instance":               {"create_vnic_details", "subnet_id"},
	"azurerm_application_gateway":     {"gateway_ip_configuration", "subnet_id"},
	"azurerm_bastion_host":            {"ip_configuration", "subnet_id"},
	"azurerm_firewall":                {"ip_configuration", "subnet_id"},
	"azurerm_kubernetes_cluster":      {"default_node_pool", "vnet_subnet_id"},
	"azurerm_lb":                      {"frontend_ip_configuration", "subnet_id"},
	"azurerm_network_interface":       {"ip_configuration", "subnet_id"},
	"azurerm_virtual_network_gateway": {"ip_configuration", "subnet_id"},
	"google_compute_instance":         {"network_interface", "subnetwork"},
}

// networkInterface is the first interface of an Azure machine: the machine is
// where its interface is, and does not name a subnet itself.
func networkInterface(resourceType string, body *hclsyntax.Body) string {
	attr := body.Attributes["network_interface_ids"]
	if attr == nil || (resourceType != "azurerm_linux_virtual_machine" && resourceType != "azurerm_windows_virtual_machine") {
		return ""
	}
	list, ok := attr.Expr.(*hclsyntax.TupleConsExpr)
	if !ok || len(list.Exprs) == 0 {
		return ""
	}
	first, ok := list.Exprs[0].(*hclsyntax.ScopeTraversalExpr)
	if !ok {
		return ""
	}
	return referenceID(first.Traversal)
}

func category(resourceType string) string {
	if name, oci := strings.CutPrefix(resourceType, "oci_"); oci {
		return familyCategory(ociCategories, name)
	}
	if name, azure := strings.CutPrefix(resourceType, "azurerm_"); azure {
		return familyCategory(azureCategories, name)
	}
	if name, google := strings.CutPrefix(resourceType, "google_"); google {
		return familyCategory(googleCategories, name)
	}
	switch {
	case strings.HasPrefix(resourceType, "aws_security_group"), strings.HasPrefix(resourceType, "aws_vpc_security_group"), strings.HasPrefix(resourceType, "aws_iam_"):
		return "security"
	case strings.HasPrefix(resourceType, "aws_lb"), strings.HasPrefix(resourceType, "aws_alb"), resourceType == "aws_elb":
		return "loadbalancer"
	case strings.HasPrefix(resourceType, "aws_db_"), strings.HasPrefix(resourceType, "aws_rds_"):
		return "database"
	case strings.HasPrefix(resourceType, "aws_s3_"), strings.HasPrefix(resourceType, "aws_ebs_"), strings.HasPrefix(resourceType, "aws_efs_"):
		return "storage"
	case strings.HasPrefix(resourceType, "aws_instance"), strings.HasPrefix(resourceType, "aws_launch_"), strings.HasPrefix(resourceType, "aws_autoscaling_"), strings.HasPrefix(resourceType, "aws_lambda_"):
		return "compute"
	case strings.HasPrefix(resourceType, "aws_vpc"), strings.HasPrefix(resourceType, "aws_subnet"), strings.HasPrefix(resourceType, "aws_route"), strings.HasPrefix(resourceType, "aws_internet_gateway"), strings.HasPrefix(resourceType, "aws_nat_gateway"), strings.HasPrefix(resourceType, "aws_eip"):
		return "network"
	default:
		return "other"
	}
}

type family struct{ prefix, category string }

// ociCategories: the first prefix that matches, so exceptions go first.
var ociCategories = []family{
	{"core_network_security_group", "security"},
	{"core_security_list", "security"},
	{"core_default_security_list", "security"},
	{"core_volume", "storage"},
	{"core_boot_volume", "storage"},
	{"core_instance", "compute"},
	{"core_image", "compute"},
	{"core_compute_", "compute"},
	{"core_dedicated_vm_host", "compute"},
	{"core_cluster_network", "compute"},
	{"core_", "network"},
	{"dns_", "network"},
	{"load_balancer_", "loadbalancer"},
	{"network_load_balancer_", "loadbalancer"},
	{"network_firewall_", "security"},
	{"functions_", "compute"},
	{"container_instances_", "compute"},
	{"containerengine_", "compute"},
	{"autoscaling_", "compute"},
	{"objectstorage_", "storage"},
	{"file_storage_", "storage"},
	{"database_", "database"},
	{"mysql_", "database"},
	{"psql_", "database"},
	{"nosql_", "database"},
	{"redis_", "database"},
	{"identity_", "security"},
	{"kms_", "security"},
	{"vault_", "security"},
	{"bastion_", "security"},
	{"waf_", "security"},
	{"certificates_management_", "security"},
	{"cloud_guard_", "security"},
}

var azureCategories = []family{
	{"network_security_", "security"},
	{"network_interface_security_", "security"},
	{"subnet_network_security_", "security"},
	{"application_security_group", "security"},
	{"application_gateway", "loadbalancer"},
	{"lb", "loadbalancer"},
	{"cdn_frontdoor_", "loadbalancer"},
	{"traffic_manager_", "loadbalancer"},
	{"virtual_network", "network"},
	{"local_network_gateway", "network"},
	{"subnet", "network"},
	{"network_interface", "network"},
	{"public_ip", "network"},
	{"nat_gateway", "network"},
	{"route", "network"},
	{"dns_", "network"},
	{"private_dns_", "network"},
	{"private_endpoint", "network"},
	{"linux_", "compute"},
	{"windows_", "compute"},
	{"virtual_machine", "compute"},
	{"service_plan", "compute"},
	{"static_web_app", "compute"},
	{"container_", "compute"},
	{"kubernetes_", "compute"},
	{"managed_disk", "storage"},
	{"storage_", "storage"},
	{"cosmosdb_", "database"},
	{"mssql_", "database"},
	{"mysql_", "database"},
	{"postgresql_", "database"},
	{"redis_", "database"},
	{"managed_redis", "database"},
	{"key_vault", "security"},
	{"firewall", "security"},
	{"bastion_", "security"},
	{"role_", "security"},
	{"user_assigned_identity", "security"},
}

var googleCategories = []family{
	{"compute_firewall", "security"},
	{"compute_security_policy", "security"},
	{"compute_ssl_", "security"},
	{"compute_managed_ssl_", "security"},
	{"compute_disk", "storage"},
	{"compute_attached_disk", "storage"},
	{"compute_image", "storage"},
	{"compute_snapshot", "storage"},
	{"compute_backend_", "loadbalancer"},
	{"compute_region_backend_", "loadbalancer"},
	{"compute_forwarding_rule", "loadbalancer"},
	{"compute_global_forwarding_rule", "loadbalancer"},
	{"compute_target_", "loadbalancer"},
	{"compute_region_target_", "loadbalancer"},
	{"compute_url_map", "loadbalancer"},
	{"compute_region_url_map", "loadbalancer"},
	{"compute_health_check", "loadbalancer"},
	{"compute_region_health_check", "loadbalancer"},
	{"compute_instance", "compute"},
	{"compute_region_instance", "compute"},
	{"compute_autoscaler", "compute"},
	{"compute_region_autoscaler", "compute"},
	{"compute_", "network"},
	{"dns_", "network"},
	{"vpc_access_", "network"},
	{"service_networking_", "network"},
	{"app_engine_", "compute"},
	{"cloud_run_", "compute"},
	{"cloudfunctions", "compute"},
	{"container_", "compute"},
	{"artifact_registry_", "compute"},
	{"storage_", "storage"},
	{"filestore_", "storage"},
	{"sql_", "database"},
	{"spanner_", "database"},
	{"alloydb_", "database"},
	{"bigtable_", "database"},
	{"bigquery_", "database"},
	{"firestore_", "database"},
	{"redis_", "database"},
	{"memorystore_", "database"},
	{"kms_", "security"},
	{"secret_manager_", "security"},
	{"service_account", "security"},
	{"iam_", "security"},
	{"project_iam_", "security"},
}

func familyCategory(families []family, name string) string {
	for _, family := range families {
		if strings.HasPrefix(name, family.prefix) {
			return family.category
		}
	}
	return "other"
}
