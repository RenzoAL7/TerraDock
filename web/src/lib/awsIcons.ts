import type { Resource } from "./types";

/** What the icon of a resource depends on. */
export type IconResource = Pick<Resource, "type"> &
  Partial<Pick<Resource, "name" | "label" | "properties">>;

/**
 * The official AWS Architecture Icon of each Terraform type, as a file name of
 * `src/assets/aws` (the names of the AWS package). The colored tile of the
 * service is the one people know, so it goes first, in its version with a
 * gradient, chosen for TerraDock; the pieces of a VPC have no tile, only an
 * outline.
 */
const exact: Record<string, string> = {
  aws_acm_certificate: "Arch_AWS-Certificate-Manager_64",
  aws_api_gateway_rest_api: "Arch_Amazon-API-Gateway_64",
  aws_apigatewayv2_api: "Arch_Amazon-API-Gateway_64",
  aws_autoscaling_group: "Arch_Amazon-EC2-Auto-Scaling_64",
  aws_cloudfront_distribution: "Arch_Amazon-CloudFront_64",
  aws_cloudwatch_event_rule: "Arch_Amazon-EventBridge_64",
  aws_dynamodb_table: "Arch_Amazon-DynamoDB_64",
  aws_ebs_volume: "Arch_Amazon-Elastic-Block-Store_64",
  aws_ec2_transit_gateway: "Arch_AWS-Transit-Gateway_64",
  aws_eip: "Res_Amazon-EC2_Elastic-IP-Address_48",
  aws_elb: "Arch_Elastic-Load-Balancing_64",
  aws_instance: "Arch_Amazon-EC2_64",
  aws_internet_gateway: "Res_Amazon-VPC_Internet-Gateway_48",
  aws_kinesis_stream: "Arch_Amazon-Kinesis-Data-Streams_64",
  aws_launch_template: "Arch_Amazon-EC2_64",
  aws_nat_gateway: "Res_Amazon-VPC_NAT-Gateway_48",
  aws_network_acl: "Res_Amazon-VPC_Network-Access-Control-List_48",
  aws_network_interface: "Res_Amazon-VPC_Elastic-Network-Interface_48",
  aws_route: "Res_Amazon-Route-53_Route-Table_48",
  aws_ssm_parameter: "Arch_AWS-Systems-Manager_64",
  aws_vpc: "Arch_Amazon-Virtual-Private-Cloud_64",
  aws_vpc_endpoint: "Res_Amazon-VPC_Endpoints_48",
  aws_vpc_peering_connection: "Res_Amazon-VPC_Peering-Connection_48",
  aws_vpn_gateway: "Res_Amazon-VPC_VPN-Gateway_48",
};
/**
 * Families: the first prefix that matches. AWS has no icon for a security
 * group, so it keeps the shield of its category.
 */
const families: [prefix: string, icon: string][] = [
  ["aws_alb", "Arch_Elastic-Load-Balancing_64"],
  ["aws_lb", "Arch_Elastic-Load-Balancing_64"],
  ["aws_cloudwatch_", "Arch_Amazon-CloudWatch_64"],
  ["aws_cognito_", "Arch_Amazon-Cognito_64"],
  ["aws_db_", "Arch_Amazon-RDS_64"],
  ["aws_rds_", "Arch_Amazon-RDS_64"],
  ["aws_ecr_", "Arch_Amazon-Elastic-Container-Registry_64"],
  ["aws_ecs_", "Arch_Amazon-Elastic-Container-Service_64"],
  ["aws_efs_", "Arch_Amazon-EFS_64"],
  ["aws_eks_", "Arch_Amazon-Elastic-Kubernetes-Service_64"],
  ["aws_elasticache_", "Arch_Amazon-ElastiCache_64"],
  ["aws_iam_", "Arch_AWS-Identity-and-Access-Management_64"],
  ["aws_kms_", "Arch_AWS-Key-Management-Service_64"],
  ["aws_lambda_", "Arch_AWS-Lambda_64"],
  ["aws_route_table", "Res_Amazon-Route-53_Route-Table_48"],
  ["aws_route53_", "Arch_Amazon-Route-53_64"],
  ["aws_s3_", "Arch_Amazon-Simple-Storage-Service_64"],
  ["aws_secretsmanager_", "Arch_AWS-Secrets-Manager_64"],
  ["aws_sfn_", "Arch_AWS-Step-Functions_64"],
  ["aws_sns_", "Arch_Amazon-Simple-Notification-Service_64"],
  ["aws_sqs_", "Arch_Amazon-Simple-Queue-Service_64"],
  ["aws_wafv2_", "Arch_AWS-WAF_64"],
];
const PRIVATE_SUBNET = "Private-subnet_32";
const PUBLIC_SUBNET = "Public-subnet_32";

/**
 * AWS draws public and private subnets apart. Public: it gives public IPs or
 * says so in its name. Route tables, which decide it in AWS, are not followed.
 */
function isPublic({ name = "", label = "", properties = [] }: IconResource) {
  const assigned = properties.find((p) => p.name === "map_public_ip_on_launch");
  if (String(assigned?.value) === "true") return true;
  return /p[uú]blic/i.test(`${name} ${label}`);
}

export function awsIconName(resource: IconResource): string | undefined {
  const { type } = resource;
  if (type === "aws_subnet")
    return isPublic(resource) ? PUBLIC_SUBNET : PRIVATE_SUBNET;
  return Object.hasOwn(exact, type)
    ? exact[type]
    : families.find(([prefix]) => type.startsWith(prefix))?.[1];
}

/** Every icon the map uses, to check that its file is there. */
export const awsIconNames = [
  ...new Set([
    ...Object.values(exact),
    ...families.map(([, icon]) => icon),
    PRIVATE_SUBNET,
    PUBLIC_SUBNET,
  ]),
].sort();
