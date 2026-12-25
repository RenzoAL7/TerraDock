// Writes web/src/features/editor/catalog.json: what the code editor suggests.
// Everything comes from official sources: the schemas of the Terraform
// providers, and the instance tables of the AWS and Oracle documentation.
//
//   terraform init                                (a folder that requires
//   terraform providers schema -json > schema.json    hashicorp/aws and oracle/oci)
//   node scripts/editor-catalog.mjs schema.json
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const RESOURCES = {
  aws: `acm_certificate api_gateway_rest_api apigatewayv2_api
    autoscaling_group cloudfront_distribution cloudwatch_event_rule
    cloudwatch_log_group cloudwatch_metric_alarm cognito_user_pool
    customer_gateway db_instance db_parameter_group db_subnet_group
    dynamodb_table ebs_volume ec2_transit_gateway ecr_repository ecs_cluster
    ecs_service ecs_task_definition efs_file_system efs_mount_target eip
    eks_cluster eks_node_group elasticache_cluster
    elasticache_replication_group elasticache_subnet_group flow_log
    iam_instance_profile iam_policy iam_role iam_role_policy
    iam_role_policy_attachment iam_user instance internet_gateway key_pair
    kinesis_stream kms_alias kms_key lambda_function lambda_permission
    launch_template lb lb_listener lb_listener_rule lb_target_group
    lb_target_group_attachment nat_gateway network_acl network_interface
    rds_cluster rds_cluster_instance route route53_health_check route53_record
    route53_zone route_table route_table_association s3_bucket
    s3_bucket_policy s3_bucket_notification s3_bucket_public_access_block
    s3_bucket_server_side_encryption_configuration s3_bucket_versioning
    s3_object secretsmanager_secret secretsmanager_secret_version
    security_group security_group_rule sfn_state_machine sns_topic
    sns_topic_subscription sqs_queue ssm_parameter subnet volume_attachment
    vpc vpc_endpoint vpc_peering_connection vpc_security_group_egress_rule
    vpc_security_group_ingress_rule vpn_connection vpn_gateway`,
  oci: `apigateway_deployment apigateway_gateway
    artifacts_container_repository autoscaling_auto_scaling_configuration
    bastion_bastion container_instances_container_instance
    containerengine_cluster containerengine_node_pool core_boot_volume
    core_cpe core_drg core_drg_attachment core_instance
    core_instance_configuration core_instance_pool core_internet_gateway
    core_ipsec core_local_peering_gateway core_nat_gateway
    core_network_security_group core_network_security_group_security_rule
    core_public_ip core_route_table core_route_table_attachment
    core_security_list core_service_gateway core_subnet core_vcn
    core_vnic_attachment core_volume core_volume_attachment core_volume_backup
    database_autonomous_database database_db_system dns_rrset dns_zone
    events_rule file_storage_export file_storage_file_system
    file_storage_mount_target functions_application functions_function
    identity_compartment identity_dynamic_group identity_group identity_policy
    identity_user identity_user_group_membership kms_key kms_vault
    load_balancer_backend load_balancer_backend_set load_balancer_listener
    load_balancer_load_balancer logging_log logging_log_group monitoring_alarm
    mysql_mysql_db_system network_load_balancer_network_load_balancer
    nosql_table objectstorage_bucket objectstorage_object
    ons_notification_topic ons_subscription psql_db_system queue_queue
    streaming_stream vault_secret waf_web_app_firewall`,
};
const DATA = {
  aws: `ami availability_zones caller_identity iam_policy_document region
    subnets vpc`,
  oci: `core_images core_services identity_availability_domains
    identity_compartments objectstorage_namespace`,
};
const PROVIDERS = { aws: "hashicorp/aws", oci: "oracle/oci" };
/** Blocks deeper than this are left to the documentation. */
const DEPTH = 3;
const SKIPPED_BLOCKS = new Set(["timeouts"]);

const words = (text) => text.trim().split(/\s+/);

/**
 * The arguments of a block, as one line of names. Marks after a name: `!`
 * required, `?` true or false, `{` a nested block, `~` only readable.
 */
