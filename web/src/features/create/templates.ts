import type {
  Category,
  NewAttribute,
  NewBlock,
  NewResource,
  Resource,
} from "../../lib/types";
import { rangeOf, subrange, type Range } from "../../lib/ranges";

/** A declaration that the user picks for an argument. */
interface Reference {
  /** Resource type, or "variable" for an input variable. */
  type: string;
  /** Attribute of the referenced resource, e.g. `id` or `arn`. */
  attribute?: string;
  /** Part of the name of the variable that fits; its argument if absent. */
  named?: string;
  /** The argument takes several: the one picked goes in a list. */
  list?: boolean;
  label: string;
  /** The provider requires it: say so when nothing is picked. */
  required: boolean;
}

/**
 * One argument of a template. Literals are written as they are; `fromName`
 * derives a text from the resource name; `expression` is a fixed HCL
 * expression; `reference` points to a declaration the user picks.
 */
export type TemplateAttribute = { name: string } & (
  | { value: string | number | boolean }
  | {
      fromName: (name: string) => string;
      /** Why the derived value differs from the name, if it had to. */
      notice?: (name: string) => string;
    }
  | { expression: string }
  | { reference: Reference }
  /** A free range of the network it goes in; in a list if it takes several. */
  | { range: "text" | "list" }
  /** Another attribute of what `follows` points to, picked only once. */
  | { follows: string; attribute: string }
);

/** A nested block, only for the types that cannot do without it. */
export interface TemplateBlock {
  type: string;
  attributes: TemplateAttribute[];
  blocks?: TemplateBlock[];
}

/** Whether what is inside a subnet can have an address on the internet. */
export type Access = "private" | "public";

export type Provider = "AWS" | "Azure" | "Google Cloud" | "OCI";

export interface ResourceTemplate {
  type: string;
  /** Same category as the parser, so icons match the diagram. */
  category: Category;
  label: string;
  description: string;
  defaultName: string;
  attributes: TemplateAttribute[];
  blocks?: TemplateBlock[];
  /** What each choice adds, for the types that are public or private. */
  access?: Record<Access, { attributes: TemplateAttribute[]; hint: string }>;
  /** Shown in the dialog whenever the template is chosen. */
  notice?: string;
}

const lambdaTrust = `jsonencode({
  Version = "2012-10-17"
  Statement = [{
    Action    = "sts:AssumeRole"
    Effect    = "Allow"
    Principal = { Service = "lambda.amazonaws.com" }
  }]
})`;

/**
 * The AWS resources most often drawn first, each with the arguments AWS
 * requires and nothing else. Values are starting points, not recommendations.
 */
