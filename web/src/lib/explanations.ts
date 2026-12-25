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
const oracle = (page: string) => ({
  label: "Oracle Cloud",
  href: `https://docs.oracle.com/es-ww/iaas/${page}`,
});
const ociRegistry = (page: string) => ({
  label: ENGLISH,
  href: `https://registry.terraform.io/providers/oracle/oci/latest/docs${page}`,
});
const microsoft = (page: string) => ({
  label: "Azure",
  href: `https://learn.microsoft.com/es-es/azure/${page}`,
});
const azureRegistry = (page: string) => ({
  label: ENGLISH,
  href: `https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs${page}`,
});
const google = (page: string) => ({
  label: "Google Cloud",
  href: `https://docs.cloud.google.com/${page}?hl=es`,
});
const googleRegistry = (page: string) => ({
  label: ENGLISH,
  href: `https://registry.terraform.io/providers/hashicorp/google/latest/docs${page}`,
});
const googleUnique = "No puede repetirse en todo Google Cloud.";
const googleName = "El nombre. No puede repetirse dentro de tu proyecto.";
/** What the `_iam_member` types of Google Cloud share: who can do what. */
const googleAccess = {
  role: "El rol: el conjunto de permisos que se da.",
  member:
    "A quién se le da: una persona, una cuenta de servicio o allUsers, que es cualquiera.",
};
const deletion_protection =
  "Con true, que es lo que viene, Terraform no puede borrarlo hasta que lo cambies.";
/** The same arguments mean the same in almost every Azure type. */
const inGroup = {
  resource_group_name:
    "El grupo de recursos donde se crea: la carpeta con la que Azure reúne lo que administras junto.",
  location: "La región de Azure donde se crea, como eastus.",
};
const azureUnique = "No puede repetirse en todo Azure.";
/** The same argument means the same in almost every OCI type. */
const compartment_id =
  "El compartimento donde se crea: la carpeta con la que Oracle Cloud agrupa recursos y permisos.";
