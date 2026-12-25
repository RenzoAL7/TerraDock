package terraform

import "testing"

const ociNetwork = `
resource "oci_core_vcn" "main" {
  compartment_id = var.compartment_id
  cidr_blocks    = ["10.0.0.0/16"]
  display_name   = "red-principal"
}

resource "oci_core_subnet" "app" {
  compartment_id = var.compartment_id
  vcn_id         = oci_core_vcn.main.id
  cidr_block     = "10.0.1.0/24"
}

resource "oci_core_instance" "web" {
  compartment_id = var.compartment_id
  shape          = "VM.Standard.E5.Flex"
  create_vnic_details {
    subnet_id = oci_core_subnet.app.id
  }
}

resource "oci_core_network_security_group" "web" {
  vcn_id = oci_core_vcn.main.id
}

resource "oci_objectstorage_bucket" "assets" {
  name = "assets"
}

variable "compartment_id" {}
`

func TestOCINetworkContainsItsResources(t *testing.T) {
	a := Parse(map[string]string{"main.tf": ociNetwork})
	if !a.Valid {
		t.Fatalf("invalid: %#v", a.Diagnostics)
	}
	for id, want := range map[string]struct{ parent, category, label string }{
		"oci_core_vcn.main":                   {"", "network", "red-principal"},
		"oci_core_subnet.app":                 {"oci_core_vcn.main", "network", "app"},
		"oci_core_instance.web":               {"oci_core_subnet.app", "compute", "web"},
		"oci_core_network_security_group.web": {"oci_core_vcn.main", "security", "web"},
		"oci_objectstorage_bucket.assets":     {"", "storage", "assets"},
	} {
		r := resourceByID(t, a, id)
		if r.ParentID != want.parent || r.Category != want.category || r.Label != want.label {
			t.Errorf("%s: parent %q, category %q, label %q", id, r.ParentID, r.Category, r.Label)
		}
	}
	if p := propertyByName(t, resourceByID(t, a, "oci_core_instance.web"), "shape"); !p.Editable {
		t.Error("the shape is not editable from the inspector")
	}
}

func TestOCIContainersNeverFormACycle(t *testing.T) {
	a := Parse(map[string]string{"main.tf": `
resource "oci_core_vcn" "a" { vcn_id = oci_core_subnet.b.id }
resource "oci_core_subnet" "b" { vcn_id = oci_core_subnet.c.id }
resource "oci_core_subnet" "c" { vcn_id = oci_core_subnet.b.id }
`})
	for _, r := range a.Resources {
		if r.ParentID != "" {
			t.Errorf("%s is inside %s", r.ID, r.ParentID)
		}
	}
}

func TestOCICategories(t *testing.T) {
	for resourceType, want := range map[string]string{
		"oci_core_route_table":                  "network",
		"oci_core_security_list":                "security",
		"oci_core_volume_attachment":            "storage",
		"oci_load_balancer_backend_set":         "loadbalancer",
		"oci_functions_function":                "compute",
		"oci_containerengine_cluster":           "compute",
		"oci_database_autonomous_database":      "database",
		"oci_identity_policy":                   "security",
		"oci_streaming_stream":                  "other",
		"oci_network_load_balancer_backend_set": "loadbalancer",
	} {
		if got := category(resourceType); got != want {
			t.Errorf("%s: %s, want %s", resourceType, got, want)
		}
	}
}