const awsTemplates: ResourceTemplate[] = [
  {
    type: "aws_vpc",
    category: "network",
    label: "VPC",
    description: "Red privada con su bloque CIDR.",
    defaultName: "main",
    attributes: [{ name: "cidr_block", value: "10.0.0.0/16" }],
  },
  {
    type: "aws_subnet",
    category: "network",
    label: "Subred",
    description: "Parte de una VPC, pública o privada.",
    defaultName: "app",
    attributes: [
      {
        name: "vpc_id",
        reference: {
          type: "aws_vpc",
          attribute: "id",
          label: "VPC",
          required: true,
        },
      },
      { name: "cidr_block", range: "text" },
    ],
    access: {
      private: {
        attributes: [],
        hint: "Sus máquinas no reciben IP pública: desde internet no se llega a ellas.",
      },
      public: {
        attributes: [{ name: "map_public_ip_on_launch", value: true }],
        hint: "Sus máquinas reciben IP pública. Para salir a internet también hace falta un internet gateway y una tabla de rutas que lleve a él.",
      },
    },
  },
  {
    type: "aws_security_group",
    category: "security",
    label: "Grupo de seguridad",
    description: "Reglas de tráfico; sin reglas no permite entradas.",
    defaultName: "web",
    attributes: [
      { name: "name", fromName: (name) => name },
      { name: "description", value: "Administrado con Terraform" },
      {
        name: "vpc_id",
        reference: {
          type: "aws_vpc",
          attribute: "id",
          label: "VPC",
          required: false,
        },
      },
    ],
  },
  {
    type: "aws_instance",
    category: "compute",
    label: "Instancia EC2",
    description: "Máquina virtual con una AMI y un tipo de instancia.",
    defaultName: "web",
    attributes: [
      {
        name: "ami",
        reference: { type: "variable", label: "AMI", required: true },
      },
      { name: "instance_type", value: "t3.micro" },
      {
        name: "subnet_id",
        reference: {
          type: "aws_subnet",
          attribute: "id",
          label: "Subred",
          required: false,
        },
      },
    ],
  },
  {
    type: "aws_s3_bucket",
    category: "storage",
    label: "Bucket S3",
    description: "Almacenamiento de objetos con un prefijo de nombre.",
    defaultName: "assets",
    attributes: [
      {
        name: "bucket_prefix",
        fromName: bucketPrefix,
        notice: bucketNotice,
      },
    ],
  },
  {
    type: "aws_iam_role",
    category: "security",
    label: "Rol IAM",
    description: "Rol que puede asumir una función Lambda.",
    defaultName: "lambda",
    attributes: [
      { name: "name", fromName: (name) => name },
      { name: "assume_role_policy", expression: lambdaTrust },
    ],
  },
  {
    type: "aws_lambda_function",
    category: "compute",
    label: "Función Lambda",
    description: "Código empaquetado en lambda.zip con un rol de ejecución.",
    defaultName: "handler",
    attributes: [
      { name: "function_name", fromName: (name) => name },
      {
        name: "role",
        reference: {
          type: "aws_iam_role",
          attribute: "arn",
          label: "Rol IAM",
          required: true,
        },
      },
      { name: "runtime", value: "python3.12" },
      { name: "handler", value: "index.handler" },
      { name: "filename", value: "lambda.zip" },
    ],
  },
  {
    type: "aws_db_instance",
    category: "database",
    label: "Base de datos RDS",
    description:
      "PostgreSQL cifrado, con la contraseña gestionada por AWS; se puede destruir sin snapshot final.",
    defaultName: "db",
    attributes: [
      { name: "engine", value: "postgres" },
      { name: "instance_class", value: "db.t3.micro" },
      { name: "allocated_storage", value: 20 },
      { name: "username", value: "app" },
      { name: "manage_master_user_password", value: true },
      { name: "storage_encrypted", value: true },
      // Destroyable as is, so it can be created and removed in Floci.
      { name: "deletion_protection", value: false },
      { name: "skip_final_snapshot", value: true },
    ],
    notice:
      "Para AWS real, activa deletion_protection y quita skip_final_snapshot.",
  },
  {
    type: "aws_internet_gateway",
    category: "network",
    label: "Internet gateway",
    description: "Salida a internet para una VPC.",
    defaultName: "main",
    attributes: [
      {
        name: "vpc_id",
        reference: {
          type: "aws_vpc",
          attribute: "id",
          label: "VPC",
          required: false,
        },
      },
    ],
  },
];

const reference = (
  name: string,
  type: string,
  label: string,
  named = name,
): TemplateAttribute => ({
  name,
  reference: {
    type,
    attribute: type === "variable" ? undefined : "id",
    named,
    label,
    required: true,
  },
});
/** Where a resource lives in OCI: almost every type asks for it. */
const compartment = reference(
  "compartment_id",
  "variable",
  "Compartimento",
  "compartment",
);
const vcn = reference("vcn_id", "oci_core_vcn", "VCN");
const displayName: TemplateAttribute = {
  name: "display_name",
  fromName: (name) => name,
};

