/**
 * The drawings of the architectures section: where each piece goes, in units
 * of a canvas WIDTH wide. The words live in text/, by the same ids. Each one
 * is also an example of the demo, which has all its code.
 */
export const WIDTH = 860;
export const CARD = { width: 168, height: 56 };
/** Who uses the system: outside every cloud, and narrower. */
export const PERSON = { width: 124, height: 56 };

export const singleCloud = [
  "web-app",
  "serverless-api",
  "azure-web",
  "google-api",
  "oci-network",
] as const;
export const multicloud = [
  "multicloud-backup",
  "multicloud-web",
  "multicloud-database",
] as const;
export type ArchitectureId =
  (typeof singleCloud)[number] | (typeof multicloud)[number];

export type GroupLabel =
  "vpc" | "vnet" | "vcn" | "public" | "private" | "publics" | "privates";

export type Group = {
  x: number;
  y: number;
  width: number;
  height: number;
} & (
  | { kind: "cloud"; name: "AWS" | "Azure" | "Google Cloud" | "Oracle Cloud" }
  | { kind: "network" | "subnet"; label: GroupLabel; icon: string }
);
/** `icon` is a file of assets/aws, azure, google or oci; a person has none. */
export type Piece = {
  id: string;
  x: number;
  y: number;
  icon?: string;
  service?: string;
};
export type Link = {
  from: string;
  to: string;
  label?: string;
  /** Only used when something fails. */
  reserve?: boolean;
  /** Where the line turns, if not halfway. */
  bend?: number;
};
export type Diagram = {
  height: number;
  groups: Group[];
  pieces: Piece[];
  links: Link[];
};

const VPC = "Arch_Amazon-Virtual-Private-Cloud_64";
const VCN = "OCI_VCN";
const PUBLIC = "Public-subnet_32";
const PRIVATE = "Private-subnet_32";
/** Oracle has one icon for every subnet. */
const OCI_SUBNET = "OCI_Route-Table-and-Security-List";
const AZURE_SUBNET = "02742-icon-service-Subnet";
const EC2 = { icon: "Arch_Amazon-EC2_64", service: "Amazon EC2" };
const ELB = { icon: "Arch_Elastic-Load-Balancing_64", service: "AWS ELB" };
const LAMBDA = { icon: "Arch_AWS-Lambda_64", service: "AWS Lambda" };
const VM = { icon: "OCI_Virtual-Machine", service: "OCI Compute" };
const BUCKET = { icon: "OCI_Buckets", service: "Object Storage" };