function describe(key, block, out, depth = 1) {
  const names = [];
  for (const [name, a] of Object.entries(block.attributes ?? {})) {
    if (a.deprecated || (name === "id" && !a.required)) continue;
    const readable = a.computed && !a.optional && !a.required;
    // Inside a nested block nothing can be referred to by name.
    if (readable && depth > 1) continue;
    // Some lists of objects are written as blocks: ingress { … }.
    const fields = !readable && a.type?.[1]?.[0] === "object" && a.type[1][1];
    if (fields) {
      names.push(`${name}${a.required ? "!" : ""}{`);
      out[`${key}.${name}`] = Object.entries(fields)
        .map(([field, type]) => field + (type === "bool" ? "?" : ""))
        .join(" ");
      continue;
    }
    names.push(
      name +
        (a.required ? "!" : "") +
        (a.type === "bool" ? "?" : "") +
        (readable ? "~" : ""),
    );
  }
  for (const [name, nested] of Object.entries(block.block_types ?? {})) {
    if (nested.block.deprecated || SKIPPED_BLOCKS.has(name)) continue;
    names.push(`${name}${nested.min_items > 0 ? "!" : ""}{`);
    if (depth < DEPTH) describe(`${key}.${name}`, nested.block, out, depth + 1);
  }
  out[key] = names.join(" ");
}

function blocksOf(schemas) {
  const out = {};
  for (const provider of ["aws", "oci"]) {
    const schema =
      schemas[`registry.terraform.io/${PROVIDERS[provider]}`] ??
      fail(`the schema does not include ${PROVIDERS[provider]}`);
    const add = (from, names, prefix) => {
      for (const name of words(names)) {
        const type = `${provider}_${name}`;
        if (!from[type]) fail(`${type} is not in the provider`);
        describe(prefix + type, from[type].block, out);
      }
    };
    add(schema.resource_schemas, RESOURCES[provider], "");
    add(schema.data_source_schemas, DATA[provider], "data.");
  }
  return out;
}

function fail(problem) {
  throw new Error(problem);
}

async function page(url) {
  const response = await fetch(url, {
    headers: { "user-agent": "Mozilla/5.0" },
  });
  if (!response.ok) fail(`${url}: ${response.status}`);
  return response.text();
}
/** Every table of a page as rows of plain text. */
function tables(html) {
  const text = (cell) =>
    cell
      .replace(/<sup.*?<\/sup>/gs, "")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;|&#160;/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  return [...html.matchAll(/<table.*?<\/table>/gs)].map(([table]) =>
    [...table.matchAll(/<tr.*?<\/tr>/gs)].map(([row]) =>
      [...row.matchAll(/<t[hd].*?<\/t[hd]>/gs)].map(([cell]) => text(cell)),
    ),
  );
}
const number = (text) => Number(text.replaceAll(",", ""));
/** Sizes by family, smallest first: {"t3": "nano 2 0.5,micro 2 1"}. */
function byFamily(sizes) {
  const families = {};
  for (const [type, cpus, memory] of sizes) {
    const dot = type.indexOf(".");
    (families[type.slice(0, dot)] ??= []).push([
      type.slice(dot + 1),
      cpus,
      memory,
    ]);
  }
  return Object.fromEntries(
    Object.entries(families).map(([family, list]) => [
      family,
      list
        .sort((a, b) => a[1] - b[1] || a[2] - b[2])
        .map((size) => size.join(" "))
        .join(","),
    ]),
  );
}

