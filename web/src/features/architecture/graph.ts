import type { Edge, Node } from "@xyflow/react";
import type { Resource, ResourceEdge } from "../../lib/types";
import { isNetworkType, isSubnetType } from "../../lib/containers";
import { hidesValue, SENSITIVE_TEXT } from "../../lib/sensitive";
import { laneOf, LEAF } from "./layout/geometry";
import { gridLayout } from "./layout/grid";
import { layeredLayout } from "./layout/layered";

export { laneOf };

export type ResourceNodeData = {
  resource: Resource;
  childCount: number;
  muted: boolean;
} & Record<string, unknown>;
export type ResourceNode = Node<ResourceNodeData>;
export const isScope = (r: Resource) =>
  r.block === "resource" && (isNetworkType(r.type) || isSubnetType(r.type));

/**
 * How a full layout places the nodes. "grid" is the fixed grid; "layered"
 * puts references top to bottom (dagre) inside each container. While typing
 * neither runs: stabilize() keeps every place and fits the new nodes in.
 */
export type LayoutKind = "grid" | "layered";

/** Only explicit network/subnet references create containment. Other links remain edges. */
export function buildGraph(
  resources: Resource[],
  relationships: ResourceEdge[],
  selected: string,
  query = "",
  layout: LayoutKind = "grid",
): { nodes: ResourceNode[]; edges: Edge[] } {
  const byId = new Map(resources.map((r) => [r.id, r]));
  const children = new Map<string, Resource[]>();
  const parent = (r: Resource): string | undefined => {
    const p = r.parentId && byId.get(r.parentId);
    if (
      !p ||
      !isScope(p) ||
      p.id === r.id ||
      isNetworkType(r.type) ||
      (isSubnetType(r.type) && !isNetworkType(p.type))
    )
      return undefined;
    return p.id;
  };
  resources.forEach((r) => {
    const p = parent(r);
    if (p) {
      const list = children.get(p);
      if (list) list.push(r);
      else children.set(p, [r]);
    }
  });
  // Parents before children (React Flow needs it): each container, then its
  // subnets, then its resources; top-level containers first, then the loose
  // nodes lane by lane.
  const nodes: ResourceNode[] = [];
  const lowerQuery = query.toLowerCase();
  function add(r: Resource, parentId?: string) {
    const nested = children.get(r.id) ?? [];
    const matches =
      !query ||
      `${r.id} ${r.label} ${r.type}`.toLowerCase().includes(lowerQuery);
    nodes.push({
      id: r.id,
      type: isScope(r) ? "scope" : "resource",
      position: { x: 0, y: 0 },
      parentId,
      extent: parentId ? "parent" : undefined,
      style: LEAF,
      // Containers, then references (zIndex 2), then cards on top.
      zIndex: isScope(r) ? (parentId ? 1 : 0) : 3,
      selected: r.id === selected,
      data: { resource: r, childCount: nested.length, muted: !matches },
    });
    nested.filter(isScope).forEach((item) => add(item, r.id));
    nested.filter((item) => !isScope(item)).forEach((item) => add(item, r.id));
  }
  const roots = resources.filter((r) => !parent(r));
  roots.filter(isScope).forEach((r) => add(r));
  const loose = roots.filter((r) => !isScope(r));
  for (let lane = 0; lane <= 4; lane++)
    loose.filter((r) => laneOf(r) === lane).forEach((r) => add(r));
  const edges = relationships
    .filter((e) => byId.has(e.source) && byId.has(e.target))
    // Everything in Azure names its resource group: those lines would cover
    // the rest, so they only show for the selected block.
    .filter(
      (e) =>
        byId.get(e.source)!.type !== "azurerm_resource_group" ||
        e.source === selected ||
        e.target === selected,
    )
    .filter((e) => parent(byId.get(e.target)!) !== e.source)
    .map((e) => {
      const active = e.source === selected || e.target === selected;
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        // Drawn around the cards: see layout/route.ts.
        type: "routed",
        animated: false,
        // The canvas colors edges by class, for both themes; `style` keeps
        // the light colors that the SVG/PNG export draws.
        className: active ? "edge-active" : selected ? "edge-faded" : "",
        style: {
          stroke: active ? "#448ec1" : "#a0b4c7",
          strokeWidth: active ? 2 : 1.2,
          opacity: selected && !active ? 0.2 : 0.65,
        },
        data: { reason: e.label },
        // The selected resource's references go on top. Lines only cross a
        // card that was dragged over another; under it, they would seem to
        // start or end there.
        zIndex: active ? 4 : 2,
      };
    });
  return {
    nodes:
      layout === "layered" ? layeredLayout(nodes, edges) : gridLayout(nodes),
    edges,
  };
}