/** The same for OCI: checked against the documentation of its provider. */
const ociTemplates: ResourceTemplate[] = [
  {
    type: "oci_core_vcn",
    category: "network",
    label: "VCN",
    description: "Red virtual en la nube con su bloque CIDR.",
    defaultName: "main",
    attributes: [
      compartment,
      displayName,
      { name: "cidr_blocks", expression: '["10.0.0.0/16"]' },
    ],
  },
  {
    type: "oci_core_subnet",
    category: "network",
    label: "Subred",
    description: "Parte de una VCN, pública o privada.",
    defaultName: "app",
    attributes: [
      compartment,
      vcn,
      displayName,
      { name: "cidr_block", range: "text" },
    ],
    access: {
      private: {
        attributes: [{ name: "prohibit_public_ip_on_vnic", value: true }],
        hint: "Ninguna de sus máquinas puede tener IP pública.",
      },
      public: {
        attributes: [{ name: "prohibit_public_ip_on_vnic", value: false }],
        hint: "Sus máquinas pueden tener IP pública. Para salir a internet también hace falta un internet gateway y una tabla de rutas que lleve a él.",
      },
    },
  },
  {
    type: "oci_core_network_security_group",
    category: "security",
    label: "Grupo de seguridad de red",
    description: "Agrupa recursos para darles las mismas reglas de tráfico.",
    defaultName: "web",
    attributes: [compartment, vcn, displayName],
  },
  {
    type: "oci_core_instance",
    category: "compute",
    label: "Instancia de Compute",
    description: "Máquina virtual con una imagen y una forma (shape) flexible.",
    defaultName: "web",
    attributes: [
      compartment,
      reference("availability_domain", "variable", "Dominio de disponibilidad"),
      displayName,
      { name: "shape", value: "VM.Standard.E5.Flex" },
    ],
    blocks: [
      {
        type: "shape_config",
        attributes: [
          { name: "ocpus", value: 1 },
          { name: "memory_in_gbs", value: 8 },
        ],
      },
      {
        type: "create_vnic_details",
        attributes: [reference("subnet_id", "oci_core_subnet", "Subred")],
      },
      {
        type: "source_details",
        attributes: [
          { name: "source_type", value: "image" },
          reference("source_id", "variable", "Imagen", "image"),
        ],
      },
    ],
  },
  {
    type: "oci_objectstorage_bucket",
    category: "storage",
    label: "Bucket de Object Storage",
    description: "Almacenamiento de objetos, sin acceso público.",
    defaultName: "assets",
    attributes: [
      compartment,
      reference("namespace", "variable", "Espacio de nombres"),
      { name: "name", fromName: (name) => name },
      { name: "access_type", value: "NoPublicAccess" },
    ],
  },
  {
    type: "oci_database_autonomous_database",
    category: "database",
    label: "Autonomous Database",
    description: "Base de datos Oracle que se administra sola.",
    defaultName: "db",
    attributes: [
      compartment,
      displayName,
      { name: "db_name", fromName: databaseName },
      { name: "db_workload", value: "OLTP" },
      { name: "compute_model", value: "ECPU" },
      { name: "compute_count", value: 2 },
      { name: "data_storage_size_in_tbs", value: 1 },
      reference("admin_password", "variable", "Contraseña del administrador"),
    ],
    notice:
      "Declara la variable de la contraseña con sensitive = true y no escribas su valor en el código.",
  },
  {
    type: "oci_load_balancer_load_balancer",
    category: "loadbalancer",
    label: "Balanceador de carga",
    description: "Reparte las peticiones entre varios servidores.",
    defaultName: "web",
    attributes: [
      compartment,
      displayName,
      { name: "shape", value: "flexible" },
      {
        name: "subnet_ids",
        reference: {
          type: "oci_core_subnet",
          attribute: "id",
          list: true,
          label: "Subred",
          required: true,
        },
      },
    ],
    blocks: [
      {
        type: "shape_details",
        attributes: [
          { name: "minimum_bandwidth_in_mbps", value: 10 },
          { name: "maximum_bandwidth_in_mbps", value: 10 },
        ],
      },
    ],
  },
  {
    type: "oci_core_internet_gateway",
    category: "network",
    label: "Internet gateway",
    description: "Salida a internet para una VCN.",
    defaultName: "main",
    attributes: [compartment, vcn, displayName],
  },
  {
    type: "oci_identity_compartment",
    category: "security",
    label: "Compartimento",
    description: "Carpeta para agrupar recursos y sus permisos.",
    defaultName: "app",
    attributes: [
      reference(
        "compartment_id",
        "variable",
        "Compartimento superior",
        "compartment",
      ),
      { name: "name", fromName: (name) => name },
      { name: "description", value: "Administrado con Terraform" },
    ],
  },
];

