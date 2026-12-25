import type {
  Category,
  NewAttribute,
  NewResource,
  Resource,
} from "../../lib/types";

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
  | {
      reference: {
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
      };
    }
);

/** A nested block, only for the types that cannot do without it. */
export interface TemplateBlock {
  type: string;
  attributes: TemplateAttribute[];
}

export type Provider = "AWS" | "OCI";

export interface ResourceTemplate {
  type: string;
  /** Same category as the parser, so icons match the diagram. */
  category: Category;
  label: string;
  description: string;
  defaultName: string;
  attributes: TemplateAttribute[];
  blocks?: TemplateBlock[];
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
    description: "Rango de direcciones dentro de una VPC.",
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
      { name: "cidr_block", value: "10.0.1.0/24" },
    ],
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
    description: "Rango de direcciones dentro de una VCN.",
    defaultName: "app",
    attributes: [
      compartment,
      vcn,
      displayName,
      { name: "cidr_block", value: "10.0.1.0/24" },
    ],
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

export const templatesOf: Record<Provider, ResourceTemplate[]> = {
  AWS: awsTemplates,
  OCI: ociTemplates,
};
export const templates = [...awsTemplates, ...ociTemplates];

/** The provider a project already works with; AWS when it does not say. */
export function providerOf(resources: Resource[]): Provider {
  const uses = (provider: string) =>
    resources.some(
      (r) =>
        r.type.startsWith(`${provider}_`) ||
        (r.block === "provider" && r.name.startsWith(provider)),
    );
  return uses("oci") && !uses("aws") ? "OCI" : "AWS";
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
  const pick = (attributes: TemplateAttribute[], block = "") =>
    attributes.flatMap((attr) =>
      "reference" in attr
        ? [{ key: block + attr.name, name: attr.name, ...attr.reference }]
        : [],
    );
  return [
    ...pick(template.attributes),
    ...(template.blocks ?? []).flatMap((block) =>
      pick(block.attributes, `${block.type}.`),
    ),
  ];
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
 * chosen expression; an unassigned reference is left out of the block.
 */
export function buildResource(
  template: ResourceTemplate,
  name: string,
  references: Record<string, string>,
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
      else if (references[block + attr.name])
        attributes.push({
          name: attr.name,
          expression: references[block + attr.name],
        });
    }
    return attributes;
  };
  return {
    type: template.type,
    name,
    attributes: build(template.attributes),
    ...(template.blocks && {
      blocks: template.blocks.map((block) => ({
        type: block.type,
        attributes: build(block.attributes, `${block.type}.`),
      })),
    }),
  };
}
