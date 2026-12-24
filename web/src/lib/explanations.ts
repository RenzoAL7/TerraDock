import type { BlockKind, Resource } from "./types";

/**
 * What a kind of block is, for someone new to Terraform and the cloud. Each
 * sentence was checked against the pages in `docs`; a type nobody has checked
 * has no entry, and the inspector then shows nothing.
 */
export interface Explanation {
  /** One or two sentences: what it is and what it is for. */
  summary: string;
  /** The usual arguments, in the order they are best read. */
  properties: Record<string, string>;
  docs: { label: string; href: string }[];
}

const aws = (page: string) => ({
  label: "AWS",
  href: `https://docs.aws.amazon.com/es_es/${page}`,
});
/** HashiCorp does not translate its pages. */
const ENGLISH = "Terraform (en inglés)";
const registry = (page: string) => ({
  label: ENGLISH,
  href: `https://registry.terraform.io/providers/hashicorp/aws/latest/docs${page}`,
});
const language = (page: string) => ({
  label: ENGLISH,
  href: `https://developer.hashicorp.com/terraform/language/${page}`,
});

/** How a reference orders the work of Terraform. */
export const DEPENDENCIES_URL = language("resources/configure").href;

export const resourceExplanations: Record<string, Explanation> = {
  aws_vpc: {
    summary:
      "Tu red privada dentro de AWS. En ella se crean las subredes y, dentro de estas, recursos como las máquinas.",
    properties: {
      cidr_block:
        "Las direcciones IP de la red. El número tras la barra indica el tamaño: /16 son 65 536 direcciones y /28, el mínimo, 16.",
      enable_dns_support:
        "Permite encontrar otros equipos por su nombre, con el servicio de nombres de AWS. Viene activado.",
      enable_dns_hostnames:
        "Da un nombre público a las máquinas que tienen una dirección pública. Viene desactivado.",
    },
    docs: [
      aws("vpc/latest/userguide/what-is-amazon-vpc.html"),
      registry("/resources/vpc"),
    ],
  },
  aws_subnet: {
    summary:
      "Una parte de la red (VPC) con sus propias direcciones. Cada subred está en una sola zona de AWS; repartir los recursos entre varias los protege si una falla.",
    properties: {
      vpc_id: "La red a la que pertenece: la subred se crea dentro de ella.",
      cidr_block:
        "Las direcciones de esta subred, tomadas de las de su red. No pueden coincidir con las de otra subred.",
      availability_zone:
        "La zona donde está. Cada región de AWS tiene varias zonas separadas entre sí.",
      map_public_ip_on_launch:
        "Da una dirección pública a las máquinas que se crean aquí. Viene desactivado.",
    },
    docs: [
      aws("vpc/latest/userguide/configure-subnets.html"),
      registry("/resources/subnet"),
    ],
  },
  aws_security_group: {
    summary:
      "Decide qué tráfico puede entrar y salir de los recursos que lo usan. Solo pasa lo que permite alguna de sus reglas.",
    properties: {
      name: "El nombre del grupo en AWS. Cambiarlo obliga a crear otro grupo.",
      description:
        "Una nota sobre para qué sirve. Cambiarla también obliga a crear otro grupo.",
      vpc_id:
        "La red donde se crea. Si falta, se usa la red predeterminada de la región.",
      ingress:
        "Una regla de entrada: qué puertos se abren y para quién. 0.0.0.0/0 es cualquier dirección IPv4; si nombra otro grupo, son los recursos de ese grupo.",
      egress:
        "Una regla de salida: a dónde pueden conectarse los recursos. AWS permite toda la salida en un grupo nuevo, pero Terraform quita esa regla: si la necesitas, escríbela.",
    },
    docs: [
      aws("vpc/latest/userguide/vpc-security-groups.html"),
      registry("/resources/security_group"),
    ],
  },
  aws_instance: {
    summary:
      "Una máquina virtual (EC2): un servidor en AWS donde ejecutar tu aplicación.",
    properties: {
      ami: "La imagen con la que arranca: el sistema operativo y los programas iniciales. Cada región tiene las suyas.",
      instance_type:
        "El tamaño de la máquina: procesador, memoria y red. Cambiarlo la detiene y la vuelve a arrancar.",
      subnet_id: "La subred donde se crea la máquina.",
      vpc_security_group_ids:
        "Los grupos de seguridad que deciden qué tráfico recibe y cuál puede enviar.",
    },
    docs: [
      aws("AWSEC2/latest/UserGuide/concepts.html"),
      registry("/resources/instance"),
    ],
  },
  aws_s3_bucket: {
    summary:
      "Un espacio para guardar archivos en S3, como las imágenes de una web o copias de seguridad.",
    properties: {
      bucket:
        "El nombre exacto. No puede coincidir con el de otro bucket, ni siquiera de otra cuenta.",
      bucket_prefix:
        "El comienzo del nombre. Terraform añade el resto para que no se repita. No se usa a la vez que bucket.",
      force_destroy:
        "Permite borrar el bucket aunque tenga archivos, que no se pueden recuperar. Viene desactivado.",
    },
    docs: [
      aws("AmazonS3/latest/userguide/Welcome.html"),
      registry("/resources/s3_bucket"),
    ],
  },
  aws_iam_role: {
    summary:
      "Una identidad con permisos que un servicio o una persona usa de forma temporal. No tiene contraseña ni claves fijas.",
    properties: {
      name: "El nombre del rol en AWS. Cambiarlo obliga a crear otro rol.",
      assume_role_policy:
        "Quién puede usar el rol. Lo que el rol puede hacer se define aparte, en sus políticas de permisos.",
    },
    docs: [
      aws("IAM/latest/UserGuide/id_roles.html"),
      registry("/resources/iam_role"),
    ],
  },
  aws_lambda_function: {
    summary:
      "Código que AWS ejecuta cuando ocurre algo, como una petición o un archivo nuevo, sin que administres servidores.",
    properties: {
      function_name: "El nombre de la función en AWS.",
      role: "El rol que usa la función: sus permisos para acceder a otros servicios de AWS.",
      runtime:
        "El lenguaje y la versión con los que se ejecuta el código, como python3.12.",
      handler:
        "Por dónde empieza el código. En Python o Node.js, index.handler es la función handler del archivo index.",
      filename:
        "El paquete con el código, que Terraform toma de tu equipo para subirlo a AWS.",
    },
    docs: [
      aws("lambda/latest/dg/welcome.html"),
      registry("/resources/lambda_function"),
    ],
  },
  aws_db_instance: {
    summary:
      "Una base de datos en RDS: eliges el motor y el tamaño, y AWS se ocupa del servidor y de sus actualizaciones.",
    properties: {
      identifier: "El nombre de la base de datos en RDS.",
      engine: "El motor de la base de datos, como postgres o mysql.",
      instance_class: "El tamaño del servidor: procesador y memoria.",
      allocated_storage: "El espacio en disco, en GiB.",
      db_subnet_group_name:
        "El grupo de subredes donde se crea. También determina en qué red está.",
      vpc_security_group_ids:
        "Los grupos de seguridad que deciden quién puede conectarse.",
      multi_az:
        "Mantiene otra copia en una zona distinta, lista para sustituir a la principal si falla.",
      username: "El usuario administrador de la base de datos.",
      manage_master_user_password:
        "RDS crea la contraseña del administrador y la guarda en Secrets Manager, así que no la escribes en el código.",
      storage_encrypted: "Cifra los datos guardados. Viene desactivado.",
      deletion_protection:
        "Impide borrar la base de datos mientras esté activado. Viene desactivado.",
      skip_final_snapshot:
        "Con true, al borrar la base de datos no se guarda una última copia.",
    },
    docs: [
      aws("AmazonRDS/latest/UserGuide/Welcome.html"),
      registry("/resources/db_instance"),
    ],
  },
  aws_internet_gateway: {
    summary:
      "La puerta entre tu red e internet. Para usarla, una subred necesita además una ruta hacia ella.",
    properties: { vpc_id: "La red que se conecta a internet." },
    docs: [
      aws("vpc/latest/userguide/VPC_Internet_Gateway.html"),
      registry("/resources/internet_gateway"),
    ],
  },
  aws_db_subnet_group: {
    summary:
      "Las subredes donde RDS puede colocar una base de datos. Deben estar en dos zonas o más.",
    properties: {
      name: "El nombre del grupo. Cambiarlo obliga a crear otro.",
      subnet_ids: "Las subredes disponibles. RDS elige una de ellas.",
    },
    docs: [
      aws(
        "AmazonRDS/latest/UserGuide/USER_VPC.WorkingWithRDSInstanceinaVPC.html",
      ),
      registry("/resources/db_subnet_group"),
    ],
  },
  aws_lb: {
    summary:
      "Un balanceador de carga: recibe las peticiones y las reparte entre varios servidores, solo entre los que funcionan bien.",
    properties: {
      name: "El nombre en AWS, de 32 caracteres como máximo.",
      internal:
        "Con false puede recibir peticiones de internet; con true, solo de quien tiene acceso a la red.",
      load_balancer_type:
        "La clase de balanceador. application, la predeterminada, reparte peticiones web (HTTP y HTTPS).",
      security_groups:
        "Los grupos de seguridad que deciden qué tráfico recibe y cuál puede enviar.",
      subnets:
        "Las subredes donde se coloca. Si es de tipo application, en dos zonas o más.",
    },
    docs: [
      aws(
        "elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html",
      ),
      registry("/resources/lb"),
    ],
  },
};