const azureName: TemplateAttribute = {
  name: "name",
  fromName: (name) => name.replaceAll("_", "-"),
};
/** Almost every type goes in a resource group, and in its region. */
const inGroup: TemplateAttribute[] = [
  {
    name: "resource_group_name",
    reference: {
      type: "azurerm_resource_group",
      attribute: "name",
      label: "Grupo de recursos",
      required: true,
    },
  },
  { name: "location", follows: "resource_group_name", attribute: "location" },
];
const uniqueName =
  "El nombre no puede repetirse en todo Azure: cámbialo si ya está en uso.";

/** The same for Azure: checked against the schema of its provider. */
const azureTemplates: ResourceTemplate[] = [
  {
    type: "azurerm_resource_group",
    category: "other",
    label: "Grupo de recursos",
    description: "Carpeta y región de tus recursos: es lo primero que se crea.",
    defaultName: "main",
    attributes: [azureName, { name: "location", value: "eastus" }],
  },
  {
    type: "azurerm_virtual_network",
    category: "network",
    label: "Red virtual",
    description: "Red privada (VNet) con su bloque CIDR.",
    defaultName: "main",
    attributes: [
      azureName,
      ...inGroup,
      { name: "address_space", expression: '["10.0.0.0/16"]' },
    ],
  },
  {
    type: "azurerm_subnet",
    category: "network",
    label: "Subred",
    description: "Rango de direcciones dentro de una red virtual.",
    defaultName: "app",
    attributes: [
      azureName,
      {
        name: "virtual_network_name",
        reference: {
          type: "azurerm_virtual_network",
          attribute: "name",
          label: "Red virtual",
          required: true,
        },
      },
      {
        name: "resource_group_name",
        follows: "virtual_network_name",
        attribute: "resource_group_name",
      },
      { name: "address_prefixes", range: "list" },
    ],
  },
  {
    type: "azurerm_network_security_group",
    category: "security",
    label: "Grupo de seguridad de red",
    description: "Reglas de tráfico para una subred o una interfaz.",
    defaultName: "web",
    attributes: [azureName, ...inGroup],
  },
  {
    type: "azurerm_network_interface",
    category: "network",
    label: "Interfaz de red",
    description: "Conecta una máquina virtual a una subred.",
    defaultName: "web",
    attributes: [azureName, ...inGroup],
    blocks: [
      {
        type: "ip_configuration",
        attributes: [
          { name: "name", value: "internal" },
          reference("subnet_id", "azurerm_subnet", "Subred"),
          { name: "private_ip_address_allocation", value: "Dynamic" },
        ],
      },
    ],
  },
  {
    type: "azurerm_linux_virtual_machine",
    category: "compute",
    label: "Máquina virtual Linux",
    description: "Servidor con Ubuntu 24.04; necesita una interfaz de red.",
    defaultName: "web",
    attributes: [
      azureName,
      ...inGroup,
      { name: "size", value: "Standard_B2ats_v2" },
      { name: "admin_username", value: "azureuser" },
      {
        name: "network_interface_ids",
        reference: {
          type: "azurerm_network_interface",
          attribute: "id",
          list: true,
          label: "Interfaz de red",
          required: true,
        },
      },
    ],
    blocks: [
      {
        type: "admin_ssh_key",
        attributes: [
          { name: "username", value: "azureuser" },
          reference("public_key", "variable", "Clave pública SSH"),
        ],
      },
      {
        type: "os_disk",
        attributes: [
          { name: "caching", value: "ReadWrite" },
          { name: "storage_account_type", value: "Standard_LRS" },
        ],
      },
      {
        type: "source_image_reference",
        attributes: [
          { name: "publisher", value: "Canonical" },
          { name: "offer", value: "ubuntu-24_04-lts" },
          { name: "sku", value: "server" },
          { name: "version", value: "latest" },
        ],
      },
    ],
  },
  {
    type: "azurerm_storage_account",
    category: "storage",
    label: "Cuenta de almacenamiento",
    description: "Guarda archivos, sin acceso público.",
    defaultName: "files",
    attributes: [
      { name: "name", fromName: storageName },
      ...inGroup,
      { name: "account_tier", value: "Standard" },
      { name: "account_replication_type", value: "LRS" },
      { name: "allow_nested_items_to_be_public", value: false },
    ],
    notice: uniqueName,
  },
  {
    type: "azurerm_postgresql_flexible_server",
    category: "database",
    label: "PostgreSQL",
    description: "Base de datos PostgreSQL administrada por Azure.",
    defaultName: "db",
    attributes: [
      { name: "name", fromName: (name) => azureServerName("psql", name) },
      ...inGroup,
      { name: "version", value: "16" },
      { name: "sku_name", value: "B_Standard_B1ms" },
      { name: "storage_mb", value: 32768 },
      { name: "administrator_login", value: "app" },
      reference(
        "administrator_password",
        "variable",
        "Contraseña del administrador",
        "password",
      ),
    ],
    notice: `${uniqueName} Declara la variable de la contraseña con sensitive = true y no escribas su valor en el código.`,
  },
  {
    type: "azurerm_key_vault",
    category: "security",
    label: "Key Vault",
    description: "Guarda contraseñas, claves y certificados.",
    defaultName: "main",
    attributes: [
      { name: "name", fromName: (name) => azureServerName("kv", name, 24) },
      ...inGroup,
      reference("tenant_id", "variable", "Directorio (tenant)", "tenant"),
      { name: "sku_name", value: "standard" },
      { name: "rbac_authorization_enabled", value: true },
    ],
    notice: uniqueName,
  },
];