export const categoryNames: Record<string, string> = {
  network: "Networking",
  compute: "Compute",
  security: "Seguridad",
  storage: "Storage",
  database: "Database",
  loadbalancer: "Load balancing",
  variable: "Variables",
  local: "Valores locales",
  output: "Salidas",
  provider: "Proveedores",
  other: "Otros",
};
const ACRONYMS = new Set(
  "acl acm alb api cdn cpe db dhcp dns drg ebs ec2 ecr ecs efs eip eks elb iam ip kms lb nat oci sql rds s3 sns sqs ssm vcn vnic vpc vpn waf".split(
    " ",
  ),
);
export function shortType(type: string) {
  const names: Record<string, string> = {
    aws_vpc: "VPC",
    aws_subnet: "Subnet",
    aws_instance: "EC2 instance",
    aws_lb: "Load balancer",
    aws_db_instance: "RDS database",
    aws_db_subnet_group: "DB subnet group",
    aws_security_group: "Security group",
    aws_s3_bucket: "S3 bucket",
    aws_internet_gateway: "Internet gateway",
    aws_route_table: "Route table",
    aws_route: "Route",
    aws_nat_gateway: "NAT gateway",
    aws_eip: "Elastic IP",
    oci_core_vcn: "VCN",
    oci_core_subnet: "Subnet",
    oci_core_instance: "Compute instance",
    oci_containerengine_cluster: "Kubernetes cluster",
    oci_containerengine_node_pool: "Kubernetes node pool",
    oci_objectstorage_bucket: "Object Storage bucket",
    oci_mysql_mysql_db_system: "MySQL DB system",
    oci_psql_db_system: "PostgreSQL DB system",
    azurerm_linux_virtual_machine: "Linux virtual machine",
    azurerm_windows_virtual_machine: "Windows virtual machine",
    azurerm_lb: "Load balancer",
    azurerm_cosmosdb_account: "Cosmos DB account",
    azurerm_eventhub: "Event Hub",
    azurerm_kubernetes_cluster: "Kubernetes cluster",
    azurerm_mssql_database: "SQL database",
    azurerm_mssql_server: "SQL server",
    azurerm_mysql_flexible_server: "MySQL server",
    azurerm_postgresql_flexible_server: "PostgreSQL server",
    google_bigquery_dataset: "BigQuery dataset",
    google_bigquery_table: "BigQuery table",
    google_cloud_run_v2_job: "Cloud Run job",
    google_cloud_run_v2_service: "Cloud Run service",
    google_cloudfunctions2_function: "Cloud Run function",
    google_compute_network: "VPC network",
    google_compute_subnetwork: "Subnet",
    google_compute_firewall: "Firewall rule",
    google_compute_instance: "VM instance",
    google_container_cluster: "Kubernetes cluster",
    google_container_node_pool: "Kubernetes node pool",
    google_pubsub_subscription: "Pub/Sub subscription",
    google_pubsub_topic: "Pub/Sub topic",
    google_secret_manager_secret: "Secret",
    google_sql_database_instance: "Cloud SQL instance",
    google_storage_bucket: "Cloud Storage bucket",
    variable: "Variable",
    local: "Valor local",
    output: "Salida",
    provider: "Proveedor",
    module: "Módulo",
  };
  if (Object.hasOwn(names, type)) return names[type];
  const words = type
    .replace(/^aws_|^azurerm_|^google_(?:compute_)?|^oci_(?:core_)?/, "")
    // The service and the thing share the name: load_balancer_load_balancer.
    .replace(/^(\w+?)_\1(?=_|$)/, "$1")
    .split("_")
    .map((word) => (ACRONYMS.has(word) ? word.toUpperCase() : word))
    .join(" ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * What a node shows, to flash nodes that changed and to reuse the rest. The
 * read-only explanations are left out: they are long, never drawn on a card,
 * and would be serialized for every node on every update.
 */
export function nodeSignature(r: Resource) {
  return JSON.stringify([
    r.label,
    r.parentId,
    r.properties.map((p) => [
      p.name,
      p.expression,
      p.value,
      p.kind,
      p.editable,
      p.line,
    ]),
    r.dependsOn,
  ]);
}

/** The one value a card shows under its name, by kind of declaration. */
const detailProperties: Partial<Record<Resource["block"], string[]>> = {
  variable: ["default", "type"],
  local: ["value"],
  output: ["value"],
  provider: ["region"],
};

/**
 * The line under a card's name: its main value, hidden when Terraform would
 * redact it, or the file it is declared in.
 */
export function cardDetail(r: Resource): string {
  const names = detailProperties[r.block] ?? [
    "instance_type",
    "machine_type",
    "shape",
    "size",
    "sku_name",
    "db_workload",
    "engine",
    "database_version",
    "bucket_prefix",
    "internal",
  ];
  const p = names
    .map((name) => r.properties.find((p) => p.name === name))
    .find(Boolean);
  if (!p) return r.file;
  // "false" alone under a load balancer says nothing.
  if (p.name === "internal" && typeof p.value === "boolean")
    return p.value ? "interno" : "público";
  return hidesValue(r, p)
    ? SENSITIVE_TEXT
    : String(p.value ?? p.expression).replaceAll('"', "");
}

/**
 * count / for_each blocks are declarations, not expanded instances: the card
 * says so instead of drawing a guessed number of copies.
 */
export function repeatMark(
  r: Resource,
): { text: string; title: string } | null {
  const p = r.properties.find(
    (p) => p.name === "count" || p.name === "for_each",
  );
  if (!p) return null;
  return {
    text:
      p.name === "count" ? `× ${String(p.value ?? p.expression)}` : "for_each",
    title: `${p.name} = ${p.expression}. Se muestra el bloque declarado, sin expandir sus instancias.`,
  };
}

/** Network/subnet meta line: CIDR on the left; zone or child count on the right. */
export function scopeMeta(r: Resource, childCount: number): [string, string] {
  const find = (...names: string[]) =>
    r.properties.find((p) => names.includes(p.name));
  const cidr = find(
      "cidr_block",
      "cidr_blocks",
      "address_space",
      "address_prefixes",
      "ip_cidr_range",
    ),
    az = find("availability_zone", "availability_domain");
  const addresses = String(cidr?.value ?? cidr?.expression ?? "");
  return [
    // A VCN or an Azure network has a list of blocks: only the addresses, if they are literal.
    addresses.startsWith('["') ? addresses.replace(/[[\]"]/g, "") : addresses,
    az
      ? String(az.value ?? az.expression)
      : `${childCount} ${childCount === 1 ? "recurso" : "recursos"}`,
  ];
}