const provider: Explanation = {
  summary:
    "Configura el complemento con el que Terraform se comunica con un servicio, como AWS.",
  properties: {
    alias:
      "Un nombre para tener varias configuraciones del mismo proveedor, por ejemplo una por región.",
  },
  docs: [language("block/provider")],
};

/** The blocks of the Terraform language that are not resources. */
export const blockExplanations: Record<
  Exclude<BlockKind, "resource">,
  Explanation
> = {
  variable: {
    summary:
      "Un dato que se da desde fuera, para no dejarlo fijo en el código. Otros bloques lo usan escribiendo var. y su nombre.",
    properties: {
      type: "Qué clase de valor acepta: string es texto; number, un número. Sin él acepta cualquiera.",
      description: "Explica para qué sirve y qué valor espera.",
      default:
        "El valor que se usa si no se da otro. Si no lo hay, Terraform lo pregunta antes de preparar el plan.",
      sensitive: "Con true, Terraform oculta el valor en la terminal.",
    },
    docs: [language("block/variable")],
  },
  local: {
    summary:
      "Un valor con nombre, para usarlo varias veces sin repetirlo. Otros bloques lo usan escribiendo local. y su nombre.",
    // The parser names the expression of each local `value`.
    properties: {
      value:
        "Lo que vale. Puede combinar variables, datos de recursos y otros valores locales.",
    },
    docs: [language("block/locals")],
  },
  output: {
    summary:
      "Un dato que Terraform muestra al terminar, como la dirección de un servidor. En un módulo, es lo que entrega a quien lo usa.",
    properties: {
      value: "El dato que se muestra.",
      description: "Explica qué es ese dato.",
      sensitive:
        "Con true, Terraform oculta el valor en la terminal, pero lo sigue guardando en su archivo de estado.",
    },
    docs: [language("block/output")],
  },
  provider,
  data: {
    summary:
      "Una consulta: pide al proveedor datos que tu código necesita, como la imagen más reciente de un sistema. No crea ni modifica nada.",
    // Its arguments depend on what is queried.
    properties: {},
    docs: [language("data-sources")],
  },
  module: {
    summary:
      "Un grupo de recursos definido en otro lugar, que se usa como una sola pieza.",
    properties: {
      source:
        "De dónde sale: una carpeta de tu equipo o una dirección, como la del registro público de Terraform.",
      version:
        "Qué versiones se aceptan. Solo se usa con módulos de un registro.",
    },
    docs: [language("block/module")],
  },
};