const googleResourceName: TemplateAttribute = {
  name: "name",
  fromName: (name) => googleName(name),
};
const GOOGLE_REGION = "us-central1";
const googleUniqueName =
  "El nombre no puede repetirse en todo Google Cloud: cámbialo si ya está en uso.";
const destroyable =
  "deletion_protection = false permite borrarlo con destroy: quítalo cuando guarde algo importante.";

/** The same for Google Cloud: checked against the schema of its provider. */
const googleTemplates: ResourceTemplate[] = [
  {
    type: "google_compute_network",
    category: "network",
    label: "Red VPC",
    description: "Red privada; sus subredes se crean aparte.",
    defaultName: "main",
    attributes: [
      googleResourceName,
      { name: "auto_create_subnetworks", value: false },
    ],
  },
  {
    type: "google_compute_subnetwork",
    category: "network",
    label: "Subred",
    description: "Rango de direcciones de la red en una región.",
    defaultName: "app",
    attributes: [
      googleResourceName,
      { name: "region", value: GOOGLE_REGION },
      reference("network", "google_compute_network", "Red VPC"),
      { name: "ip_cidr_range", range: "text" },
    ],
  },
  {
    type: "google_compute_firewall",
    category: "security",
    label: "Regla de firewall",
    description: "Deja entrar HTTPS desde internet a la red.",
    defaultName: "https",
    attributes: [
      googleResourceName,
      reference("network", "google_compute_network", "Red VPC"),
      { name: "source_ranges", expression: '["0.0.0.0/0"]' },
    ],
    blocks: [
      {
        type: "allow",
        attributes: [
          { name: "protocol", value: "tcp" },
          { name: "ports", expression: '["443"]' },
        ],
      },
    ],
  },
  {
    type: "google_compute_instance",
    category: "compute",
    label: "Máquina virtual",
    description: "Servidor con Debian en Compute Engine.",
    defaultName: "web",
    attributes: [
      googleResourceName,
      { name: "machine_type", value: "e2-micro" },
      { name: "zone", value: `${GOOGLE_REGION}-a` },
    ],
    blocks: [
      {
        type: "boot_disk",
        attributes: [],
        blocks: [
          {
            type: "initialize_params",
            attributes: [{ name: "image", value: "debian-cloud/debian-13" }],
          },
        ],
      },
      {
        type: "network_interface",
        attributes: [
          reference("subnetwork", "google_compute_subnetwork", "Subred"),
        ],
      },
    ],
  },
  {
    type: "google_storage_bucket",
    category: "storage",
    label: "Bucket",
    description: "Guarda archivos, sin acceso público.",
    defaultName: "files",
    attributes: [
      googleResourceName,
      { name: "location", value: "US" },
      { name: "uniform_bucket_level_access", value: true },
      { name: "public_access_prevention", value: "enforced" },
    ],
    notice: googleUniqueName,
  },
  {
    type: "google_sql_database_instance",
    category: "database",
    label: "Cloud SQL",
    description: "Base de datos PostgreSQL administrada por Google.",
    defaultName: "db",
    attributes: [
      googleResourceName,
      { name: "region", value: GOOGLE_REGION },
      { name: "database_version", value: "POSTGRES_17" },
      { name: "deletion_protection", value: false },
    ],
    blocks: [
      {
        type: "settings",
        attributes: [
          { name: "edition", value: "ENTERPRISE" },
          { name: "tier", value: "db-f1-micro" },
        ],
      },
    ],
    notice: destroyable,
  },
  {
    type: "google_cloud_run_v2_service",
    category: "compute",
    label: "Cloud Run",
    description: "Ejecuta un contenedor sin administrar servidores.",
    defaultName: "api",
    attributes: [
      googleResourceName,
      { name: "location", value: GOOGLE_REGION },
      { name: "deletion_protection", value: false },
    ],
    blocks: [
      {
        type: "template",
        attributes: [],
        blocks: [
          {
            type: "containers",
            attributes: [
              {
                name: "image",
                value: "us-docker.pkg.dev/cloudrun/container/hello",
              },
            ],
          },
        ],
      },
    ],
    notice: `La imagen es la de ejemplo de Google: cámbiala por la tuya. ${destroyable}`,
  },
  {
    type: "google_service_account",
    category: "security",
    label: "Cuenta de servicio",
    description: "Identidad para una aplicación, con sus propios permisos.",
    defaultName: "app",
    attributes: [
      { name: "account_id", fromName: (name) => googleAccountId(name) },
      { name: "display_name", fromName: (name) => name },
    ],
  },
  {
    type: "google_secret_manager_secret",
    category: "security",
    label: "Secreto",
    description: "Guarda una contraseña o clave, con sus versiones.",
    defaultName: "db_password",
    attributes: [{ name: "secret_id", fromName: (name) => googleName(name) }],
    blocks: [
      {
        type: "replication",
        attributes: [],
        blocks: [{ type: "auto", attributes: [] }],
      },
    ],
    notice:
      "Crea el secreto vacío: su valor se guarda aparte, en google_secret_manager_secret_version.",
  },
];

