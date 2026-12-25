package floci

import (
	"context"
	"crypto/tls"
	"encoding/json"
	"fmt"
	"maps"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"testing"

	"github.com/RenzoAL7/TerraDock/internal/floci/flocitest"
)

// Anything that would reach a real account must be refused before Terraform
// sees it.
func TestStageRefusesCloudsWithoutEmulator(t *testing.T) {
	awsEmulator := Target{Emulator: EmulatorAWS, Endpoint: DefaultAWSEndpoint}
	for _, test := range []struct {
		source, want string
		target       Target
	}{
		{`data "googleworkspace_user" "me" {}`, "Google Workspace", flociTarget},
		{`data "azuread_client_config" "me" {}`, "Entra", flociTarget},
		{`resource "azapi_resource" "r" {}`, "azapi", flociTarget},
		{`resource "azurerm_resource_group" "main" {}`, "elige Floci", awsEmulator},
		{`provider "oci" {}`, "elige Floci", awsEmulator},
		{`provider "google-beta" {}`, "elige Floci", awsEmulator},
	} {
		dir := t.TempDir()
		files := map[string]string{"aws.tf": `resource "aws_s3_bucket" "b" {}`, "main.tf": test.source}
		_, err := Stage(dir, files, test.target, nil, nil)
		if err == nil || !strings.Contains(err.Error(), test.want) || !strings.Contains(err.Error(), "main.tf") {
			t.Errorf("%s: %v", test.source, err)
		}
		if entries, _ := os.ReadDir(dir); len(entries) != 0 {
			t.Errorf("%s: files were written", test.source)
		}
	}
	layout, err := Stage(t.TempDir(), map[string]string{"main.tf": "resource \"random_id\" \"a\" {}\nresource \"aws_vpc\" \"b\" {}\n"}, flociTarget, nil, nil)
	if err != nil || layout.Isolated() {
		t.Errorf("helper providers are still allowed: %+v %v", layout, err)
	}
}

