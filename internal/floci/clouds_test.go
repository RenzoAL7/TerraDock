package floci

import (
	"os"
	"strings"
	"testing"
)

// The emulator only simulates AWS: anything that would reach a real account of
// another cloud must be refused before Terraform sees it.
func TestStageRefusesOtherClouds(t *testing.T) {
	for source, cloud := range map[string]string{
		`provider "oci" {}`:                                 "Oracle Cloud",
		`resource "oci_core_vcn" "main" {}`:                 "Oracle Cloud",
		`data "oci_identity_availability_domains" "ads" {}`: "Oracle Cloud",
		`provider "google-beta" {}`:                         "Google Cloud",
		`resource "azurerm_resource_group" "main" {}`:       "Azure",
	} {
		dir := t.TempDir()
		files := map[string]string{"aws.tf": `resource "aws_s3_bucket" "b" {}`, "main.tf": source}
		_, err := Stage(dir, files, "http://localhost:4566", "", nil, nil)
		if err == nil || !strings.Contains(err.Error(), cloud) || !strings.Contains(err.Error(), "main.tf") {
			t.Errorf("%s: %v", source, err)
		}
		if entries, _ := os.ReadDir(dir); len(entries) != 0 {
			t.Errorf("%s: files were written", source)
		}
	}
	if _, err := Stage(t.TempDir(), map[string]string{"main.tf": "resource \"random_id\" \"a\" {}\nresource \"aws_vpc\" \"b\" {}\n"}, "http://localhost:4566", "", nil, nil); err != nil {
		t.Errorf("helper providers are still allowed: %v", err)
	}
}
