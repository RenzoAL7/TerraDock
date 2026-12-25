/**
 * The values an argument accepts, for the editor to suggest: only closed lists,
 * taken from the documentation of the AWS and OCI providers. The key is the
 * argument alone, or after its block when the name means other things
 * elsewhere.
 */
const VOLUMES = ["gp3", "gp2", "io2", "io1", "st1", "sc1", "standard"];
const IP_PROTOCOLS = ["tcp", "udp", "icmp", "icmpv6", "-1"];
const LB_PROTOCOLS = ["HTTP", "HTTPS", "TCP", "TLS", "UDP", "TCP_UDP"];
const OCI_PROTOCOLS = ["6", "17", "1", "all"];
const OCI_RULE_ENDS = [
  "CIDR_BLOCK",
  "NETWORK_SECURITY_GROUP",
  "SERVICE_CIDR_BLOCK",
];

export const values: Record<string, string[]> = {
  "aws_db_instance.engine": [
    "postgres",
    "mysql",
    "mariadb",
    "sqlserver-ex",
    "oracle-se2",
  ],
  "aws_db_instance.storage_type": ["gp3", "gp2", "io2", "io1", "standard"],
  "aws_dynamodb_table.attribute.type": ["S", "N", "B"],
  "aws_dynamodb_table.billing_mode": ["PAY_PER_REQUEST", "PROVISIONED"],
  "aws_ebs_volume.type": VOLUMES,
  "aws_ecs_service.launch_type": ["FARGATE", "EC2", "EXTERNAL"],
  "aws_ecs_task_definition.network_mode": ["awsvpc", "bridge", "host", "none"],
  "aws_ecs_task_definition.requires_compatibilities": ["FARGATE", "EC2"],
  "aws_eip.domain": ["vpc"],
  "aws_eks_node_group.capacity_type": ["ON_DEMAND", "SPOT"],
  "aws_elasticache_cluster.engine": ["redis", "memcached"],
  "aws_instance.instance_initiated_shutdown_behavior": ["stop", "terminate"],
  "aws_instance.tenancy": ["default", "dedicated", "host"],
  "aws_lambda_function.architectures": ["x86_64", "arm64"],
  "aws_lambda_function.package_type": ["Zip", "Image"],
  "aws_lb.ip_address_type": ["ipv4", "dualstack"],
  "aws_lb.load_balancer_type": ["application", "network", "gateway"],
  "aws_lb_listener.default_action.type": [
    "forward",
    "redirect",
    "fixed-response",
  ],
  "aws_lb_listener.protocol": LB_PROTOCOLS,
  "aws_lb_target_group.protocol": LB_PROTOCOLS,
  "aws_lb_target_group.target_type": ["instance", "ip", "lambda", "alb"],
  "aws_route53_record.type": ["A", "AAAA", "CNAME", "MX", "NS", "TXT"],
  "aws_s3_bucket_versioning.versioning_configuration.status": [
    "Enabled",
    "Suspended",
  ],
  "aws_security_group.egress.protocol": IP_PROTOCOLS,
  "aws_security_group.ingress.protocol": IP_PROTOCOLS,
  "aws_security_group_rule.protocol": IP_PROTOCOLS,
  "aws_security_group_rule.type": ["ingress", "egress"],
  "aws_vpc_endpoint.vpc_endpoint_type": [
    "Gateway",
    "Interface",
    "GatewayLoadBalancer",
  ],
  "aws_vpc_security_group_egress_rule.ip_protocol": IP_PROTOCOLS,
  "aws_vpc_security_group_ingress_rule.ip_protocol": IP_PROTOCOLS,
  http_tokens: ["required", "optional"],
  volume_type: VOLUMES,

  "oci_core_instance.source_details.source_type": ["image", "bootVolume"],
  "oci_core_network_security_group_security_rule.destination_type":
    OCI_RULE_ENDS,
  "oci_core_network_security_group_security_rule.direction": [
    "INGRESS",
    "EGRESS",
  ],
  "oci_core_network_security_group_security_rule.protocol": OCI_PROTOCOLS,
  "oci_core_network_security_group_security_rule.source_type": OCI_RULE_ENDS,
  "oci_core_route_table.route_rules.destination_type": [
    "CIDR_BLOCK",
    "SERVICE_CIDR_BLOCK",
  ],
  "oci_core_security_list.egress_security_rules.protocol": OCI_PROTOCOLS,
  "oci_core_security_list.ingress_security_rules.protocol": OCI_PROTOCOLS,
  "oci_database_autonomous_database.compute_model": ["ECPU", "OCPU"],
  "oci_database_autonomous_database.db_workload": ["OLTP", "DW", "AJD", "APEX"],
  "oci_load_balancer_load_balancer.shape": ["flexible"],
  "oci_objectstorage_bucket.access_type": [
    "NoPublicAccess",
    "ObjectRead",
    "ObjectReadWithoutList",
  ],
  "oci_objectstorage_bucket.storage_tier": ["Standard", "Archive"],
  "oci_objectstorage_bucket.versioning": ["Enabled", "Disabled"],
};