func staged(t *testing.T, files map[string]string) (layout Layout, override, provider string) {
	t.Helper()
	dir := t.TempDir()
	layout, err := Stage(dir, files, flociTarget, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	read := func(name string) string {
		data, _ := os.ReadFile(filepath.Join(dir, name))
		return string(data)
	}
	return layout, read(overrideFile), read(providerFile)
}

func TestStageRedirectsAzureAndOracleCloud(t *testing.T) {
	layout, override, provider := staged(t, map[string]string{"main.tf": `
provider "azurerm" {
  features {}
  subscription_id         = "real-subscription"
  client_certificate_path = "/home/me/real.pfx"
}
provider "azurerm" {
  alias = "west"
  features {}
}
resource "oci_core_vcn" "main" {}
`})
	if !layout.Isolated() || !slices.Equal(layout.Clouds, []string{cloudAzure, cloudOCI}) {
		t.Fatalf("layout = %+v", layout)
	}
	if strings.Count(override, `provider "azurerm"`) != 2 || strings.Count(override, "metadata_host") != 2 || !strings.Contains(override, `alias = "west"`) {
		t.Errorf("azurerm is not redirected:\n%s", override)
	}
	if strings.Count(override, "client_certificate_path     = null") != 1 {
		t.Errorf("only the credentials the project sets are cleared:\n%s", override)
	}
	if !strings.Contains(override, `source = "oracle/oci"`) {
		t.Errorf("the source of the oci provider is missing:\n%s", override)
	}
	if !strings.Contains(provider, `provider "oci"`) || !strings.Contains(provider, ociTenancy) || strings.Contains(provider, "features") {
		t.Errorf("provider = %s", provider)
	}
	// Downloading the AWS provider for a project without AWS takes minutes.
	if strings.Contains(override+provider, `provider "aws"`) {
		t.Error("an unused aws provider was added")
	}

	_, override, provider = staged(t, map[string]string{"main.tf": `
terraform {
  required_providers {
    oci = { source = "oracle/oci" }
  }
}
provider "oci" { config_file_profile = "PRODUCTION" }
resource "aws_vpc" "main" {}
`})
	if strings.Contains(override, "required_providers") || !strings.Contains(override, "config_file_profile         = null") {
		t.Errorf("override = %s", override)
	}
	if !strings.Contains(provider, `ec2 = "`+awsInside+`"`) || strings.Contains(provider, "localhost") {
		t.Errorf("inside the container, AWS has another address:\n%s", provider)
	}
}

func TestStageRedirectsGoogleCloud(t *testing.T) {
	layout, override, provider := staged(t, map[string]string{"main.tf": `
provider "google" {
  project     = "real-project"
  credentials = file("real-key.json")
}
provider "google-beta" { region = "europe-west1" }
provider "google-beta" {
  alias                       = "old"
  impersonate_service_account = "me@real-project.iam.gserviceaccount.com"
}
resource "google_storage_bucket" "files" { provider = google-beta }
`})
	if !layout.Isolated() || !slices.Equal(layout.Clouds, []string{cloudGCP}) || provider != "" {
		t.Fatalf("layout = %+v, provider = %s", layout, provider)
	}
	if strings.Count(override, `provider "google" {`) != 1 || strings.Count(override, `provider "google-beta" {`) != 2 || strings.Count(override, "access_token") != 3 {
		t.Errorf("google is not redirected:\n%s", override)
	}
	if strings.Count(override, "credentials                 = null") != 1 || strings.Count(override, "impersonate_service_account = null") != 1 {
		t.Errorf("only the credentials the project sets are cleared:\n%s", override)
	}
	if _, _, provider = staged(t, map[string]string{"main.tf": `resource "google_pubsub_topic" "t" {}`}); !strings.Contains(provider, `provider "google" {`) {
		t.Errorf("provider = %s", provider)
	}
	env := isolatedEnvironment([]string{cloudGCP})
	for _, want := range []string{"GOOGLE_OAUTH_ACCESS_TOKEN=" + gcpToken, "GOOGLE_PROJECT=" + gcpProject, "GOOGLE_REGION=" + gcpRegion} {
		if !slices.Contains(env, want) {
			t.Errorf("%s is missing: %v", want, env)
		}
	}
	if hosts := cloudEmulators[cloudGCP].hosts; !slices.Contains(hosts, "storage.googleapis.com") || !slices.Contains(hosts, "compute.googleapis.com") {
		t.Errorf("hosts = %v", hosts)
	}
}

// What is left in the emulator is deleted there, even when the files no longer
// mention its cloud: this computer's Terraform would call the real one.
func TestDeployedResourcesKeepTheirCloudIsolated(t *testing.T) {
	dir := t.TempDir()
	files := map[string]string{"main.tf": `resource "aws_vpc" "main" {}`}
	state := `{"resources":[{"provider":"provider[\"registry.terraform.io/hashicorp/azurerm\"].west"},{"provider":"provider[\"registry.terraform.io/hashicorp/aws\"]"}]}`
	if err := os.WriteFile(filepath.Join(dir, "terraform.tfstate"), []byte(state), 0o600); err != nil {
		t.Fatal(err)
	}
	used, err := usedClouds(dir, files, EmulatorFloci)
	if err != nil || !slices.Equal(used, []string{cloudAWS, cloudAzure}) {
		t.Fatalf("used = %v %v", used, err)
	}
}

func TestProvidersBroughtByModulesAreChecked(t *testing.T) {
	for _, test := range []struct {
		source string
		used   []string
		want   string
	}{
		{"hashicorp/aws", []string{cloudAWS}, ""},
		{"hashicorp/random", []string{cloudAWS}, ""},
		{"hashicorp/azurerm", []string{cloudAzure}, ""},
		{"hashicorp/azurerm", []string{cloudAWS}, `declara provider "azurerm"`},
		{"oracle/oci", []string{cloudAWS, cloudAzure}, `declara provider "oci"`},
		{"hashicorp/google-beta", []string{cloudGCP}, ""},
		{"hashicorp/google-beta", []string{cloudAWS}, `declara provider "google"`},
		{"azure/azapi", []string{cloudAzure}, "azapi"},
	} {
		dir := t.TempDir()
		lock := fmt.Sprintf("provider \"registry.terraform.io/%s\" {\n  version = \"1.0.0\"\n}\n", test.source)
		if err := os.WriteFile(filepath.Join(dir, ".terraform.lock.hcl"), []byte(lock), 0o600); err != nil {
			t.Fatal(err)
		}
		err := checkInstalled(dir, test.used)
		if (test.want == "") != (err == nil) || (err != nil && !strings.Contains(err.Error(), test.want)) {
			t.Errorf("%s with %v: %v", test.source, test.used, err)
		}
	}
	if err := checkInstalled(t.TempDir(), []string{cloudAWS}); err != nil {
		t.Errorf("a project without providers has no lock file: %v", err)
	}
}

func TestLockFileOfTheContainerIsNotUsedOutside(t *testing.T) {
	dir := t.TempDir()
	lock := filepath.Join(dir, ".terraform.lock.hcl")
	exists := func() bool { _, err := os.Stat(lock); return err == nil }
	run := func(isolated bool) {
		t.Helper()
		if err := changeRuntime(dir, isolated); err != nil {
			t.Fatal(err)
		}
	}
	run(false)
	if err := os.WriteFile(lock, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	run(false)
	run(true)
	if !exists() {
		t.Fatal("the container can use the lock file of this computer")
	}
	run(false)
	if exists() {
		t.Fatal("a lock file with checksums for Linux only was kept")
	}
	run(false)
}

func TestVariablesGetValuesTheEmulatorAccepts(t *testing.T) {
	files := map[string]string{"main.tf": `
variable "where" {}
variable "image" {}
variable "name" {}
resource "oci_core_instance" "web" {
  compartment_id = var.where
  display_name   = var.name
  source_details {
    source_id = var.image
  }
}
`}
	variables := Variables(files, nil)
	suggestValues(files, variables)
	got := map[string]string{}
	for _, v := range variables {
		got[v.Name] = v.Suggestion
	}
	if got["where"] != ociTenancy || got["image"] != ociImage || got["name"] != "" {
		t.Fatalf("suggestions = %v", got)
	}
}

func TestCertificateIsForTheEmulatorAndIsReused(t *testing.T) {
	dir := t.TempDir()
	if err := ensureCertificate(dir, []string{"one.test", "two.test"}); err != nil {
		t.Fatal(err)
	}
	pair, err := tls.LoadX509KeyPair(filepath.Join(dir, "cert.pem"), filepath.Join(dir, "key.pem"))
	if err != nil {
		t.Fatal(err)
	}
	if pair.Leaf.VerifyHostname("two.test") != nil || pair.Leaf.VerifyHostname("other.test") == nil {
		t.Fatalf("names = %v", pair.Leaf.DNSNames)
	}
	before, _ := os.ReadFile(filepath.Join(dir, "cert.pem"))
	if err := ensureCertificate(dir, []string{"one.test"}); err != nil {
		t.Fatal(err)
	}
	if after, _ := os.ReadFile(filepath.Join(dir, "cert.pem")); string(after) != string(before) {
		t.Fatal("a valid certificate was replaced")
	}
}

// azureRunner returns a runner for a project with Azure, a stand-in for its
// emulator and a fake Docker that logs its calls. internal is what Docker says
// about the isolated network.
func azureRunner(t *testing.T, internal string) (*Runner, string) {
	t.Helper()
	if runtime.GOOS == "windows" {
		t.Skip("fake docker is a shell script")
	}
	for key, value := range map[string]string{
		"ARM_CLIENT_SECRET": "real-secret", "AZURE_CONFIG_DIR": "real-secret", "OCI_CLI_PROFILE": "real-secret",
		"GOOGLE_APPLICATION_CREDENTIALS": "real-secret", "AWS_SECRET_ACCESS_KEY": "real-secret",
	} {
		t.Setenv(key, value)
	}
	t.Setenv("TF_TOKEN_app_terraform_io", "registry-token")
	tmp, state := t.TempDir(), t.TempDir()
	home := filepath.Join(state, cloudEmulators[cloudAzure].container)
	if err := ensureCertificate(filepath.Join(home, "tls"), []string{azureHost}); err != nil {
		t.Fatal(err)
	}
	pair, err := tls.LoadX509KeyPair(filepath.Join(home, "tls", "cert.pem"), filepath.Join(home, "tls", "key.pem"))
	if err != nil {
		t.Fatal(err)
	}
	if err := os.Rename(filepath.Join(home, "tls", "cert.pem"), filepath.Join(home, filepath.FromSlash(cloudEmulators[cloudAzure].ca))); err != nil {
		t.Fatal(err)
	}
	server := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { fmt.Fprint(w, "{}") }))
	server.TLS = &tls.Config{Certificates: []tls.Certificate{pair}}
	server.StartTLS()
	t.Cleanup(server.Close)

	log, docker := filepath.Join(tmp, "docker.log"), filepath.Join(tmp, "docker")
	script := fmt.Sprintf(`#!/bin/sh
{ echo "args: $*"; env; echo "--"; } >> %q
case "$*" in
  "network inspect"*) echo %s ;;
  inspect*) echo 172.30.0.2 ;;
  *" show -json "*) echo '{"resource_changes":[{"address":"azurerm_resource_group.main","mode":"managed","change":{"actions":["create"]}}]}' ;;
esac
`, log, internal)
	if err := os.WriteFile(docker, []byte(script), 0o700); err != nil {
		t.Fatal(err)
	}
	files := map[string]string{"main.tf": "resource \"azurerm_resource_group\" \"main\" {}\n"}
	// No Terraform on this computer: it is not needed.
	r, err := New(Config{StateDir: state, Terraform: filepath.Join(tmp, "missing"), Docker: docker, AzureEndpoint: server.URL}, func() Project { return Project{ID: "p1", Files: files} })
	if err != nil {
		t.Fatal(err)
	}
	return r, log
}