export const templatesOf: Record<Provider, ResourceTemplate[]> = {
  AWS: awsTemplates,
  Azure: azureTemplates,
  "Google Cloud": googleTemplates,
  OCI: ociTemplates,
};
export const templates = Object.values(templatesOf).flat();

const prefixes: [string, Provider][] = [
  ["aws", "AWS"],
  ["azurerm", "Azure"],
  ["google", "Google Cloud"],
  ["oci", "OCI"],
];

/**
 * The provider of the selected declaration or, if it has none, the one the
 * project already works with; AWS when it does not say.
 */
export function providerOf(resources: Resource[], selected = ""): Provider {
  const used = (among: Resource[]) =>
    prefixes.find(([prefix]) =>
      among.some(
        (r) =>
          r.type.startsWith(`${prefix}_`) ||
          (r.block === "provider" && r.name.startsWith(prefix)),
      ),
    )?.[1];
  return (
    used(resources.filter((r) => r.id === selected)) ?? used(resources) ?? "AWS"
  );
}

/** A storage account name: 3 to 24 lowercase letters and digits. */
export function storageName(name: string) {
  return `st${name.toLowerCase().replace(/[^a-z0-9]/g, "")}`
    .padEnd(3, "0")
    .slice(0, 24);
}
/** Lowercase letters, digits and single "-", with a letter first. */
export function azureServerName(kind: string, name: string, max = 63) {
  return `${kind}-${name.toLowerCase()}`
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, max)
    .replace(/-$/, "");
}

