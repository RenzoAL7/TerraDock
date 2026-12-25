/** The types the diagram draws as containers: networks, and their subnets. */
const networks = [
  "aws_vpc",
  "oci_core_vcn",
  "azurerm_virtual_network",
  "google_compute_network",
];
const subnets = [
  "aws_subnet",
  "oci_core_subnet",
  "azurerm_subnet",
  "google_compute_subnetwork",
];

export const isNetworkType = (type: string) => networks.includes(type);
export const isSubnetType = (type: string) => subnets.includes(type);
