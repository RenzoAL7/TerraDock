/**
 * The official OCI icon of each Terraform type, as a file name of
 * `src/assets/oci` (the label it has in Oracle's deck).
 */
const exact: Record<string, string> = {
  oci_core_boot_volume_backup: "OCI_Backup-Restore",
  oci_core_cpe: "OCI_Customer-Premises-Equipment",
  oci_core_instance_configuration: "OCI_Instance-Pools",
  oci_core_instance_pool: "OCI_Instance-Pools",
  oci_core_internet_gateway: "OCI_Internet-Gateway",
  oci_core_ipsec: "OCI_Site-to-Site-VPN",
  oci_core_local_peering_gateway: "OCI_Local-Peering-Gateway",
  oci_core_nat_gateway: "OCI_NAT-Gateway",
  oci_core_service_gateway: "OCI_Service-Gateway",
  // Oracle labels a subnet with the icon of its route table and security list.
  oci_core_subnet: "OCI_Route-Table-and-Security-List",
  oci_core_vcn: "OCI_VCN",
  oci_core_volume_backup: "OCI_Backup-Restore",
  oci_database_autonomous_database: "OCI_Autonomous-Database",
  oci_database_db_system: "OCI_Base-Database",
  oci_file_storage_mount_target: "OCI_File-Storage-Mount-Target",
  oci_identity_compartment: "OCI_Compartments",
  oci_identity_dynamic_group: "OCI_User-Group",
  oci_identity_group: "OCI_User-Group",
  oci_identity_policy: "OCI_Policies",
  oci_identity_user: "OCI_User",
  oci_kms_vault: "OCI_Vault",
  oci_load_balancer_load_balancer: "OCI_Flexible-Load-Balancer",
  oci_monitoring_alarm: "OCI_Alarms",
  oci_objectstorage_bucket: "OCI_Buckets",
};
/** Families: the first prefix that matches. */
const families: [prefix: string, icon: string][] = [
  ["oci_apigateway_", "OCI_API-Gateway"],
  ["oci_artifacts_container_", "OCI_Container-Registry"],
  ["oci_autoscaling_", "OCI_Autoscaling"],
  ["oci_bastion_", "OCI_Bastion"],
  ["oci_certificates_management_", "OCI_Certificates"],
  ["oci_cloud_guard_", "OCI_Cloud-Guard"],
  ["oci_container_instances_", "OCI_Container-Instances"],
  ["oci_containerengine_", "OCI_Kubernetes-Engine"],
  ["oci_core_boot_volume", "OCI_Block-Storage"],
  ["oci_core_default_route_table", "OCI_Route-Table"],
  ["oci_core_default_security_list", "OCI_Security-Lists"],
  ["oci_core_drg", "OCI_DRG"],
  ["oci_core_instance", "OCI_Virtual-Machine"],
  ["oci_core_network_security_group", "OCI_NSG"],
  ["oci_core_route_table", "OCI_Route-Table"],
  ["oci_core_security_list", "OCI_Security-Lists"],
  ["oci_core_vnic", "OCI_VNIC"],
  ["oci_core_volume", "OCI_Block-Storage"],
  ["oci_database_autonomous_", "OCI_Autonomous-Database"],
  ["oci_database_cloud_exadata_", "OCI_Exadata"],
  ["oci_database_exadata_", "OCI_Exadata"],
  ["oci_devops_", "OCI_DevOps"],
  ["oci_dns_", "OCI_DNS"],
  ["oci_email_", "OCI_Email-Delivery"],
  ["oci_events_", "OCI_Events"],
  ["oci_file_storage_", "OCI_File-Storage"],
  ["oci_functions_", "OCI_Functions"],
  ["oci_identity_", "OCI_IAM"],
  ["oci_kms_", "OCI_Key-Management"],
  ["oci_load_balancer_", "OCI_Load-Balancer"],
  ["oci_logging_", "OCI_Logging"],
  ["oci_monitoring_", "OCI_Monitoring"],
  ["oci_mysql_", "OCI_MySQL-Database-System"],
  ["oci_network_firewall_", "OCI_Firewall"],
  ["oci_network_load_balancer_", "OCI_Load-Balancer"],
  ["oci_nosql_", "OCI_NoSQL-Database"],
  ["oci_objectstorage_", "OCI_Object-Storage"],
  ["oci_ons_", "OCI_Notifications"],
  ["oci_psql_", "OCI_PostgreSQL"],
  ["oci_queue_", "OCI_Queue"],
  ["oci_resourcemanager_", "OCI_Resource-Manager"],
  ["oci_sch_", "OCI_Service-Connector-Hub"],
  ["oci_streaming_", "OCI_Streaming"],
  ["oci_vault_", "OCI_Vault"],
  ["oci_waf_", "OCI_WAF"],
];

export function ociIconName(type: string): string | undefined {
  return Object.hasOwn(exact, type)
    ? exact[type]
    : families.find(([prefix]) => type.startsWith(prefix))?.[1];
}

/** Every icon the map uses, to check that its file is there. */
export const ociIconNames = [
  ...new Set([...Object.values(exact), ...families.map(([, icon]) => icon)]),
].sort();