func finished(t *testing.T, r *Runner, action string) Status {
	t.Helper()
	if _, err := r.Start(action, "p1", nil); err != nil {
		t.Fatal(err)
	}
	waitFor(t, action, func() bool { return r.Status(context.Background()).Job.State != "running" })
	return r.Status(context.Background())
}

func TestAzurePlanRunsWithoutInternetOrRealCredentials(t *testing.T) {
	r, log := azureRunner(t, "true")
	status := finished(t, r, "plan")
	if status.Job.State != "succeeded" || status.Plan == nil || status.Plan.Changes["azurerm_resource_group.main"] != "create" {
		t.Fatalf("job = %+v, plan = %+v", status.Job, status.Plan)
	}
	if !status.Isolated || !status.Reachable || len(status.Clouds) != 1 || status.Clouds[0].Name != "Azure" {
		t.Fatalf("status = %+v", status)
	}
	calls := map[string]string{}
	for _, line := range strings.Split(flocitest.ReadLog(log), "\n") {
		if args, ok := strings.CutPrefix(line, "args: run "); ok {
			_, command, _ := strings.Cut(args, terraformImage+" ")
			action, _, _ := strings.Cut(command, " ")
			calls[action] = args
		}
	}
	if plan := calls["plan"]; !strings.Contains(plan, "--network "+isolatedNetwork+" --dns 172.30.0.2 ") || strings.Contains(plan, "TF_TOKEN") {
		t.Errorf("plan = %s", plan)
	}
	if show := calls["show"]; !strings.Contains(show, "--network none") {
		t.Errorf("show = %s", show)
	}
	// init needs the registry, and gets its token by name.
	if init := calls["init"]; strings.Contains(init, "--network") || !strings.Contains(init, "-e TF_TOKEN_app_terraform_io ") {
		t.Errorf("init = %s", init)
	}
	recorded := flocitest.ReadLog(log)
	if strings.Contains(recorded, "real-secret") || strings.Contains(strings.Join(slices.Collect(maps.Values(calls)), ""), "registry-token") {
		t.Error("credentials reached Docker")
	}
}

