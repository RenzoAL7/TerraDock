package terraform

import "testing"

const googleNetwork = `
resource "google_compute_instance" "web" {
  name         = "servidor"
  machine_type = "e2-micro"
  network_interface {
    network    = google_compute_network.main.id
    subnetwork = google_compute_subnetwork.app.id
  }
}

resource "google_compute_network" "main" {
  name                    = "red-principal"
  auto_create_subnetworks = false
}

resource "google_compute_subnetwork" "app" {
  name          = "app"
  network       = google_compute_network.main.id
  ip_cidr_range = "10.0.1.0/24"
}

resource "google_compute_instance" "loose" {
  name = "sin-subred"
  network_interface {
    network = google_compute_network.main.name
  }
}

resource "google_compute_instance" "default" {
  name = "red-predeterminada"
  network_interface {
    network = "default"
  }
}

resource "google_compute_firewall" "web" {
  name    = "https"
  network = google_compute_network.main.self_link
}

resource "google_container_cluster" "main" {
  name       = "principal"
  network    = google_compute_network.main.id
  subnetwork = google_compute_subnetwork.app.id
}

resource "google_storage_bucket" "files" {
  name = "archivos"
}

resource "docker_container" "other" {
  name    = "otro"
  network = google_compute_network.main.id
}
`

func TestGoogleNetworkContainsItsResources(t *testing.T) {
	a := Parse(map[string]string{"main.tf": googleNetwork})
	if !a.Valid {
		t.Fatalf("invalid: %#v", a.Diagnostics)
	}
	for id, want := range map[string]struct{ parent, category, label string }{
		"google_compute_network.main":     {"", "network", "red-principal"},
		"google_compute_subnetwork.app":   {"google_compute_network.main", "network", "app"},
		"google_compute_instance.web":     {"google_compute_subnetwork.app", "compute", "servidor"},
		"google_compute_instance.loose":   {"google_compute_network.main", "compute", "sin-subred"},
		"google_compute_instance.default": {"", "compute", "red-predeterminada"},
		"google_compute_firewall.web":     {"google_compute_network.main", "security", "https"},
		"google_container_cluster.main":   {"google_compute_subnetwork.app", "compute", "principal"},
		"google_storage_bucket.files":     {"", "storage", "archivos"},
		"docker_container.other":          {"", "other", "otro"},
	} {
		r := resourceByID(t, a, id)
		if r.ParentID != want.parent || r.Category != want.category || r.Label != want.label {
			t.Errorf("%s: parent %q, category %q, label %q", id, r.ParentID, r.Category, r.Label)
		}
	}
	if p := propertyByName(t, resourceByID(t, a, "google_compute_instance.web"), "machine_type"); !p.Editable {
		t.Error("the machine type is not editable from the inspector")
	}
}

func TestGoogleCategories(t *testing.T) {
	for resourceType, want := range map[string]string{
		"google_compute_address":                "network",
		"google_compute_router_nat":             "network",
		"google_compute_security_policy":        "security",
		"google_compute_disk":                   "storage",
		"google_compute_instance_group_manager": "compute",
		"google_compute_url_map":                "loadbalancer",
		"google_compute_global_forwarding_rule": "loadbalancer",
		"google_dns_managed_zone":               "network",
		"google_cloud_run_v2_service":           "compute",
		"google_cloudfunctions2_function":       "compute",
		"google_container_node_pool":            "compute",
		"google_sql_database_instance":          "database",
		"google_bigquery_dataset":               "database",
		"google_secret_manager_secret":          "security",
		"google_service_account":                "security",
		"google_project_iam_member":             "security",
		"google_pubsub_topic":                   "other",
	} {
		if got := category(resourceType); got != want {
			t.Errorf("%s: %q, want %q", resourceType, got, want)
		}
	}
}