const AWS = "https://docs.aws.amazon.com";
async function ec2() {
  const sizes = new Map();
  for (const kind of ["gp", "co", "mo", "so", "ac", "hpc", "pg"])
    for (const [head, ...rows] of tables(
      await page(`${AWS}/ec2/latest/instancetypes/${kind}.html`),
    )) {
      const memory = head?.indexOf("Memory (GiB)"),
        cpus = head?.indexOf("vCPUs");
      if (!(memory > 0) || !(cpus > 0)) continue;
      for (const row of rows) {
        const [type] = /^[a-z][\w-]*\.[\w-]+/.exec(row[0]) ?? [];
        if (type && number(row[cpus]) && number(row[memory]))
          sizes.set(type, [type, number(row[cpus]), number(row[memory])]);
      }
    }
  return byFamily(sizes.values());
}
async function rds() {
  const sizes = new Map();
  for (const [head, ...rows] of tables(
    await page(
      `${AWS}/AmazonRDS/latest/UserGuide/Concepts.DBInstanceClass.Summary.html`,
    ),
  )) {
    const memory = head?.indexOf("Memory (GiB)"),
      cpus = head?.indexOf("vCPU");
    if (!(memory > 0) || !(cpus > 0)) continue;
    for (const row of rows) {
      // Not the ones with extra memory (.tpc2.mem3x): only for Oracle engines.
      const [, type] = /^db\.([a-z][\w-]*\.[\w-]+)\**$/.exec(row[0]) ?? [];
      if (type && number(row[cpus]) && number(row[memory]))
        sizes.set(type, [type, number(row[cpus]), number(row[memory])]);
    }
  }
  return byFamily(sizes.values());
}
async function runtimes() {
  const [supported] = tables(
    await page(`${AWS}/lambda/latest/dg/lambda-runtimes.html`),
  );
  const [head, ...rows] = supported;
  if (head[1] !== "Identifier") fail("unexpected table of runtimes");
  return rows.map(([name, id]) => `${id} ${name}`);
}

const ORACLE = "https://docs.oracle.com/en-us/iaas/Content";
/** The shapes of Oracle's page that are not in its "previous generation". */
async function shapes() {
  const html = await page(`${ORACLE}/Compute/References/computeshapes.htm`);
  const previous = html.search(/>\s*Previous Generation Shapes\s*</);
  if (previous < 0) fail("unexpected page of shapes");
  const current = html.slice(0, previous);
  const found = new Map();
  for (const [head, ...rows] of tables(current)) {
    if (head?.[0] !== "Shape" || head.includes("Billed OCPU")) continue;
    const column = head.findIndex((name) => /^(CPU )?Memory/.test(name));
    for (const row of rows) {
      const [cell, cpus] = row,
        memory = row[column] ?? "";
      const [shape] =
        /^(VM|BM)\.[\w.-]+?(?=\d?(\s|$))(?:\d+(?=\s|$))?/.exec(cell) ?? [];
      if (!shape || found.has(shape)) continue;
      found.set(
        shape,
        shape.endsWith("Flex") || !number(cpus) || !number(memory)
          ? shape
          : `${shape} ${number(cpus)} ${number(memory)}`,
      );
    }
  }
  return [...found.values()];
}
async function ociRegions() {
  const [[head, ...rows]] = tables(
    await page(`${ORACLE}/General/Concepts/regions.htm`),
  );
  if (head[1] !== "Region Identifier") fail("unexpected table of regions");
  return rows.map(([name, id]) => `${id} ${name}`);
}
async function awsRegions() {
  const { partitions } = JSON.parse(
    await page(
      "https://raw.githubusercontent.com/boto/botocore/develop/botocore/data/endpoints.json",
    ),
  );
  return Object.entries(partitions[0].regions).map(
    ([id, { description }]) => `${id} ${description}`,
  );
}

const [, , schemaFile] = process.argv;
if (!schemaFile) fail("usage: node scripts/editor-catalog.mjs schema.json");
const { provider_schemas } = JSON.parse(await readFile(schemaFile, "utf8"));
const catalog = {
  blocks: blocksOf(provider_schemas),
  ec2: await ec2(),
  rds: await rds(),
  runtimes: await runtimes(),
  shapes: await shapes(),
  awsRegions: await awsRegions(),
  ociRegions: await ociRegions(),
};
const target = fileURLToPath(
  new URL("../web/src/features/editor/catalog.json", import.meta.url),
);
await writeFile(target, JSON.stringify(catalog, null, 2) + "\n");
const count = (group) => Object.values(group).join(",").split(",").length;
console.log(
  `${Object.keys(catalog.blocks).length} blocks, ${count(catalog.ec2)} EC2 types, ` +
    `${count(catalog.rds)} RDS classes, ${catalog.runtimes.length} runtimes, ` +
    `${catalog.shapes.length} shapes, ${catalog.awsRegions.length} + ${catalog.ociRegions.length} regions`,
);