export const diagrams: Record<ArchitectureId, Diagram> = {
  "web-app": {
    height: 324,
    groups: [
      { kind: "cloud", name: "AWS", x: 152, y: 0, width: 708, height: 324 },
      {
        kind: "network",
        label: "vpc",
        icon: VPC,
        x: 168,
        y: 38,
        width: 676,
        height: 270,
      },
      {
        kind: "subnet",
        label: "publics",
        icon: PUBLIC,
        x: 184,
        y: 76,
        width: 200,
        height: 216,
      },
      {
        kind: "subnet",
        label: "privates",
        icon: PRIVATE,
        x: 412,
        y: 76,
        width: 416,
        height: 216,
      },
    ],
    pieces: [
      { id: "users", x: 0, y: 160 },
      { id: "balancer", x: 200, y: 160, ...ELB },
      { id: "serverA", x: 428, y: 118, ...EC2 },
      { id: "serverB", x: 428, y: 202, ...EC2 },
      {
        id: "database",
        x: 644,
        y: 160,
        icon: "Arch_Amazon-RDS_64",
        service: "Amazon RDS",
      },
    ],
    links: [
      { from: "users", to: "balancer" },
      { from: "balancer", to: "serverA" },
      { from: "balancer", to: "serverB" },
      { from: "serverA", to: "database" },
      { from: "serverB", to: "database" },
    ],
  },
  "serverless-api": {
    height: 136,
    groups: [
      { kind: "cloud", name: "AWS", x: 172, y: 0, width: 688, height: 136 },
    ],
    pieces: [
      { id: "users", x: 0, y: 56 },
      {
        id: "api",
        x: 196,
        y: 56,
        icon: "Arch_Amazon-API-Gateway_64",
        service: "API Gateway",
      },
      { id: "function", x: 432, y: 56, ...LAMBDA },
      {
        id: "table",
        x: 668,
        y: 56,
        icon: "Arch_Amazon-DynamoDB_64",
        service: "DynamoDB",
      },
    ],
    links: [
      { from: "users", to: "api" },
      { from: "api", to: "function" },
      { from: "function", to: "table" },
    ],
  },
  "azure-web": {
    height: 216,
    groups: [
      { kind: "cloud", name: "Azure", x: 152, y: 0, width: 708, height: 216 },
      {
        kind: "network",
        label: "vnet",
        icon: "10061-icon-service-Virtual-Networks",
        x: 364,
        y: 38,
        width: 480,
        height: 162,
      },
      {
        kind: "subnet",
        label: "public",
        icon: AZURE_SUBNET,
        x: 380,
        y: 76,
        width: 200,
        height: 108,
      },
      {
        kind: "subnet",
        label: "private",
        icon: AZURE_SUBNET,
        x: 628,
        y: 76,
        width: 200,
        height: 108,
      },
    ],
    pieces: [
      { id: "users", x: 0, y: 112 },
      {
        id: "address",
        x: 168,
        y: 112,
        icon: "10069-icon-service-Public-IP-Addresses",
        service: "Public IP",
      },
      {
        id: "server",
        x: 396,
        y: 112,
        icon: "10021-icon-service-Virtual-Machine",
        service: "Virtual Machine",
      },
      {
        id: "database",
        x: 644,
        y: 112,
        icon: "10131-icon-service-Azure-Database-PostgreSQL-Server",
        service: "PostgreSQL",
      },
    ],
    links: [
      { from: "users", to: "address" },
      { from: "address", to: "server" },
      { from: "server", to: "database" },
    ],
  },
  "google-api": {
    height: 264,
    groups: [
      {
        kind: "cloud",
        name: "Google Cloud",
        x: 172,
        y: 0,
        width: 688,
        height: 264,
      },
    ],
    pieces: [
      { id: "users", x: 0, y: 112 },
      {
        id: "api",
        x: 260,
        y: 112,
        icon: "CloudRun-512-color-rgb",
        service: "Cloud Run",
      },
      {
        id: "database",
        x: 600,
        y: 40,
        icon: "CloudSQL-512-color",
        service: "Cloud SQL",
      },
      {
        id: "images",
        x: 600,
        y: 112,
        icon: "Cloud_Storage-512-color",
        service: "Cloud Storage",
      },
      {
        id: "secret",
        x: 600,
        y: 184,
        icon: "secret_manager",
        service: "Secret Manager",
      },
    ],
    links: [
      { from: "users", to: "api" },
      { from: "api", to: "database" },
      { from: "api", to: "images" },
      { from: "api", to: "secret" },
    ],
  },
  "oci-network": {
    height: 216,
    groups: [
      {
        kind: "cloud",
        name: "Oracle Cloud",
        x: 152,
        y: 0,
        width: 708,
        height: 216,
      },
      {
        kind: "network",
        label: "vcn",
        icon: VCN,
        x: 168,
        y: 38,
        width: 456,
        height: 162,
      },
      {
        kind: "subnet",
        label: "public",
        icon: OCI_SUBNET,
        x: 408,
        y: 76,
        width: 200,
        height: 108,
      },
    ],
    pieces: [
      { id: "users", x: 0, y: 112 },
      {
        id: "gateway",
        x: 184,
        y: 112,
        icon: "OCI_Internet-Gateway",
        service: "Internet Gateway",
      },
      { id: "server", x: 424, y: 112, ...VM },
      { id: "files", x: 660, y: 112, ...BUCKET },
    ],
    links: [
      { from: "users", to: "gateway" },
      { from: "gateway", to: "server" },
    ],
  },
  "multicloud-backup": {
    height: 136,
    groups: [
      { kind: "cloud", name: "AWS", x: 0, y: 0, width: 512, height: 136 },
      {
        kind: "cloud",
        name: "Oracle Cloud",
        x: 644,
        y: 0,
        width: 216,
        height: 136,
      },
    ],
    pieces: [
      {
        id: "files",
        x: 24,
        y: 56,
        icon: "Arch_Amazon-Simple-Storage-Service_64",
        service: "Amazon S3",
      },
      { id: "function", x: 320, y: 56, ...LAMBDA },
      { id: "copies", x: 668, y: 56, ...BUCKET },
    ],
    links: [
      { from: "files", to: "function", label: "new" },
      { from: "function", to: "copies", label: "copy" },
    ],
  },
  "multicloud-web": {
    height: 344,
    groups: [
      { kind: "cloud", name: "AWS", x: 416, y: 0, width: 444, height: 164 },
      {
        kind: "network",
        label: "vpc",
        icon: VPC,
        x: 432,
        y: 38,
        width: 412,
        height: 110,
      },
      {
        kind: "cloud",
        name: "Oracle Cloud",
        x: 416,
        y: 180,
        width: 444,
        height: 164,
      },
      {
        kind: "network",
        label: "vcn",
        icon: VCN,
        x: 432,
        y: 218,
        width: 412,
        height: 110,
      },
    ],
    pieces: [
      { id: "users", x: 0, y: 144 },
      {
        id: "dns",
        x: 156,
        y: 144,
        icon: "Arch_Amazon-Route-53_64",
        service: "Route 53",
      },
      { id: "balancerA", x: 448, y: 76, ...ELB },
      { id: "serverA", x: 660, y: 76, ...EC2 },
      {
        id: "balancerB",
        x: 448,
        y: 256,
        icon: "OCI_Load-Balancer",
        service: "OCI Load Balancer",
      },
      { id: "serverB", x: 660, y: 256, ...VM },
    ],
    links: [
      { from: "users", to: "dns" },
      { from: "dns", to: "balancerA", label: "primary", bend: 370 },
      {
        from: "dns",
        to: "balancerB",
        label: "secondary",
        reserve: true,
        bend: 370,
      },
      { from: "balancerA", to: "serverA" },
      { from: "balancerB", to: "serverB", reserve: true },
    ],
  },
  "multicloud-database": {
    height: 312,
    groups: [
      { kind: "cloud", name: "AWS", x: 0, y: 0, width: 372, height: 312 },
      {
        kind: "network",
        label: "vpc",
        icon: VPC,
        x: 16,
        y: 38,
        width: 340,
        height: 258,
      },
      {
        kind: "subnet",
        label: "private",
        icon: PRIVATE,
        x: 32,
        y: 76,
        width: 200,
        height: 108,
      },
      {
        kind: "cloud",
        name: "Oracle Cloud",
        x: 488,
        y: 0,
        width: 372,
        height: 312,
      },
      {
        kind: "network",
        label: "vcn",
        icon: VCN,
        x: 504,
        y: 38,
        width: 340,
        height: 162,
      },
      {
        kind: "subnet",
        label: "private",
        icon: OCI_SUBNET,
        x: 628,
        y: 76,
        width: 200,
        height: 108,
      },
    ],
    pieces: [
      { id: "app", x: 48, y: 112, ...EC2 },
      {
        id: "gatewayA",
        x: 172,
        y: 224,
        icon: "Res_Amazon-VPC_VPN-Gateway_48",
        service: "VPN Gateway",
      },
      {
        id: "gatewayB",
        x: 520,
        y: 224,
        icon: "OCI_DRG",
        service: "DRG",
      },
      {
        id: "database",
        x: 644,
        y: 112,
        icon: "OCI_Autonomous-Database",
        service: "Autonomous DB",
      },
    ],
    links: [
      { from: "app", to: "gatewayA" },
      { from: "gatewayA", to: "gatewayB", label: "vpn" },
      { from: "gatewayB", to: "database" },
    ],
  },
};