const display_name =
  "El nombre que ves en la consola. Puede repetirse y cambiarse.";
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
      environment:
        "Datos que el código lee al ejecutarse, como el nombre de la tabla o del bucket que usa.",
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
  aws_apigatewayv2_api: {
    summary:
      "La entrada de una API: una dirección web que recibe peticiones y las pasa a tu código.",
    properties: {
      name: "El nombre de la API en AWS.",
      protocol_type:
        "HTTP para peticiones normales; WEBSOCKET para conexiones que siguen abiertas, como un chat.",
      target:
        "A dónde van las peticiones: una función de Lambda o una dirección web. Con esto, AWS crea también la ruta y la publica.",
    },
    docs: [
      aws("apigateway/latest/developerguide/http-api.html"),
      registry("/resources/apigatewayv2_api"),
    ],
  },
  aws_lambda_permission: {
    summary:
      "Permite que otro servicio de AWS llame a una función de Lambda. Sin este permiso, la llamada se rechaza.",
    properties: {
      action:
        "Lo que se permite. lambda:InvokeFunction es ejecutar la función.",
      function_name: "La función a la que se puede llamar.",
      principal:
        "Qué servicio puede llamarla, como apigateway.amazonaws.com o s3.amazonaws.com.",
      source_arn:
        "El recurso concreto que puede llamarla. Si falta, vale cualquiera de ese servicio.",
    },
    docs: [
      aws("lambda/latest/dg/access-control-resource-based.html"),
      registry("/resources/lambda_permission"),
    ],
  },
  aws_dynamodb_table: {
    summary:
      "Una tabla de DynamoDB: una base de datos que busca cada elemento por su clave, sin que administres servidores.",
    properties: {
      name: "El nombre de la tabla. No puede repetirse en la misma región.",
      billing_mode:
        "Cómo se paga. PAY_PER_REQUEST cobra por cada lectura y escritura; PROVISIONED, el predeterminado, por una capacidad fija.",
      hash_key:
        "El atributo que identifica cada elemento. Cambiarlo obliga a crear otra tabla.",
      attribute:
        "El nombre y el tipo de cada atributo que se usa como clave: S es texto y N, número. Los demás no se declaran.",
    },
    docs: [
      aws("amazondynamodb/latest/developerguide/Introduction.html"),
      registry("/resources/dynamodb_table"),
    ],
  },
  aws_iam_role_policy: {
    summary: "Los permisos de un rol: qué puede hacer y sobre qué recursos.",
    properties: {
      name: "El nombre de la política dentro del rol.",
      role: "El rol que recibe los permisos.",
      policy:
        "Las acciones que se permiten y los recursos a los que se aplican. Lo que no se permite queda prohibido.",
    },
    docs: [
      aws("IAM/latest/UserGuide/access_policies_managed-vs-inline.html"),
      registry("/resources/iam_role_policy"),
    ],
  },
  aws_s3_bucket_notification: {
    summary:
      "Avisa cuando pasa algo en un bucket, por ejemplo cuando llega un archivo nuevo.",
    properties: {
      bucket: "El bucket que se vigila.",
      lambda_function:
        "Qué función se ejecuta y con qué eventos. s3:ObjectCreated:* es cualquier archivo nuevo.",
      depends_on:
        "Lo que debe existir antes. S3 comprueba que puede llamar a la función al crear el aviso, así que el permiso va primero.",
    },
    docs: [
      aws("AmazonS3/latest/userguide/EventNotifications.html"),
      registry("/resources/s3_bucket_notification"),
    ],
  },
  aws_route53_record: {
    summary:
      "Un registro de DNS: dice a qué dirección lleva un nombre, como www.ejemplo.com.",
    properties: {
      zone_id: "La zona de Route 53 donde están los registros del dominio.",
      name: "El nombre que se busca, como www.ejemplo.com.",
      type: "La clase de registro. A lleva a una dirección IPv4; CNAME, a otro nombre.",
      ttl: "Cuántos segundos se puede recordar la respuesta. Con un valor bajo, los cambios llegan antes.",
      records: "Las direcciones a las que lleva el nombre.",
      alias:
        "Lleva a un recurso de AWS, como un balanceador, en lugar de a una dirección fija. No se usa a la vez que records.",
      set_identifier:
        "Distingue este registro de los otros que tienen el mismo nombre.",
      health_check_id:
        "La comprobación que decide si este destino funciona y se puede usar.",
      failover_routing_policy:
        "PRIMARY es el destino normal. SECONDARY es el de reserva: se usa cuando falla la comprobación del principal.",
    },
    docs: [
      aws("Route53/latest/DeveloperGuide/rrsets-working-with.html"),
      registry("/resources/route53_record"),
    ],
  },
  aws_route53_health_check: {
    summary:
      "Prueba cada pocos segundos si un sitio responde, para que el DNS deje de enviar visitantes a uno caído.",
    properties: {
      type: "Cómo se prueba: HTTP, HTTPS o TCP, entre otros.",
      fqdn: "El nombre del sitio que se prueba.",
      port: "El puerto al que se conecta. 443 es el habitual de HTTPS.",
      resource_path: "La página que se pide en cada prueba.",
      request_interval:
        "Los segundos entre una prueba y la siguiente: 10 o 30.",
      failure_threshold:
        "Cuántas pruebas seguidas deben fallar para darlo por caído, o ir bien para darlo por recuperado.",
    },
    docs: [
      aws("Route53/latest/DeveloperGuide/dns-failover.html"),
      registry("/resources/route53_health_check"),
    ],
  },
  aws_vpn_gateway: {
    summary:
      "El extremo de una VPN en el lado de AWS: la puerta por la que tu red privada se une a otra.",
    properties: { vpc_id: "La red a la que se une." },
    docs: [
      aws("vpn/latest/s2svpn/how_it_works.html"),
      registry("/resources/vpn_gateway"),
    ],
  },
  aws_customer_gateway: {
    summary:
      "Le dice a AWS cómo es el otro extremo de una VPN: el de tu oficina o el de otra nube.",
    properties: {
      type: "La clase de conexión. AWS solo admite ipsec.1.",
      ip_address: "La dirección pública del otro extremo.",
      bgp_asn:
        "El número que identifica a la otra red cuando las dos intercambian rutas (BGP). El de Oracle Cloud es 31898.",
    },
    docs: [
      aws("vpn/latest/s2svpn/your-cgw.html"),
      registry("/resources/customer_gateway"),
    ],
  },
  aws_vpn_connection: {
    summary:
      "Una conexión privada y cifrada entre tu red de AWS y otra red, a través de internet. Tiene dos túneles, por si uno falla.",
    properties: {
      type: "La clase de conexión. AWS solo admite ipsec.1.",
      vpn_gateway_id: "El extremo de AWS.",
      customer_gateway_id: "El otro extremo.",
      static_routes_only:
        "Con true, escribes tú las rutas hacia la otra red. Con false, el predeterminado, las dos redes se las comunican.",
    },
    docs: [
      aws("vpn/latest/s2svpn/VPC_VPN.html"),
      registry("/resources/vpn_connection"),
    ],
  },
  oci_core_vcn: {
    summary:
      "Tu red privada dentro de Oracle Cloud (VCN). En ella se crean las subredes y, dentro de estas, recursos como las máquinas.",
    properties: {
      compartment_id,
      display_name,
      cidr_blocks:
        "Las direcciones IP de la red, en uno o varios bloques. El número tras la barra indica el tamaño: el mayor es /16 (65 536 direcciones) y el menor, /30 (4).",
      dns_label:
        "El nombre de la red en el servicio de nombres, para encontrar las máquinas sin usar su dirección. No se puede cambiar después.",
    },
    docs: [
      oracle("Content/Network/Tasks/Overview_of_VCNs_and_Subnets.htm"),
      ociRegistry("/resources/core_vcn"),
    ],
  },
  oci_core_subnet: {
    summary:
      "Una parte de la red (VCN) con sus propias direcciones. Oracle recomienda que sea regional, sin fijar un dominio de disponibilidad, para que sirva en toda la región.",
    properties: {
      compartment_id,
      vcn_id: "La red a la que pertenece: la subred se crea dentro de ella.",
      display_name,
      cidr_block:
        "Las direcciones de esta subred, tomadas de las de su red. No pueden coincidir con las de otra subred.",
      prohibit_public_ip_on_vnic:
        "Con true, las máquinas de esta subred no pueden tener dirección pública. Viene en false.",
      route_table_id:
        "La tabla que decide por dónde sale el tráfico. Si falta, usa la predeterminada de la red.",
      security_list_ids:
        "Las listas de reglas de tráfico de la subred. Si faltan, usa la predeterminada de la red.",
    },
    docs: [
      oracle("Content/Network/Concepts/overview.htm"),
      ociRegistry("/resources/core_subnet"),
    ],
  },
  oci_core_internet_gateway: {
    summary:
      "La puerta entre tu red e internet. Para usarla, una subred necesita además una regla hacia ella en su tabla de rutas.",
    properties: {
      compartment_id,
      vcn_id: "La red que se conecta a internet.",
      display_name,
      enabled: "Con false, no pasa tráfico aunque haya rutas hacia ella.",
    },
    docs: [
      oracle("Content/Network/Tasks/managingIGs.htm"),
      ociRegistry("/resources/core_internet_gateway"),
    ],
  },
  oci_core_route_table: {
    summary:
      "Decide por dónde sale el tráfico de la red, por ejemplo hacia internet.",
    properties: {
      compartment_id,
      vcn_id: "La red a la que pertenece.",
      display_name,
      route_rules:
        "Una regla: a qué direcciones se aplica y qué recurso recibe ese tráfico, como un internet gateway. 0.0.0.0/0 es cualquier dirección IPv4.",
    },
    docs: [
      oracle("Content/Network/Tasks/managingroutetables.htm"),
      ociRegistry("/resources/core_route_table"),
    ],
  },
  oci_core_network_security_group: {
    summary:
      "Agrupa recursos que necesitan las mismas reglas de tráfico. Empieza vacío: cada regla es otro recurso, oci_core_network_security_group_security_rule.",
    properties: {
      compartment_id,
      vcn_id: "La red donde se crea.",
      display_name,
    },
    docs: [
      oracle("Content/Network/Concepts/networksecuritygroups.htm"),
      ociRegistry("/resources/core_network_security_group"),
    ],
  },
  oci_core_network_security_group_security_rule: {
    summary:
      "Una regla de un grupo de seguridad de red: qué tráfico puede entrar o salir.",
    properties: {
      network_security_group_id: "El grupo al que pertenece la regla.",
      direction: "INGRESS es tráfico que entra; EGRESS, tráfico que sale.",
      protocol:
        "El protocolo, por su número: 6 es TCP, 17 es UDP y 1 es ICMP. all los incluye todos.",
      source:
        "Quién puede conectarse, en una regla de entrada. 0.0.0.0/0 es cualquier dirección IPv4.",
      source_type:
        "Qué clase de origen es source, como CIDR_BLOCK si son direcciones IP.",
      tcp_options: "Los puertos a los que se aplica, si el protocolo es TCP.",
    },
    docs: [
      oracle("Content/Network/Concepts/networksecuritygroups.htm"),
      ociRegistry("/resources/core_network_security_group_security_rule"),
    ],
  },
  oci_core_instance: {
    summary:
      "Una máquina de Compute: un servidor en Oracle Cloud donde ejecutar tu aplicación.",
    properties: {
      compartment_id,
      availability_domain:
        "El dominio de disponibilidad donde se crea: uno de los centros de datos de la región.",
      display_name,
      shape:
        "La forma (shape): el tipo de máquina, que determina su procesador y su memoria. Las que terminan en Flex dejan elegir cuánto de cada uno.",
      shape_config:
        "Cuántos procesadores (ocpus) y cuánta memoria (memory_in_gbs) tiene, si la forma es flexible.",
      create_vnic_details:
        "Su conexión a la red: la subred donde está, sus grupos de seguridad y si tiene dirección pública.",
      source_details:
        "De qué arranca: una imagen, con el sistema operativo, o un volumen de arranque.",
      metadata:
        "Datos para la máquina, como la clave pública SSH con la que te conectas.",
    },
    docs: [
      oracle("Content/Compute/Concepts/computeoverview.htm"),
      ociRegistry("/resources/core_instance"),
    ],
  },
  oci_objectstorage_bucket: {
    summary:
      "Un espacio para guardar archivos en Object Storage, como las imágenes de una web o copias de seguridad.",
    properties: {
      compartment_id,
      namespace:
        "El espacio de nombres de Object Storage de tu cuenta, dentro del que se crean todos sus buckets.",
      name: "El nombre. No puede repetirse dentro del mismo espacio de nombres.",
      access_type:
        "Quién puede leer los archivos sin identificarse. NoPublicAccess, el predeterminado, no deja a nadie.",
      versioning:
        "Con Enabled, conserva las versiones anteriores de cada archivo. Viene desactivado.",
    },
    docs: [
      oracle("Content/Object/Concepts/objectstorageoverview.htm"),
      ociRegistry("/resources/objectstorage_bucket"),
    ],
  },
  oci_database_autonomous_database: {
    summary:
      "Una base de datos Oracle que se administra sola: Oracle se ocupa del servidor, las copias de seguridad y las actualizaciones.",
    properties: {
      compartment_id,
      display_name,
      db_name:
        "El nombre de la base de datos: hasta 30 letras y números, empezando por una letra. No puede repetirse en tu cuenta.",
      db_workload:
        "Para qué se usa. OLTP es para aplicaciones con muchas operaciones pequeñas; DW, para analizar datos.",
      compute_model:
        "La unidad con la que se mide el procesador. ECPU es la recomendada; OCPU, la antigua.",
      compute_count: "Cuánto procesador tiene, en esa unidad.",
      data_storage_size_in_tbs: "El espacio en disco, en terabytes.",
      admin_password:
        "La contraseña del administrador: de 12 a 30 caracteres, con mayúsculas, minúsculas y números. Dala con una variable, no en el código.",
      subnet_id:
        "La subred donde recibe conexiones. Con ella, solo se llega por la red privada.",
      is_free_tier:
        "Con true, usa la base de datos gratuita (Always Free), que tiene un tamaño fijo.",
    },
    docs: [
      oracle("autonomous-database-serverless/doc/autonomous-intro-adb.html"),
      ociRegistry("/resources/database_autonomous_database"),
    ],
  },
  oci_load_balancer_load_balancer: {
    summary:
      "Un balanceador de carga: recibe las peticiones en una dirección y las reparte entre varios servidores.",
    properties: {
      compartment_id,
      display_name,
      shape:
        "Cómo se elige su capacidad. Con flexible, la decides en shape_details.",
      shape_details:
        "El ancho de banda mínimo, que siempre tienes, y el máximo al que puede llegar, en Mbps.",
      subnet_ids: "Las subredes donde se coloca.",
      is_private:
        "Con true, solo tiene una dirección privada y no recibe peticiones de internet.",
    },
    docs: [
      oracle("Content/Balance/Concepts/balanceoverview.htm"),
      ociRegistry("/resources/load_balancer_load_balancer"),
    ],
  },
  oci_core_drg: {
    summary:
      "Una puerta para el tráfico privado (DRG): une tu red de Oracle Cloud con otras, por ejemplo por una VPN.",
    properties: { compartment_id, display_name },
    docs: [
      oracle("Content/Network/Tasks/managingDRGs.htm"),
      ociRegistry("/resources/core_drg"),
    ],
  },
  oci_core_drg_attachment: {
    summary: "Conecta una red a la puerta de tráfico privado (DRG).",
    properties: {
      drg_id: "La puerta a la que se conecta.",
      display_name,
      network_details:
        "Qué se conecta: su identificador y su clase. VCN es una red de Oracle Cloud.",
    },
    docs: [
      oracle("Content/Network/Tasks/managingDRGs.htm"),
      ociRegistry("/resources/core_drg_attachment"),
    ],
  },
  oci_core_cpe: {
    summary:
      "Le dice a Oracle Cloud cuál es el otro extremo de una VPN: el de tu oficina o el de otra nube.",
    properties: {
      compartment_id,
      display_name,
      ip_address:
        "La dirección pública del otro extremo. Cambiarla obliga a crear otro.",
    },
    docs: [
      oracle("Content/Network/Tasks/configuringCPE.htm"),
      ociRegistry("/resources/core_cpe"),
    ],
  },
  oci_core_ipsec: {
    summary:
      "Una conexión privada y cifrada (VPN) entre tu red de Oracle Cloud y otra red, a través de internet.",
    properties: {
      compartment_id,
      display_name,
      cpe_id: "El otro extremo de la conexión.",
      drg_id: "La puerta de tu red por la que pasa el tráfico.",
      static_routes:
        "Las direcciones de la otra red, para saber qué tráfico enviar por la conexión.",
    },
    docs: [
      oracle("Content/Network/Tasks/overviewIPsec.htm"),
      ociRegistry("/resources/core_ipsec"),
    ],
  },
  oci_identity_compartment: {
    summary:
      "Una carpeta para organizar los recursos de Oracle Cloud y decidir quién puede usarlos.",
    properties: {
      compartment_id: "El compartimento dentro del que se crea.",
      name: "El nombre. No puede repetirse dentro del compartimento superior.",
      description: "Una nota sobre para qué sirve. Es obligatoria.",
      enable_delete:
        "Con true, Terraform borra el compartimento al destruirlo. Si no, solo deja de administrarlo.",
    },
    docs: [
      oracle("Content/Identity/compartments/managingcompartments.htm"),
      ociRegistry("/resources/identity_compartment"),
    ],
  },
  azurerm_resource_group: {
    summary:
      "Una carpeta para reunir los recursos que administras juntos. En Azure, casi todo se crea dentro de una; al borrarla, se borra lo que contiene.",
    properties: {
      name: "El nombre. No puede repetirse dentro de tu suscripción.",
      location:
        "La región donde Azure guarda los datos del grupo. Sus recursos pueden estar en otras.",
    },
    docs: [
      microsoft(
        "azure-resource-manager/management/manage-resource-groups-portal",
      ),
      azureRegistry("/resources/resource_group"),
    ],
  },
  azurerm_virtual_network: {
    summary:
      "Tu red privada dentro de Azure (VNet). En ella se crean las subredes y, dentro de estas, recursos como las máquinas.",
    properties: {
      name: "El nombre. No puede repetirse dentro de su grupo de recursos.",
      ...inGroup,
      address_space:
        "Las direcciones IP de la red, en uno o varios bloques. El número tras la barra indica el tamaño: /16 son 65 536 direcciones.",
      dns_servers:
        "Los servidores de nombres que usa. Si faltan, usa los de Azure.",
    },
    docs: [
      microsoft("virtual-network/virtual-networks-overview"),
      azureRegistry("/resources/virtual_network"),
    ],
  },
  azurerm_subnet: {
    summary:
      "Una parte de la red virtual con sus propias direcciones, para separar los recursos y decidir qué tráfico les llega.",
    properties: {
      name: "El nombre. No puede repetirse dentro de su red.",
      resource_group_name: "El grupo de recursos de su red virtual.",
      virtual_network_name:
        "La red a la que pertenece: la subred se crea dentro de ella.",
      address_prefixes:
        "Las direcciones de esta subred, tomadas de las de su red. Azure se reserva cinco; la más pequeña es /29.",
      delegation:
        "Reserva la subred para un servicio de Azure, como PostgreSQL, que la necesita para él solo.",
    },
    docs: [
      microsoft("virtual-network/virtual-network-manage-subnet"),
      azureRegistry("/resources/subnet"),
    ],
  },
  azurerm_network_security_group: {
    summary:
      "Reglas que dejan pasar o bloquean el tráfico. Se aplica a una subred o a la interfaz de red de una máquina.",
    properties: {
      name: "El nombre. No puede repetirse dentro de su grupo de recursos.",
      ...inGroup,
      security_rule:
        "Una regla: qué tráfico, de dónde, hacia dónde y si se permite. La prioridad va de 100 a 4096 y se aplica primero la menor.",
    },
    docs: [
      microsoft("virtual-network/network-security-groups-overview"),
      azureRegistry("/resources/network_security_group"),
    ],
  },
  azurerm_subnet_network_security_group_association: {
    summary:
      "Aplica las reglas de un grupo de seguridad a todo lo que hay en una subred.",
    properties: {
      subnet_id: "La subred que queda protegida.",
      network_security_group_id: "El grupo con las reglas.",
    },
    docs: [
      microsoft("virtual-network/network-security-groups-overview"),
      azureRegistry("/resources/subnet_network_security_group_association"),
    ],
  },
  azurerm_public_ip: {
    summary:
      "Una dirección IP a la que se puede llegar desde internet. Se asigna a una interfaz de red o a un balanceador.",
    properties: {
      name: "El nombre. No puede repetirse dentro de su grupo de recursos.",
      ...inGroup,
      allocation_method:
        "Con Static, la dirección no cambia. Es la única opción con el tipo Standard, el predeterminado.",
      sku: "El tipo de dirección. El predeterminado es Standard.",
    },
    docs: [
      microsoft("virtual-network/ip-services/public-ip-addresses"),
      azureRegistry("/resources/public_ip"),
    ],
  },
  azurerm_network_interface: {
    summary:
      "La conexión de una máquina virtual a la red: dice en qué subred está y qué direcciones tiene.",
    properties: {
      name: "El nombre. No puede repetirse dentro de su grupo de recursos.",
      ...inGroup,
      ip_configuration:
        "Su subred, cómo recibe la dirección privada y, si la tiene, su dirección pública.",
    },
    docs: [
      microsoft("virtual-network/virtual-network-network-interface"),
      azureRegistry("/resources/network_interface"),
    ],
  },
  azurerm_linux_virtual_machine: {
    summary:
      "Una máquina virtual con Linux: un servidor en Azure donde ejecutar tu aplicación.",
    properties: {
      name: "El nombre. No puede repetirse dentro de su grupo de recursos.",
      ...inGroup,
      size: "El tamaño, que determina su procesador y su memoria. Standard_B2ats_v2 tiene 2 vCPU y 1 GiB.",
      admin_username: "El usuario con el que entras en la máquina.",
      network_interface_ids:
        "Sus interfaces de red. La primera es la principal: decide en qué subred está.",
      admin_ssh_key:
        "La clave pública SSH con la que te conectas, sin contraseña. La privada se queda en tu equipo.",
      os_disk: "El disco del sistema: su tipo y cómo usa la memoria caché.",
      source_image_reference:
        "La imagen con el sistema operativo: quién la publica, cuál es y su versión.",
    },
    docs: [
      microsoft("virtual-machines/linux/overview"),
      azureRegistry("/resources/linux_virtual_machine"),
    ],
  },
  azurerm_storage_account: {
    summary:
      "Un espacio para guardar datos en Azure Storage, como las imágenes de una web o copias de seguridad.",
    properties: {
      name: `El nombre: de 3 a 24 letras minúsculas y números. ${azureUnique}`,
      ...inGroup,
      account_tier:
        "Standard sirve para casi todo. Premium es más rápido y más caro.",
      account_replication_type:
        "Cuántas copias guarda y dónde. LRS son tres en el mismo centro de datos; GRS añade otra región.",
      allow_nested_items_to_be_public:
        "Con false, ningún archivo puede hacerse público. Viene en true.",
    },
    docs: [
      microsoft("storage/common/storage-account-overview"),
      azureRegistry("/resources/storage_account"),
    ],
  },
  azurerm_private_dns_zone: {
    summary:
      "Nombres que solo se resuelven dentro de tus redes, para llegar a un recurso privado sin usar su dirección.",
    properties: {
      name: "El dominio de la zona, como tienda.postgres.database.azure.com.",
      resource_group_name: inGroup.resource_group_name,
    },
    docs: [
      microsoft("dns/private-dns-overview"),
      azureRegistry("/resources/private_dns_zone"),
    ],
  },
  azurerm_private_dns_zone_virtual_network_link: {
    summary:
      "Conecta una zona de nombres privada con una red, para que sus máquinas puedan usarla.",
    properties: {
      name: "El nombre del enlace.",
      private_dns_zone_id: "La zona que se comparte.",
      virtual_network_id: "La red que podrá usar sus nombres.",
    },
    docs: [
      microsoft("dns/private-dns-overview"),
      azureRegistry("/resources/private_dns_zone_virtual_network_link"),
    ],
  },
  azurerm_postgresql_flexible_server: {
    summary:
      "Un servidor de bases de datos PostgreSQL administrado: Azure se ocupa de la máquina, las copias de seguridad y las actualizaciones.",
    properties: {
      name: `El nombre, con el que te conectas. ${azureUnique}`,
      ...inGroup,
      version: "La versión de PostgreSQL.",
      sku_name:
        "El tamaño del servidor. B_Standard_B1ms es de los más pequeños, para probar.",
      storage_mb: "El espacio en disco, en megabytes: 32768 son 32 GiB.",
      delegated_subnet_id:
        "La subred reservada donde se crea, para que solo se llegue desde tu red.",
      private_dns_zone_id:
        "La zona de nombres privada con la que se le encuentra dentro de la red.",
      public_network_access_enabled:
        "Con false, no se puede llegar desde internet. Viene en true, aunque sin reglas de firewall no entra nadie.",
      administrator_login: "El usuario administrador.",
      administrator_password:
        "Su contraseña. Mejor en una variable con sensitive = true que escrita en el código.",
    },
    docs: [
      microsoft("postgresql/overview"),
      azureRegistry("/resources/postgresql_flexible_server"),
    ],
  },
  azurerm_key_vault: {
    summary:
      "Un almacén para contraseñas, claves y certificados, para no dejarlos escritos en el código ni en las máquinas.",
    properties: {
      name: `El nombre: de 3 a 24 letras, números y guiones. ${azureUnique}`,
      ...inGroup,
      tenant_id:
        "El directorio de Microsoft Entra que identifica a quienes pueden usarlo.",
      sku_name:
        "El nivel: standard protege las claves con software; premium, con equipos dedicados (HSM).",
      rbac_authorization_enabled:
        "Con true, los permisos se dan con los roles de Azure, que es lo recomendado.",
    },
    docs: [
      microsoft("key-vault/general/overview"),
      azureRegistry("/resources/key_vault"),
    ],
  },
  google_compute_network: {
    summary:
      "Tu red privada dentro de Google Cloud (VPC). Es global: sus subredes pueden estar en cualquier región.",
    properties: {
      name: googleName,
      auto_create_subnetworks:
        "Con false, creas tú las subredes. Viene en true, que crea una en cada región.",
      routing_mode:
        "Si sus rutas dinámicas valen en una región (REGIONAL) o en todas (GLOBAL).",
    },
    docs: [
      google("vpc/docs/vpc"),
      googleRegistry("/resources/compute_network"),
    ],
  },
  google_compute_subnetwork: {
    summary:
      "Una parte de la red con sus propias direcciones, en una región. Las máquinas se conectan a ella.",
    properties: {
      name: "El nombre. No puede repetirse dentro de su región.",
      region: "La región donde está, como us-central1.",
      network: "La red a la que pertenece: la subred se crea dentro de ella.",
      ip_cidr_range:
        "Las direcciones de la subred. Google se reserva cuatro; la más pequeña es /29.",
      private_ip_google_access:
        "Con true, las máquinas sin dirección pública pueden usar los servicios de Google.",
    },
    docs: [
      google("vpc/docs/subnets"),
      googleRegistry("/resources/compute_subnetwork"),
    ],
  },
  google_compute_firewall: {
    summary:
      "Una regla que deja pasar o bloquea tráfico en la red. Si ninguna lo permite, no entra nada desde internet.",
    properties: {
      name: googleName,
      network: "La red donde se aplica.",
      allow: "Lo que deja pasar: el protocolo y los puertos.",
      deny: "Lo que bloquea: el protocolo y los puertos.",
      direction: "Si vale para lo que entra (INGRESS) o lo que sale (EGRESS).",
      source_ranges:
        "Desde qué direcciones se puede entrar. 0.0.0.0/0 es todo internet.",
      target_tags:
        "A qué máquinas se aplica, por sus etiquetas de red. Si falta, a todas.",
    },
    docs: [
      google("firewall/docs/firewalls"),
      googleRegistry("/resources/compute_firewall"),
    ],
  },
  google_compute_instance: {
    summary:
      "Una máquina virtual de Compute Engine: un servidor donde ejecutar tu aplicación.",
    properties: {
      name: "El nombre. No puede repetirse dentro de su zona.",
      machine_type:
        "El tipo de máquina, que determina su procesador y su memoria. e2-micro tiene 2 vCPU compartidas y 1 GB.",
      zone: "La zona donde está: un centro de datos de una región, como us-central1-a.",
      boot_disk: "El disco del sistema y la imagen con la que arranca.",
      network_interface:
        "Su conexión a la red: la subred y, con access_config, una dirección pública.",
      tags: "Etiquetas de red, para aplicarle reglas de firewall.",
      service_account: "La identidad con la que usa otros servicios.",
      metadata_startup_script: "Lo que ejecuta al arrancar.",
    },
    docs: [
      google("compute/docs/instances"),
      googleRegistry("/resources/compute_instance"),
    ],
  },
  google_storage_bucket: {
    summary:
      "Un espacio para guardar archivos en Cloud Storage, como las imágenes de una web o copias de seguridad.",
    properties: {
      name: `El nombre del bucket. ${googleUnique}`,
      location:
        "Dónde se guardan los archivos: una región, o varias a la vez, como US.",
      uniform_bucket_level_access:
        "Con true, los permisos se dan al bucket entero y no archivo por archivo.",
      public_access_prevention:
        "Con enforced, nadie puede hacerlo público, ni por error.",
      storage_class:
        "Según lo a menudo que se lean: STANDARD para el uso diario; ARCHIVE, el más barato, para casi nunca.",
      force_destroy:
        "Con true, Terraform puede borrarlo aunque tenga archivos dentro.",
    },
    docs: [
      google("storage/docs/buckets"),
      googleRegistry("/resources/storage_bucket"),
    ],
  },
  google_storage_bucket_iam_member: {
    summary: "Un permiso sobre un bucket: quién puede hacer qué con él.",
    properties: { bucket: "El bucket al que se da acceso.", ...googleAccess },
    docs: [
      google("storage/docs/access-control/iam"),
      googleRegistry("/resources/storage_bucket_iam"),
    ],
  },
  google_sql_database_instance: {
    summary:
      "Un servidor de bases de datos administrado en Cloud SQL: Google se ocupa de la máquina y de las actualizaciones.",
    properties: {
      name: "El nombre. Si lo borras, no podrás reutilizarlo durante unos días.",
      region: "La región donde está, como us-central1.",
      database_version:
        "El motor y su versión: PostgreSQL, MySQL o SQL Server.",
      deletion_protection,
      settings:
        "Su edición, su tamaño (tier), las copias de seguridad y quién puede conectarse.",
    },
    docs: [
      google("sql/docs/postgres/introduction"),
      googleRegistry("/resources/sql_database_instance"),
    ],
  },
  google_sql_user: {
    summary: "Un usuario con el que entrar en una base de datos de Cloud SQL.",
    properties: {
      name: "El nombre del usuario.",
      instance: "El servidor de bases de datos donde se crea.",
      password:
        "Su contraseña. Mejor en una variable con sensitive = true que escrita en el código.",
    },
    docs: [
      google("sql/docs/postgres/users"),
      googleRegistry("/resources/sql_user"),
    ],
  },
  google_cloud_run_v2_service: {
    summary:
      "Ejecuta un contenedor que responde a peticiones web, sin administrar servidores. Sin visitas, puede bajar a cero.",
    properties: {
      name: "El nombre. No puede repetirse dentro de su región.",
      location: "La región donde se ejecuta, como us-central1.",
      deletion_protection,
      ingress: "Desde dónde se puede llamar: internet o solo tus redes.",
      template:
        "Lo que se ejecuta: la imagen, sus variables, sus secretos y su identidad.",
    },
    docs: [
      google("run/docs/overview/what-is-cloud-run"),
      googleRegistry("/resources/cloud_run_v2_service"),
    ],
  },
  google_cloud_run_v2_service_iam_member: {
    summary: "Un permiso sobre un servicio de Cloud Run: quién puede llamarlo.",
    properties: {
      name: "El servicio al que se da acceso.",
      location: "La región del servicio.",
      ...googleAccess,
    },
    docs: [
      google("run/docs/authenticating/public"),
      googleRegistry("/resources/cloud_run_v2_service_iam"),
    ],
  },
  google_service_account: {
    summary:
      "Una identidad para una aplicación o una máquina, en vez de para una persona. Se le dan solo los permisos que necesita.",
    properties: {
      account_id:
        "Su identificador, de 6 a 30 caracteres. Forma parte de su dirección de correo.",
      display_name: "El nombre que ves en la consola.",
      description: "Una nota sobre para qué sirve.",
    },
    docs: [
      google("iam/docs/service-account-overview"),
      googleRegistry("/resources/google_service_account"),
    ],
  },
  google_project_iam_member: {
    summary: "Un permiso sobre todo el proyecto: quién puede hacer qué en él.",
    properties: {
      project: "El proyecto de Google Cloud donde vale el permiso.",
      ...googleAccess,
    },
    docs: [
      google("iam/docs/overview"),
      googleRegistry("/resources/google_project_iam"),
    ],
  },
  google_secret_manager_secret: {
    summary:
      "Un lugar seguro para una contraseña o una clave, para no dejarla escrita en el código. Guarda todas sus versiones.",
    properties: {
      secret_id: googleName,
      replication: "En qué regiones se guarda. Con auto, lo decide Google.",
    },
    docs: [
      google("secret-manager/docs/overview"),
      googleRegistry("/resources/secret_manager_secret"),
    ],
  },
  google_secret_manager_secret_version: {
    summary:
      "El valor de un secreto. Para cambiarlo se crea otra versión: la anterior se conserva.",
    properties: {
      secret: "El secreto al que pertenece.",
      secret_data:
        "El valor. Queda también en el estado de Terraform: protégelo.",
    },
    docs: [
      google("secret-manager/docs/add-secret-version"),
      googleRegistry("/resources/secret_manager_secret_version"),
    ],
  },
  google_secret_manager_secret_iam_member: {
    summary: "Un permiso sobre un secreto: quién puede leerlo o cambiarlo.",
    properties: {
      secret_id: "El secreto al que se da acceso.",
      ...googleAccess,
    },
    docs: [
      google("secret-manager/docs/manage-access-to-secrets"),
      googleRegistry("/resources/secret_manager_secret_iam"),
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

const ociProvider: Explanation = {
  summary: provider.summary,
  properties: {
    region: "La región de Oracle Cloud donde se crean los recursos.",
    ...provider.properties,
  },
  docs: [
    ...provider.docs,
    { label: "Proveedor de OCI (en inglés)", href: ociRegistry("").href },
  ],
};

const azureProvider: Explanation = {
  summary: provider.summary,
  properties: {
    features:
      "Opciones de comportamiento del proveedor. Es obligatorio, aunque se deje vacío.",
    ...provider.properties,
    subscription_id: "La suscripción de Azure donde se crean los recursos.",
  },
  docs: [
    ...provider.docs,
    { label: "Proveedor de Azure (en inglés)", href: azureRegistry("").href },
  ],
};

const googleProvider: Explanation = {
  summary: provider.summary,
  properties: {
    project: "El proyecto de Google Cloud donde se crean los recursos.",
    region: "La región que se usa si un recurso no dice la suya.",
    zone: "La zona que se usa si un recurso no dice la suya.",
    ...provider.properties,
    credentials:
      "Las credenciales de una cuenta de servicio. Sin ellas, usa las de tu equipo.",
  },
  docs: [
    ...provider.docs,
    {
      label: "Proveedor de Google Cloud (en inglés)",
      href: googleRegistry("").href,
    },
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
    text: "Etiquetas para reconocer y organizar el recurso, como Name.",
    applies: (r) => r.block === "resource" && /^(aws|azurerm)_/.test(r.type),
  },
  labels: {
    text: "Etiquetas para reconocer y organizar el recurso.",
    applies: (r) => r.block === "resource" && r.type.startsWith("google_"),
  },
  freeform_tags: {
    text: "Etiquetas para reconocer y organizar el recurso en Oracle Cloud.",
    applies: (r) => r.block === "resource" && r.type.startsWith("oci_"),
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
  if (resource.block === "provider" && /^oci(\.|$)/.test(resource.name))
    return ociProvider;
  if (resource.block === "provider" && /^azurerm(\.|$)/.test(resource.name))
    return azureProvider;
  if (
    resource.block === "provider" &&
    /^google(-beta)?(\.|$)/.test(resource.name)
  )
    return googleProvider;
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
