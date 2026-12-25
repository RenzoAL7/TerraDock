package terraform

import "testing"

const azureNetwork = `
resource "azurerm_linux_virtual_machine" "web" {
  name                  = "vm-web"
  resource_group_name   = azurerm_resource_group.main.name
  size                  = "Standard_B1s"
  network_interface_ids = [azurerm_network_interface.web.id]
}

resource "azurerm_resource_group" "main" {
  name     = "rg-web"
  location = "eastus"
}

resource "azurerm_virtual_network" "main" {
  name                = "red-principal"
  resource_group_name = azurerm_resource_group.main.name
  address_space       = ["10.0.0.0/16"]
}

resource "azurerm_subnet" "app" {
  name                 = "app"
  virtual_network_name = azurerm_virtual_network.main.name
  address_prefixes     = ["10.0.1.0/24"]
}

resource "azurerm_network_interface" "web" {
  name = "nic-web"
  ip_configuration {
    name      = "interna"
    subnet_id = azurerm_subnet.app.id
  }
}

resource "azurerm_subnet_network_security_group_association" "app" {
  subnet_id                 = azurerm_subnet.app.id
  network_security_group_id = azurerm_network_security_group.web.id
}

resource "azurerm_network_security_group" "web" {
  name = "nsg-web"
}

resource "azurerm_postgresql_flexible_server" "db" {
  name                = "psql"
  delegated_subnet_id = azurerm_subnet.app.id
}

resource "azurerm_storage_account" "files" {
  name = "starchivos"
}
`

func TestAzureNetworkContainsItsResources(t *testing.T) {
	a := Parse(map[string]string{"main.tf": azureNetwork})
	if !a.Valid {
		t.Fatalf("invalid: %#v", a.Diagnostics)
	}
	for id, want := range map[string]struct{ parent, category, label string }{
		"azurerm_resource_group.main":                           {"", "other", "rg-web"},
		"azurerm_virtual_network.main":                          {"", "network", "red-principal"},
		"azurerm_subnet.app":                                    {"azurerm_virtual_network.main", "network", "app"},
		"azurerm_network_interface.web":                         {"azurerm_subnet.app", "network", "nic-web"},
		"azurerm_linux_virtual_machine.web":                     {"azurerm_subnet.app", "compute", "vm-web"},
		"azurerm_network_security_group.web":                    {"", "security", "nsg-web"},
		"azurerm_postgresql_flexible_server.db":                 {"azurerm_subnet.app", "database", "psql"},
		"azurerm_storage_account.files":                         {"", "storage", "starchivos"},
		"azurerm_subnet_network_security_group_association.app": {"azurerm_subnet.app", "security", "app"},
	} {
		r := resourceByID(t, a, id)
		if r.ParentID != want.parent || r.Category != want.category || r.Label != want.label {
			t.Errorf("%s: parent %q, category %q, label %q", id, r.ParentID, r.Category, r.Label)
		}
	}
	if p := propertyByName(t, resourceByID(t, a, "azurerm_linux_virtual_machine.web"), "size"); !p.Editable {
		t.Error("the size is not editable from the inspector")
	}
}

// A machine follows its interface only when that interface says where it is.
func TestAzureMachineWithoutAKnownPlace(t *testing.T) {
	for _, body := range []string{
		`network_interface_ids = var.nics`,
		`network_interface_ids = [azurerm_network_interface.missing.id]`,
		`network_interface_ids = [azurerm_network_interface.loose.id]`,
		`network_interface_ids = [azurerm_storage_account.files.id]`,
		`network_interface_ids = []`,
	} {
		a := Parse(map[string]string{"main.tf": `
variable "nics" {}
resource "azurerm_storage_account" "files" { name = "f" }
resource "azurerm_network_interface" "loose" { name = "nic" }
resource "azurerm_linux_virtual_machine" "web" {
  ` + body + `
}
`})
		if r := resourceByID(t, a, "azurerm_linux_virtual_machine.web"); r.ParentID != "" {
			t.Errorf("%s: parent %q", body, r.ParentID)
		}
	}
}

func TestAzureCategories(t *testing.T) {
	for resourceType, want := range map[string]string{
		"azurerm_lb_rule":                    "loadbalancer",
		"azurerm_public_ip":                  "network",
		"azurerm_private_dns_zone":           "network",
		"azurerm_network_security_rule":      "security",
		"azurerm_linux_web_app":              "compute",
		"azurerm_kubernetes_cluster":         "compute",
		"azurerm_container_registry":         "compute",
		"azurerm_mssql_database":             "database",
		"azurerm_cosmosdb_account":           "database",
		"azurerm_key_vault_secret":           "security",
		"azurerm_role_assignment":            "security",
		"azurerm_storage_container":          "storage",
		"azurerm_managed_disk":               "storage",
		"azurerm_servicebus_queue":           "other",
		"azurerm_log_analytics_workspace":    "other",
		"azurerm_virtual_machine_scale_set":  "compute",
		"azurerm_virtual_network_gateway":    "network",
		"azurerm_application_security_group": "security",
	} {
		if got := category(resourceType); got != want {
			t.Errorf("%s: %q, want %q", resourceType, got, want)
		}
	}
}