/** What a value stands for, when it does not say it by itself. */
export const meanings: Record<string, string> = {
  "-1": "Todos los protocolos",
  "oci:1": "ICMP",
  "oci:6": "TCP",
  "oci:17": "UDP",
  "oci:all": "Todos los protocolos",
  INGRESS: "Tráfico que entra",
  EGRESS: "Tráfico que sale",
  ingress: "Tráfico que entra",
  egress: "Tráfico que sale",
  PAY_PER_REQUEST: "Pagas por uso",
  PROVISIONED: "Capacidad fija",
  NoPublicAccess: "Nadie sin identificarse",
  ObjectRead: "Cualquiera puede leer y listar",
  ObjectReadWithoutList: "Cualquiera puede leer, sin listar",
  OLTP: "Aplicaciones",
  DW: "Análisis de datos",
  AJD: "Documentos JSON",
  APEX: "Aplicaciones de APEX",
  application: "Web: HTTP y HTTPS",
  network: "TCP, UDP y TLS",
};

/** What an argument usually points to: a type, and which of its data. */
export const targets: Record<string, [type: string, output: string][]> = {
  "aws:allocation_id": [["aws_eip", "id"]],
  "aws:ami": [["data.aws_ami", "id"]],
  "aws:bucket": [["aws_s3_bucket", "id"]],
  "aws:cluster": [["aws_ecs_cluster", "id"]],
  "aws:db_subnet_group_name": [["aws_db_subnet_group", "name"]],
  "aws:function_name": [["aws_lambda_function", "function_name"]],
  "aws:gateway_id": [["aws_internet_gateway", "id"]],
  "aws:iam_instance_profile": [["aws_iam_instance_profile", "name"]],
  "aws:instance_id": [["aws_instance", "id"]],
  "aws:key_name": [["aws_key_pair", "key_name"]],
  "aws:kms_key_id": [["aws_kms_key", "arn"]],
  "aws:load_balancer_arn": [["aws_lb", "arn"]],
  "aws:nat_gateway_id": [["aws_nat_gateway", "id"]],
  "aws:route_table_id": [["aws_route_table", "id"]],
  "aws:security_group_id": [["aws_security_group", "id"]],
  "aws:security_groups": [["aws_security_group", "id"]],
  "aws:source_security_group_id": [["aws_security_group", "id"]],
  "aws:subnet_id": [["aws_subnet", "id"]],
  "aws:subnet_ids": [["aws_subnet", "id"]],
  "aws:subnets": [["aws_subnet", "id"]],
  "aws:target_group_arn": [["aws_lb_target_group", "arn"]],
  "aws:task_definition": [["aws_ecs_task_definition", "arn"]],
  "aws:topic_arn": [["aws_sns_topic", "arn"]],
  "aws:vpc_id": [["aws_vpc", "id"]],
  "aws:vpc_security_group_ids": [["aws_security_group", "id"]],
  "aws_iam_role_policy.role": [["aws_iam_role", "id"]],
  "aws_iam_role_policy_attachment.role": [["aws_iam_role", "name"]],
  "aws_lambda_function.role": [["aws_iam_role", "arn"]],

  "oci:application_id": [["oci_functions_application", "id"]],
  "oci:availability_domain": [
    ["data.oci_identity_availability_domains", "availability_domains[0].name"],
  ],
  "oci:cluster_id": [["oci_containerengine_cluster", "id"]],
  "oci:compartment_id": [["oci_identity_compartment", "id"]],
  "oci:instance_id": [["oci_core_instance", "id"]],
  "oci:load_balancer_id": [["oci_load_balancer_load_balancer", "id"]],
  "oci:namespace": [["data.oci_objectstorage_namespace", "namespace"]],
  "oci:network_entity_id": [
    ["oci_core_internet_gateway", "id"],
    ["oci_core_nat_gateway", "id"],
    ["oci_core_service_gateway", "id"],
  ],
  "oci:network_security_group_id": [["oci_core_network_security_group", "id"]],
  "oci:network_security_group_ids": [["oci_core_network_security_group", "id"]],
  "oci:nsg_ids": [["oci_core_network_security_group", "id"]],
  "oci:route_table_id": [["oci_core_route_table", "id"]],
  "oci:security_list_ids": [["oci_core_security_list", "id"]],
  "oci:subnet_id": [["oci_core_subnet", "id"]],
  "oci:subnet_ids": [["oci_core_subnet", "id"]],
  "oci:vault_id": [["oci_kms_vault", "id"]],
  "oci:vcn_id": [["oci_core_vcn", "id"]],
  "oci:volume_id": [["oci_core_volume", "id"]],
};
/** Arguments that take a list, so a lone reference goes in brackets. */
export const LISTS =
  /^(subnets|security_groups|vpc_security_group_ids|\w+_ids|architectures|requires_compatibilities|instance_types)$/;

/** The functions of Terraform a beginner meets first. */
export const functions: Record<string, string> = {
  cidrsubnet: "Calcula una subred dentro de una red",
  coalesce: "El primer valor que no está vacío",
  concat: "Une varias listas",
  contains: "Si una lista tiene un valor",
  file: "El texto de un archivo",
  filebase64sha256: "La huella de un archivo",
  format: "Compone un texto con valores",
  join: "Une una lista en un texto",
  jsonencode: "Escribe un valor en JSON",
  length: "Cuántos elementos tiene",
  lookup: "Busca una clave en un mapa",
  lower: "Pasa un texto a minúsculas",
  merge: "Une varios mapas",
  replace: "Cambia una parte de un texto",
  split: "Parte un texto en una lista",
  templatefile: "Rellena una plantilla",
  toset: "Convierte una lista en un conjunto",
  tostring: "Convierte un valor en texto",
  upper: "Pasa un texto a mayúsculas",
};