/** `region` and `profile` only mean this for the AWS provider. */
const awsProvider: Explanation = {
  summary: provider.summary,
  properties: {
    region: "La región de AWS donde se crean los recursos.",
    ...provider.properties,
    profile:
      "El perfil de credenciales guardado en tu equipo con el que se entra en AWS.",
  },
  docs: [
    ...provider.docs,
    { label: "Proveedor de AWS (en inglés)", href: registry("").href },
  ],
};

/**
 * Arguments the language itself adds to these blocks, explained only where
 * they appear. Elsewhere the same name can mean something else: a module can
 * have an input called `provider` or `tags`.
 */
const shared: Record<
  string,
  { text: string; applies: (resource: Resource) => boolean }
> = {
  depends_on: {
    text: "Obliga a esperar a otro bloque aunque no se use ningún dato suyo.",
    applies: (r) => ["resource", "data", "module", "output"].includes(r.block),
  },
  count: {
    text: "Cuántas copias de este bloque se crean.",
    applies: (r) => ["resource", "data", "module"].includes(r.block),
  },
  for_each: {
    text: "Crea una copia por cada elemento de una colección.",
    applies: (r) => ["resource", "data", "module"].includes(r.block),
  },
  provider: {
    text: "Qué configuración del proveedor usa, si hay varias.",
    applies: (r) => ["resource", "data"].includes(r.block),
  },
  tags: {
    text: "Etiquetas para reconocer y organizar el recurso en AWS, como Name.",
    applies: (r) => r.block === "resource" && r.type.startsWith("aws_"),
  },
};