/** Lowercase letters, digits and single "-", starting with a letter. */
export function googleName(name: string) {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^[^a-z]+/, "")
      .slice(0, 63)
      .replace(/-$/, "") || "main"
  );
}
/** The identifier of a service account: from 6 to 30 characters. */
export function googleAccountId(name: string) {
  const id = googleName(name);
  return (id.length < 6 ? `cuenta-${id}` : id).slice(0, 30).replace(/-$/, "");
}

/** An Autonomous Database name: up to 30 letters and digits, a letter first. */
export function databaseName(name: string) {
  return (
    name
      .replace(/[^A-Za-z0-9]/g, "")
      .replace(/^[0-9]+/, "")
      .slice(0, 30) || "db"
  );
}

/** Longest bucket_prefix base: AWS allows 37 characters with the "-". */
const BUCKET_BASE = 36;
/** Lowercase, "-" for "_", starting with a letter or digit. */
function bucketBase(name: string) {
  return (
    name
      .toLowerCase()
      .replaceAll("_", "-")
      .replace(/^[^a-z0-9]+/, "") || "bucket"
  );
}
/** Bucket name prefixes S3 reserves for its own use. */
const RESERVED_PREFIXES = ["xn--", "sthree-", "amzn-s3-demo-"];
const reservedPrefix = (prefix: string) =>
  RESERVED_PREFIXES.some((reserved) => prefix.startsWith(reserved));
function cutPrefix(base: string) {
  return `${base.slice(0, BUCKET_BASE).replace(/-+$/, "")}-`;
}
/** A valid S3 bucket_prefix derived from the resource name. */
export function bucketPrefix(name: string) {
  const prefix = cutPrefix(bucketBase(name));
  return reservedPrefix(prefix)
    ? cutPrefix(`bucket-${bucketBase(name)}`)
    : prefix;
}
function bucketNotice(name: string) {
  const base = bucketBase(name);
  const reserved = reservedPrefix(cutPrefix(base));
  const notes = [];
  if (reserved)
    notes.push(
      "bucket_prefix empieza por bucket- porque S3 reserva los nombres que empiezan por xn--, sthree- o amzn-s3-demo-.",
    );
  if ((reserved ? `bucket-${base}` : base).length > BUCKET_BASE)
    notes.push(
      `bucket_prefix se recorta a ${BUCKET_BASE + 1} caracteres: AWS no admite más.`,
    );
  return notes.join(" ");
}

/** Same rule the server applies to resource names. */
export function validName(name: string) {
  return /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/.test(name);
}

/** Same rule the server applies to the name of a new file. */
export function validFileName(name: string) {
  // Windows device names, with any extension (nul.tf is the NUL device).
  const reserved = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)/i;
  return (
    /^[A-Za-z0-9_][A-Za-z0-9._-]*\.tf$/.test(name) &&
    name.length <= 128 &&
    !reserved.test(name)
  );
}

/** Declarations a reference argument can point to. */
export function candidates(resources: Resource[], type: string) {
  return resources.filter((r) =>
    type === "variable"
      ? r.block === "variable"
      : r.block === "resource" && r.type === type,
  );
}

/**
 * What the selected declaration offers to a reference: itself or, if it is of
 * another type, what contains it (the VPC of a subnet).
 */
export function nearest(
  options: Resource[],
  resources: Resource[],
  selected: string,
) {
  const seen = new Set<string>();
  for (
    let id: string | undefined = selected;
    id && !seen.has(id);
    id = resources.find((r) => r.id === id)?.parentId
  ) {
    const found = options.find((r) => r.id === id);
    if (found) return found;
    seen.add(id);
  }
}

