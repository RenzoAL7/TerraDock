/**
 * The official Google Cloud icon of each Terraform type, as a file name of
 * `src/assets/google` (the name it has in Google's packages). Since 2025 only
 * the main products have an icon of their own, in four colors; the others keep
 * the blue one, which Google still publishes.
 */
const VPC = "virtual_private_cloud";
const BALANCER = "cloud_load_balancing";
const COMPUTE = "ComputeEngine-512-color-rgb";
const DISK = "persistent_disk";
const FUNCTIONS = "cloud_functions";
const IAM = "identity_and_access_management";
/** Families: the first prefix that matches, so exceptions go first. */
const families: [prefix: string, icon: string][] = [
  ["google_alloydb_", "AlloyDB-512-color"],
  ["google_app_engine_", "app_engine"],
  ["google_artifact_registry_", "artifact_registry"],
  ["google_bigquery_", "BigQuery-512-color"],
  ["google_bigtable_", "bigtable"],
  ["google_certificate_manager_", "certificate_manager"],
  ["google_cloud_run_", "CloudRun-512-color-rgb"],
  ["google_cloud_scheduler_", "cloud_scheduler"],
  ["google_cloud_tasks_", "cloud_tasks"],
  ["google_cloudbuild_", "cloud_build"],
  ["google_cloudfunctions_", FUNCTIONS],
  ["google_cloudfunctions2_", FUNCTIONS],
  ["google_compute_address", "cloud_external_ip_addresses"],
  ["google_compute_attached_disk", DISK],
  ["google_compute_autoscaler", COMPUTE],
  ["google_compute_backend_", BALANCER],
  ["google_compute_disk", DISK],
  ["google_compute_firewall", "cloud_firewall_rules"],
  ["google_compute_forwarding_rule", BALANCER],
  ["google_compute_global_address", "cloud_external_ip_addresses"],
  ["google_compute_global_forwarding_rule", BALANCER],
  ["google_compute_health_check", BALANCER],
  ["google_compute_image", DISK],
  ["google_compute_instance", COMPUTE],
  ["google_compute_managed_ssl_certificate", "certificate_manager"],
  ["google_compute_network_endpoint", BALANCER],
  ["google_compute_network", VPC],
  ["google_compute_region_autoscaler", COMPUTE],
  ["google_compute_region_instance_", COMPUTE],
  ["google_compute_region_", BALANCER],
  ["google_compute_router_nat", "cloud_nat"],
  ["google_compute_router", "cloud_router"],
  ["google_compute_route", "cloud_routes"],
  ["google_compute_security_policy", "cloud_armor"],
  ["google_compute_snapshot", DISK],
  ["google_compute_ssl_certificate", "certificate_manager"],
  ["google_compute_subnetwork", "cloud_network"],
  ["google_compute_target_", BALANCER],
  ["google_compute_url_map", BALANCER],
  ["google_compute_vpn_", "cloud_vpn"],
  ["google_container_", "GKE-512-color"],
  ["google_dns_", "cloud_dns"],
  ["google_eventarc_", "eventarc"],
  ["google_filestore_", "filestore"],
  ["google_firestore_", "firestore"],
  ["google_iam_", IAM],
  ["google_kms_", "key_management_service"],
  ["google_logging_", "cloud_logging"],
  ["google_monitoring_", "cloud_monitoring"],
  ["google_project_iam_", IAM],
  ["google_project_service", "api"],
  ["google_project", "project"],
  ["google_pubsub_", "pubsub"],
  ["google_redis_", "memorystore"],
  ["google_secret_manager_", "secret_manager"],
  ["google_service_account", IAM],
  ["google_service_networking_", "private_connectivity"],
  ["google_spanner_", "CloudSpanner-512-color"],
  ["google_sql_", "CloudSQL-512-color"],
  ["google_storage_", "Cloud_Storage-512-color"],
  ["google_vpc_access_", "private_connectivity"],
  ["google_workflows_", "workflows"],
];

export function googleIconName(type: string): string | undefined {
  return families.find(([prefix]) => type.startsWith(prefix))?.[1];
}

/** Every icon the map uses, to check that its file is there. */
export const googleIconNames = [
  ...new Set(families.map(([, icon]) => icon)),
].sort();