/** The explanation of a block, or undefined if its type has none. */
export function explanationOf(resource: Resource): Explanation | undefined {
  if (resource.block === "resource")
    return Object.hasOwn(resourceExplanations, resource.type)
      ? resourceExplanations[resource.type]
      : undefined;
  if (resource.block === "provider" && /^aws(\.|$)/.test(resource.name))
    return awsProvider;
  return blockExplanations[resource.block];
}

/** Whether `expression` names the block `id` (not a longer name with it). */
function mentions(expression: string, id: string) {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\w.-])${escaped}(?![\\w-])`).test(expression);
}

export interface PropertyNote {
  name: string;
  /** Missing when it is only listed for what it connects to. */
  text?: string;
  /** Blocks this property names: why the diagram connects them. */
  references: string[];
}

/**
 * The properties worth explaining in this block: first the ones it declares,
 * in its own order, then the usual ones it leaves out. A property nobody has
 * explained is listed only if it connects the block with another.
 */
export function propertyNotes(resource: Resource, explanation: Explanation) {
  const declared = new Map<string, PropertyNote>();
  for (const { name, expression } of resource.properties) {
    const note = declared.get(name) ?? {
      name,
      text: propertyText(resource, explanation, name),
      references: [],
    };
    // Nested blocks repeat their name: one entry gathers all of them.
    declared.set(name, note);
    const isProvider = name === "provider" || name === "providers";
    for (const id of resource.dependsOn) {
      if (note.references.includes(id)) continue;
      // `provider = aws.west` names the block provider.aws.west.
      const written =
        isProvider && id.startsWith("provider.")
          ? id.slice("provider.".length)
          : id;
      if (mentions(expression, written)) note.references.push(id);
    }
  }
  return {
    declared: [...declared.values()].filter(
      (note) => note.text || note.references.length > 0,
    ),
    others: Object.entries(explanation.properties)
      .filter(([name]) => !declared.has(name))
      .map(([name, text]): PropertyNote => ({ name, text, references: [] })),
  };
}

function propertyText(
  resource: Resource,
  explanation: Explanation,
  name: string,
): string | undefined {
  if (Object.hasOwn(explanation.properties, name))
    return explanation.properties[name];
  if (Object.hasOwn(shared, name) && shared[name].applies(resource))
    return shared[name].text;
  return undefined;
}