func TestNothingRunsOnANetworkWithInternet(t *testing.T) {
	r, log := azureRunner(t, "false")
	status := finished(t, r, "plan")
	if status.Job.State != "failed" || !strings.Contains(status.Job.Error, "salida a internet") {
		t.Fatalf("job = %+v", status.Job)
	}
	if strings.Contains(flocitest.ReadLog(log), "args: run") {
		t.Fatal("terraform ran")
	}
}

func TestAzureStartRunsAnUnprivilegedContainer(t *testing.T) {
	r, log := azureRunner(t, "true")
	job := &Job{}
	if err := r.startCloud(context.Background(), job, cloudAzure); err != nil {
		t.Fatal(err)
	}
	recorded := flocitest.ReadLog(log)
	run := recorded[strings.Index(recorded, "args: run -d"):]
	run, _, _ = strings.Cut(run, "\n")
	for _, want := range []string{"--cap-drop ALL", "--network " + isolatedNetwork + " --network-alias " + azureHost, "-p 127.0.0.1:", "FLOCI_AZ_SERVICES_VM_MOCKED=true"} {
		if !strings.Contains(run, want) {
			t.Errorf("missing %q in %s", want, run)
		}
	}
	if strings.Contains(run, "docker.sock") {
		t.Error("the emulator must not control Docker")
	}
	if !strings.Contains(recorded, "args: network connect bridge "+cloudEmulators[cloudAzure].container) {
		t.Error("the port is only published on a normal network")
	}
}

func TestStatusSaysWhyAProjectCannotRun(t *testing.T) {
	r, err := New(Config{StateDir: t.TempDir(), Terraform: "/bin/true", Endpoint: "http://127.0.0.1:1"}, func() Project {
		return Project{ID: "p1", Files: map[string]string{"main.tf": `resource "azuread_group" "b" {}`}}
	})
	if err != nil {
		t.Fatal(err)
	}
	status := r.Status(context.Background())
	if !strings.Contains(status.Blocked, "Entra") {
		t.Fatalf("blocked = %q", status.Blocked)
	}
	if _, err := r.Start("plan", "p1", nil); err == nil || err.Error() != status.Blocked {
		t.Fatalf("start = %v", err)
	}
	if body, _ := json.Marshal(status); !strings.Contains(string(body), `"clouds":[]`) {
		t.Fatalf("status = %s", body)
	}
}