/** The ranges written in the arguments of a declaration. */
function rangesIn(resource: Resource): Range[] {
  return resource.properties.flatMap(({ name, value, expression }) =>
    /cidr|^address_(space|prefixes)$/.test(name)
      ? (
          String(value ?? expression).match(/\d+(\.\d+){3}\/\d+/g) ?? []
        ).flatMap((text) => rangeOf(text) ?? [])
      : [],
  );
}

/** A range for a new subnet that no other of its network has. */
export function freeRange(
  template: ResourceTemplate,
  resources: Resource[],
  references: Record<string, string>,
) {
  const chosen = Object.values(references);
  const network = resources.find(
    (r) =>
      r.block === "resource" &&
      r.category === "network" &&
      chosen.some((expression) => expression.startsWith(`${r.id}.`)),
  );
  const used = network
    ? resources.filter(
        (r) =>
          r.block === "resource" &&
          r.type === template.type &&
          r.parentId === network.id,
      )
    : [];
  return subrange(network && rangesIn(network)[0], used.flatMap(rangesIn));
}

export function referenceExpression(
  target: Resource,
  { attribute, list }: { attribute?: string; list?: boolean },
) {
  const expression = attribute ? `${target.id}.${attribute}` : target.id;
  return list ? `[${expression}]` : expression;
}

/**
 * Every reference of a template with the key of its choice: the name of the
 * argument, after its block if it is nested ("create_vnic_details.subnet_id").
 */
export function referencesOf(template: ResourceTemplate) {
  const pick = (
    { attributes, blocks = [] }: Omit<TemplateBlock, "type">,
    inside = "",
  ): (Reference & { key: string; name: string })[] => [
    ...attributes.flatMap((attr) =>
      "reference" in attr
        ? [{ key: inside + attr.name, name: attr.name, ...attr.reference }]
        : [],
    ),
    ...blocks.flatMap((block) => pick(block, `${inside}${block.type}.`)),
  ];
  return pick(template);
}

/** The template's default name, numbered if a resource already uses it. */
export function suggestName(template: ResourceTemplate, resources: Resource[]) {
  const taken = new Set(
    resources
      .filter((r) => r.block === "resource" && r.type === template.type)
      .map((r) => r.name),
  );
  if (!taken.has(template.defaultName)) return template.defaultName;
  for (let n = 2; ; n++) {
    const name = `${template.defaultName}_${n}`;
    if (!taken.has(name)) return name;
  }
}

/**
 * The request for the server. `references` maps the key of a reference to the
 * chosen expression; an unassigned reference is left out of the block. `range`
 * is the one of a subnet, private unless `access` says otherwise.
 */
export function buildResource(
  template: ResourceTemplate,
  name: string,
  references: Record<string, string>,
  { range = subrange(), access = "private" as Access } = {},
): NewResource {
  const build = (from: TemplateAttribute[], block = "") => {
    const attributes: NewAttribute[] = [];
    for (const attr of from) {
      if ("value" in attr)
        attributes.push({ name: attr.name, value: attr.value });
      else if ("fromName" in attr)
        attributes.push({ name: attr.name, value: attr.fromName(name) });
      else if ("expression" in attr)
        attributes.push({ name: attr.name, expression: attr.expression });
      else if ("range" in attr)
        attributes.push(
          attr.range === "list"
            ? { name: attr.name, expression: `["${range}"]` }
            : { name: attr.name, value: range },
        );
      else if (references[block + attr.name])
        attributes.push({
          name: attr.name,
          expression: references[block + attr.name],
        });
      else if ("follows" in attr && references[block + attr.follows])
        attributes.push({
          name: attr.name,
          expression: references[block + attr.follows].replace(
            /\w+$/,
            attr.attribute,
          ),
        });
    }
    return attributes;
  };
  const nested = (block: TemplateBlock, inside = ""): NewBlock => ({
    type: block.type,
    attributes: build(block.attributes, inside),
    ...(block.blocks && {
      blocks: block.blocks.map((one) => nested(one, `${inside}${one.type}.`)),
    }),
  });
  const block = nested(template);
  block.attributes.push(...build(template.access?.[access].attributes ?? []));
  return { ...block, name };
}
