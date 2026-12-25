/**
 * The official Azure icon of each Terraform type, as a file name of
 * `src/assets/azure` (the name it has in Microsoft's package).
 */
const exact: Record<string, string> = {
  azurerm_application_gateway: "10076-icon-service-Application-Gateways",
  azurerm_application_insights: "00012-icon-service-Application-Insights",
  azurerm_application_security_group:
    "10244-icon-service-Application-Security-Groups",
  azurerm_bastion_host: "02422-icon-service-Bastions",
  azurerm_container_app_environment:
    "02989-icon-service-Container-Apps-Environments",
  azurerm_container_group: "10104-icon-service-Container-Instances",
  azurerm_linux_function_app: "10029-icon-service-Function-Apps",
  azurerm_linux_virtual_machine_scale_set: "10034-icon-service-VM-Scale-Sets",
  azurerm_linux_web_app: "10035-icon-service-App-Services",
  azurerm_local_network_gateway: "10077-icon-service-Local-Network-Gateways",
  azurerm_managed_disk: "10032-icon-service-Disks",
  azurerm_private_endpoint: "02579-icon-service-Private-Endpoints",
  azurerm_public_ip: "10069-icon-service-Public-IP-Addresses",
  azurerm_redis_cache: "10137-icon-service-Cache-Redis",
  azurerm_resource_group: "10007-icon-service-Resource-Groups",
  azurerm_service_plan: "00046-icon-service-App-Service-Plans",
  azurerm_static_web_app: "01007-icon-service-Static-Apps",
  azurerm_storage_blob: "10780-icon-service-Blob-Block",
  azurerm_storage_container: "10839-icon-service-Storage-Container",
  azurerm_storage_queue: "10840-icon-service-Storage-Queue",
  azurerm_storage_share: "10838-icon-service-Storage-Azure-Files",
  azurerm_storage_table: "10841-icon-service-Table",
  azurerm_subnet: "02742-icon-service-Subnet",
  azurerm_user_assigned_identity: "10227-icon-service-Managed-Identities",
  azurerm_virtual_machine_scale_set: "10034-icon-service-VM-Scale-Sets",
  azurerm_virtual_network_gateway:
    "10063-icon-service-Virtual-Network-Gateways",
  azurerm_virtual_network_gateway_connection: "10081-icon-service-Connections",
  azurerm_windows_function_app: "10029-icon-service-Function-Apps",
  azurerm_windows_virtual_machine_scale_set: "10034-icon-service-VM-Scale-Sets",
  azurerm_windows_web_app: "10035-icon-service-App-Services",
};
const NSG = "10067-icon-service-Network-Security-Groups";
const VM = "10021-icon-service-Virtual-Machine";
/** Families: the first prefix that matches. */
const families: [prefix: string, icon: string][] = [
  ["azurerm_api_management", "10042-icon-service-API-Management-Services"],
  ["azurerm_app_configuration", "10219-icon-service-App-Configuration"],
  ["azurerm_cdn_frontdoor_", "10073-icon-service-Front-Door-and-CDN-Profiles"],
  ["azurerm_cognitive_", "10162-icon-service-Cognitive-Services"],
  ["azurerm_container_app", "02884-icon-service-Worker-Container-App"],
  ["azurerm_container_registry", "10105-icon-service-Container-Registries"],
  ["azurerm_cosmosdb_", "10121-icon-service-Azure-Cosmos-DB"],
  ["azurerm_dns_", "10064-icon-service-DNS-Zones"],
  ["azurerm_eventgrid_", "10206-icon-service-Event-Grid-Topics"],
  ["azurerm_eventhub", "00039-icon-service-Event-Hubs"],
  ["azurerm_firewall", "10084-icon-service-Firewalls"],
  ["azurerm_iothub", "10182-icon-service-IoT-Hub"],
  ["azurerm_key_vault", "10245-icon-service-Key-Vaults"],
  ["azurerm_kubernetes_", "10023-icon-service-Kubernetes-Services"],
  ["azurerm_lb", "10062-icon-service-Load-Balancers"],
  ["azurerm_linux_virtual_machine", VM],
  ["azurerm_log_analytics_", "00009-icon-service-Log-Analytics-Workspaces"],
  ["azurerm_monitor_", "00001-icon-service-Monitor"],
  ["azurerm_mssql_database", "10130-icon-service-SQL-Database"],
  ["azurerm_mssql_", "10132-icon-service-SQL-Server"],
  ["azurerm_mysql_", "10122-icon-service-Azure-Database-MySQL-Server"],
  ["azurerm_nat_gateway", "10310-icon-service-NAT"],
  ["azurerm_network_interface_security_group_", NSG],
  ["azurerm_network_interface", "10080-icon-service-Network-Interfaces"],
  ["azurerm_network_security_", NSG],
  [
    "azurerm_postgresql_",
    "10131-icon-service-Azure-Database-PostgreSQL-Server",
  ],
  ["azurerm_private_dns_", "10064-icon-service-DNS-Zones"],
  [
    "azurerm_role_",
    "10340-icon-service-Entra-Identity-Roles-and-Administrators",
  ],
  ["azurerm_route", "10082-icon-service-Route-Tables"],
  ["azurerm_search_", "10044-icon-service-Cognitive-Search"],
  ["azurerm_servicebus_", "10836-icon-service-Azure-Service-Bus"],
  ["azurerm_signalr_", "10052-icon-service-SignalR"],
  ["azurerm_storage_", "10086-icon-service-Storage-Accounts"],
  ["azurerm_subnet_nat_gateway_", "10310-icon-service-NAT"],
  ["azurerm_subnet_network_security_", NSG],
  ["azurerm_subnet_route_table_", "10082-icon-service-Route-Tables"],
  ["azurerm_virtual_machine", VM],
  ["azurerm_virtual_network", "10061-icon-service-Virtual-Networks"],
  ["azurerm_windows_virtual_machine", VM],
];

export function azureIconName(type: string): string | undefined {
  return Object.hasOwn(exact, type)
    ? exact[type]
    : families.find(([prefix]) => type.startsWith(prefix))?.[1];
}

/** Every icon the map uses, to check that its file is there. */
export const azureIconNames = [
  ...new Set([...Object.values(exact), ...families.map(([, icon]) => icon)]),
].sort();
