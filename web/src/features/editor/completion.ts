import {
  blockExplanations,
  resourceExplanations,
} from "../../lib/explanations";
import type { Resource } from "../../lib/types";
import { shortType } from "../architecture/graph";
import catalog from "./catalog.json";
import { contextAt, type HclContext } from "./hclContext";
import { functions, LISTS, meanings, targets, values } from "./values";

/**
 * What can be written at a position of a Terraform file: the same answer for
 * the editor of the app (Monaco) and the one of the demo (a text field).
 */
export interface Suggestion {
  label: string;
  /** Text to write; its lines after the first are relative to the current. */
  insert: string;
  /** Where the caret goes inside `insert`; at its end if absent. */
  caret?: number;
  /** Short note next to the label. */
  detail?: string;
  /** What it is, in one or two sentences. */
  info?: string;
  kind: "value" | "argument" | "block" | "reference" | "type" | "function";
  /** Something else can be chosen right after it. */
  more?: boolean;
}

export interface Completion {
  /** The text the suggestion replaces. */
  from: number;
  to: number;
  items: Suggestion[];
}

const blocks: Record<string, string> = catalog.blocks;

interface Argument {
  name: string;
  required: boolean;
  boolean: boolean;
  block: boolean;
  /** Only to be read, as in `aws_vpc.main.arn`. */
  readable: boolean;
}
/** See `describe` in scripts/editor-catalog.mjs for the marks. */
function argumentsOf(path: string): Argument[] {
  if (!Object.hasOwn(blocks, path)) return [];
  return blocks[path]
    .split(" ")
    .filter(Boolean)
    .map((text) => ({
      name: text.replace(/[!?~{]+$/, ""),
      required: text.includes("!"),
      boolean: text.includes("?"),
      block: text.endsWith("{"),
      readable: text.endsWith("~"),
    }));
}

const amount = (value: string) => Number(value).toLocaleString("es");
/** The families of AWS with an ARM processor, whose AMI has to be ARM too. */
const ARM = /^(?:a1$|mac(?:2|-)|p6e-gb|p7n?-vera|[a-z]+\d+g)/;
/** The small general purpose ones first: where everybody starts. */
const FIRST = ["t3", "t3a", "t4g", "t2", "m7i", "m7g", "c7i", "r7i"];

function machines(families: Record<string, string>, prefix = ""): Suggestion[] {
  const rank = (family: string) => (FIRST.indexOf(family) + 99) % 99;
  return Object.entries(families)
    .sort(([a], [b]) => rank(a) - rank(b) || (a < b ? -1 : 1))
    .flatMap(([family, sizes]) =>
      sizes.split(",").map((size): Suggestion => {
        const [name, cpus, memory] = size.split(" ");
        const label = `${prefix}${family}.${name}`;
        return {
          label,
          insert: label,
          detail: `${amount(cpus)} vCPU · ${amount(memory)} GiB${ARM.test(family) ? " · ARM" : ""}`,
          kind: "value",
        };
      }),
    );
}
const machineLists = {
  ec2: machines(catalog.ec2),
  rds: machines(catalog.rds, "db."),
};
/** "id Its name" as a value with its name beside it. */
const named = (list: string[]): Suggestion[] =>
  list.map((entry) => {
    const [label] = entry.split(" ", 1);
    return {
      label,
      insert: label,
      detail: entry.slice(label.length + 1) || undefined,
      kind: "value",
    };
  });
const lists = {
  runtimes: named(catalog.runtimes),
  awsRegions: named(catalog.awsRegions),
  ociRegions: named(catalog.ociRegions),
  azureRegions: named(catalog.azureRegions),
  vmSizes: catalog.vmSizes.map((entry): Suggestion => {
    const [label, cpus, memory] = entry.split(" ");
    // Azure marks with a "p" the sizes with an ARM processor.
    const arm = /^Standard_[A-Z]+\d+(?:-\d+)?[a-z]*p/.test(label);
    return {
      label,
      insert: label,
      detail: `${amount(cpus)} vCPU · ${amount(memory)} GiB${arm ? " · ARM" : ""}`,
      kind: "value",
    };
  }),
  gcpZones: named(catalog.gcpZones),
  gcpRegions: named([
    ...new Set(
      catalog.gcpZones.map((zone) => zone.replace(/^(\S+)-\w /, "$1 ")),
    ),
  ]),
  gcpMachines: [...catalog.gcpMachines]
    // The small ones first: where everybody starts.
    .sort((a, b) => Number(/^e2-/.test(b)) - Number(/^e2-/.test(a)))
    .map((entry): Suggestion => {
      const [label, cpus, memory] = entry.split(" ");
      const arm = /^(?:a4x|a5x|c4a|n4a|t2a)-/.test(label);
      return {
        label,
        insert: label,
        detail: `${amount(cpus)} vCPU · ${amount(memory)} GB${arm ? " · ARM" : ""}`,
        kind: "value",
      };
    }),
  shapes: catalog.shapes.map((entry): Suggestion => {
    const [label, cpus, memory] = entry.split(" ");
    return {
      label,
      insert: label,
      detail: cpus
        ? `${amount(cpus)} OCPU · ${amount(memory)} GB`
        : label.endsWith("Flex")
          ? "Tamaño a elegir"
          : undefined,
      kind: "value",
    };
  }),
};

const clouds = {
  aws: "Amazon Web Services",
  azurerm: "Microsoft Azure",
  google: "Google Cloud",
  oci: "Oracle Cloud",
};
const CLOUD = Object.keys(clouds).join("|");
const RESOURCE = new RegExp(`^(?:${CLOUD})_\\w+$`);
const QUERY = new RegExp(`^data\\.(?:${CLOUD})_\\w+$`);
const OF_CLOUD = new RegExp(`^(?:data\\.|provider\\.)?(${CLOUD})(?:[_.]|$)`);
const cloudOf = (path: string) => OF_CLOUD.exec(path)?.[1] ?? "";

/** The known values of an argument, without quotes. */
function valuesOf(path: string, attribute: string): Suggestion[] {
  const cloud = cloudOf(path);
  if (cloud === "aws") {
    if (/^instance_types?$/.test(attribute)) return machineLists.ec2;
    if (attribute === "instance_class") return machineLists.rds;
    if (path === "aws_lambda_function" && attribute === "runtime")
      return lists.runtimes;
    if (attribute === "region") return lists.awsRegions;
  }
  if (cloud === "oci") {
    if (attribute === "region" && path.startsWith("provider."))
      return lists.ociRegions;
    if (attribute === "shape" && path.startsWith("oci_core_instance"))
      return lists.shapes;
    if (attribute === "node_shape") return lists.shapes;
  }
  if (cloud === "azurerm") {
    if (attribute === "location") return lists.azureRegions;
    if (/^(?:vm_)?size$/.test(attribute)) return lists.vmSizes;
  }
  if (cloud === "google") {
    if (/^(?:machine_type|node_type)$/.test(attribute))
      return lists.gcpMachines;
    if (attribute === "zone") return lists.gcpZones;
    if (attribute === "region") return lists.gcpRegions;
  }
  // In Google Cloud a location is a region or, for some types, several.
  const regions =
    cloud === "google" && attribute === "location" ? lists.gcpRegions : [];
  const key = [`${path}.${attribute}`, attribute].find((name) =>
    Object.hasOwn(values, name),
  );
  if (!key || !cloud) return regions;
  const known = values[key].map((label): Suggestion => ({
    label,
    insert: label,
    detail: meanings[`${cloud}:${label}`] ?? meanings[label],
    kind: "value",
  }));
  return [...known, ...regions];
}

/** The names a file can refer to: what is declared, plus this very text. */
interface Declared {
  /** `aws_vpc.main`, `data.aws_ami.linux`, `var.region`… */
  id: string;
  detail: string;
}
const DECLARATION =
  /^[ \t]*(resource|data|variable|module)[ \t]+"([\w-]+)"(?:[ \t]+"([\w-]+)")?/gm;

function declarations(text: string, resources: readonly Resource[]) {
  const found = new Map<string, Declared>();
  for (const { id, block, type } of resources)
    if (["resource", "data", "variable", "local", "module"].includes(block))
      found.set(id, { id, detail: shortType(type) });
  // The analysis waits for valid code: the blocks written since then.
  for (const [, block, first, second] of text.matchAll(DECLARATION)) {
    const id =
      block === "variable"
        ? `var.${first}`
        : block === "module"
          ? `module.${first}`
          : second && `${block === "data" ? "data." : ""}${first}.${second}`;
    if (id && !found.has(id))
      found.set(id, {
        id,
        detail: shortType(second ? first : block),
      });
  }
  return [...found.values()];
}

const reference = (
  label: string,
  detail?: string,
  extra?: Partial<Suggestion>,
): Suggestion => ({
  label,
  insert: label,
  detail,
  kind: "reference",
  ...extra,
});

/** What the argument usually points to, among what is declared. */
function targetsOf(
  path: string,
  attribute: string,
  declared: Declared[],
): Suggestion[] {
  const cloud = cloudOf(path);
  if (!cloud) return [];
  const own = path.split(".")[0];
  const key = [`${own}.${attribute}`, `${cloud}:${attribute}`].find((name) =>
    Object.hasOwn(targets, name),
  );
  const found = (key ? targets[key] : []).flatMap(([type, output]) =>
    declared
      .filter(({ id }) => id.startsWith(`${type}.`))
      .map(({ id, detail }) => reference(`${id}.${output}`, detail)),
  );
  const variables = declared.filter(
    ({ id }) => id.startsWith("var.") && id.includes(attribute),
  );
  return [
    ...found,
    ...variables.map(({ id, detail }) => reference(id, detail)),
  ];
}

const FIXED: Record<string, string[]> = {
  each: ["key", "value"],
  count: ["index"],
  path: ["module", "root", "cwd"],
};

/** What can follow a dot: `aws_vpc.` its names, `aws_vpc.main.` its data. */
function membersOf(prefix: string, declared: Declared[]): Suggestion[] {
  if (Object.hasOwn(FIXED, prefix))
    return FIXED[prefix].map((name) => reference(name));
  const nested = declared.filter(({ id }) => id.startsWith(`${prefix}.`));
  if (nested.length) {
    const names = new Map<string, Suggestion>();
    for (const { id, detail } of nested) {
      const [name, ...rest] = id.slice(prefix.length + 1).split(".");
      names.set(name, reference(name, detail, { more: rest.length > 0 }));
    }
    return [...names.values()];
  }
  // aws_subnet.app[0] is one of several: the same data.
  const id = prefix.replace(/\[[^\]]*\]$/, "");
  if (!declared.some((d) => d.id === id)) return [];
  const type = id.split(".").slice(0, -1).join(".");
  const known = argumentsOf(type);
  if (!known.length) return [];
  const main = ["id", "arn", "name"];
  const rank = (name: string) => (main.indexOf(name) + 9) % 9;
  return [
    reference("id", "Identificador"),
    ...known
      .filter(({ block }) => !block)
      .sort(
        (a, b) =>
          rank(a.name) - rank(b.name) ||
          Number(b.readable) - Number(a.readable),
      )
      .map(({ name }) =>
        reference(name, undefined, { info: note(type, name) }),
      ),
  ];
}

const note = (path: string, name: string): string | undefined => {
  const from =
    { ...resourceExplanations, ...blockExplanations }[path]?.properties ?? {};
  return Object.hasOwn(from, name) ? from[name] : undefined;
};

/** Arguments of the blocks of the language, which no provider describes. */
const language: Record<string, string> = {
  variable: "type description default sensitive? nullable? validation{",
  output: "value! description sensitive? depends_on",
  module: "source! version providers depends_on count for_each",
  terraform: "required_version required_providers{ backend{",
  "provider.aws":
    "region profile alias shared_credentials_files default_tags{ assume_role{",
  "provider.oci":
    "region tenancy_ocid user_ocid fingerprint private_key_path config_file_profile alias",
};
for (const [path, names] of Object.entries(language)) blocks[path] ??= names;
const META = ["count", "for_each", "depends_on", "provider", "lifecycle{"];

/** The names that can start a line inside a block. */
function namesFor(path: string, body: string, rest: string): Suggestion[] {
  const own = argumentsOf(path).filter(({ readable }) => !readable);
  const isTop = RESOURCE.test(path) || QUERY.test(path);
  const all = [
    ...own.sort((a, b) => Number(b.required) - Number(a.required)),
    ...(isTop ? META : []).map((name) => ({
      name: name.replace("{", ""),
      required: false,
      boolean: false,
      block: name.endsWith("{"),
    })),
  ];
  // Only the name when the line already has its value.
  const written = /^\s*[={]/.test(rest);
  return all
    .filter(
      ({ name, block }) =>
        block || !new RegExp(`^[ \\t]*${name}[ \\t]*=`, "m").test(body),
    )
    .map(({ name, required, block, boolean }): Suggestion => {
      const insert = written ? name : block ? `${name} {\n  \n}` : `${name} = `;
      return {
        label: name,
        insert,
        caret: block && !written ? name.length + 5 : undefined,
        detail: required
          ? "Obligatorio"
          : block
            ? "Bloque"
            : boolean
              ? "true o false"
              : undefined,
        info: note(path, name),
        kind: block ? "block" : "argument",
        more: !written,
      };
    });
}

/** The blocks a file is made of. `|` marks the caret. */
const outside = (
  [
    ["resource", 'resource "|" "nombre" {\n  \n}'],
    [
      "variable",
      'variable "|" {\n  type        = string\n  description = ""\n}',
    ],
    ["output", 'output "|" {\n  value = \n}'],
    ["locals", "locals {\n  |\n}"],
    ["data", 'data "|" "nombre" {\n  \n}'],
    ["provider", 'provider "|" {\n  \n}'],
    ["module", 'module "|" {\n  source = ""\n}'],
    ["terraform", "terraform {\n  |\n}"],
  ] as const
).map(([label, template]): Suggestion => {
  const about: Record<string, string> = {
    resource: "Algo que Terraform crea: una red, una máquina, un bucket…",
    locals: blockExplanations.local.summary,
    terraform: "Versiones de Terraform y de los proveedores del proyecto.",
  };
  return {
    label,
    insert: template.replace("|", ""),
    caret: template.indexOf("|"),
    info:
      about[label] ??
      blockExplanations[label as keyof typeof blockExplanations]?.summary,
    kind: "block",
    more: /^(resource|data|provider)$/.test(label),
  };
});

/** The types of a kind of block: first the ones TerraDock explains. */
function typesOf(kind: string): Suggestion[] {
  if (kind === "provider")
    return Object.entries(clouds).map(([label, detail]) => ({
      label,
      insert: label,
      detail,
      kind: "type",
    }));
  const prefix = kind === "data" ? "data." : "";
  return Object.keys(blocks)
    .filter((path) => (prefix ? QUERY : RESOURCE).test(path))
    .map((path) => path.slice(prefix.length))
    .sort(
      (a, b) =>
        Number(Object.hasOwn(resourceExplanations, b)) -
          Number(Object.hasOwn(resourceExplanations, a)) || (a < b ? -1 : 1),
    )
    .map((type) => ({
      label: type,
      insert: type,
      detail: shortType(type),
      info: prefix ? undefined : resourceExplanations[type]?.summary,
      kind: "type",
    }));
}

/** Inside quotes: the whole text between them is replaced. */
function inString(
  text: string,
  offset: number,
  context: HclContext,
): Completion | null {
  const { path, attribute, statement } = context;
  const from = context.string!;
  const kind = /^\s*(resource|data|provider)\s+$/.exec(statement)?.[1];
  const items =
    kind && !path && context.inBody
      ? typesOf(kind)
      : attribute && !/\($/.test(statement.trimEnd())
        ? valuesOf(path, attribute)
        : [];
  if (!items.length) return null;
  const tail = /^([\w.-]*)("?)/.exec(text.slice(offset))!;
  const closed = tail[2] === '"';
  return {
    from,
    to: closed ? offset + tail[1].length : offset,
    // The closing quote, if it is still missing.
    items: closed
      ? items
      : items.map((item) => ({ ...item, insert: `${item.insert}"` })),
  };
}

/** The value of an argument, or part of an expression. */
function inExpression(
  offset: number,
  to: number,
  context: HclContext,
  declared: Declared[],
  explicit: boolean,
): Completion | null {
  const { path, attribute, inList, statement } = context;
  // The reference being written: names with dots, and [0] or ["a"].
  const token = /(?:[A-Za-z_][\w-]*(?:\[[^\]\n]*\])?\.)*[\w-]*$/.exec(
    statement,
  )![0];
  const dot = token.lastIndexOf(".");
  if (dot >= 0)
    return {
      from: offset - (token.length - dot - 1),
      to,
      items: membersOf(token.slice(0, dot), declared),
    };
  if (/^\d/.test(token)) return null;
  // Right after the "=" or inside a list: what this argument expects.
  const before = statement.slice(0, statement.length - token.length);
  const alone = /[=[,]\s*$/.test(before);
  const expected: Suggestion[] = [];
  if (attribute && alone) {
    const wrap = LISTS.test(attribute) && !inList;
    const list = (insert: string) => (wrap ? `[${insert}]` : insert);
    if (argumentsOf(path).some((a) => a.name === attribute && a.boolean))
      expected.push(
        ...["true", "false"].map((label): Suggestion => ({
          label,
          insert: label,
          kind: "value",
        })),
      );
    expected.push(
      ...targetsOf(path, attribute, declared).map((item) => ({
        ...item,
        insert: list(item.insert),
      })),
      ...valuesOf(path, attribute).map((item) => ({
        ...item,
        insert: list(`"${item.insert}"`),
      })),
    );
  }
  const from = offset - token.length;
  if (!token && !explicit)
    return expected.length ? { from, to, items: expected } : null;
  const known = new Set(expected.map(({ label }) => label));
  return {
    from,
    to,
    items: [
      ...expected,
      ...declared
        .filter(({ id }) => !known.has(id) && id !== path)
        .map(({ id, detail }) =>
          reference(id, detail, { more: !/^(var|local)\./.test(id) }),
        ),
      ...Object.entries(functions).map(([label, detail]): Suggestion => ({
        label,
        insert: `${label}()`,
        caret: label.length + 1,
        detail,
        kind: "function",
      })),
    ],
  };
}

/**
 * The suggestions for a position, best first, or null if there are none.
 * `explicit`: asked for with the keyboard, so also where nothing is written.
 */
export function complete(
  text: string,
  offset: number,
  resources: readonly Resource[],
  explicit = false,
): Completion | null {
  const context = contextAt(text, offset);
  if (!context) return null;
  if (context.string !== undefined) return inString(text, offset, context);
  const to = offset + /^[\w-]*/.exec(text.slice(offset))![0].length;
  if (context.inBody && !context.attribute) {
    const word = /^\s*([\w-]*)$/.exec(context.statement)?.[1];
    if (word === undefined || (!word && !explicit)) return null;
    const line = text.slice(to, (text.indexOf("\n", to) + 1 || Infinity) - 1);
    const items = context.path
      ? namesFor(context.path, bodyText(text, context.body, offset), line)
      : context.body === 0
        ? outside
        : [];
    return items.length ? { from: offset - word.length, to, items } : null;
  }
  if (!context.attribute && !context.path) return null;
  const found = inExpression(
    offset,
    to,
    context,
    declarations(text, resources),
    explicit,
  );
  return found?.items.length ? found : null;
}

/** What a block declares by itself, without the blocks inside it. */
function bodyText(text: string, start: number, offset: number) {
  let depth = 0,
    own = "";
  for (let at = start; at < text.length && depth >= 0; at++) {
    const char = text[at];
    if (char === "}") depth--;
    // The line being written does not count as declared.
    if (depth === 0) own += at === offset ? ` \u0000${char}` : char;
    if (char === "{") depth++;
  }
  return own;
}

/**
 * The suggestions that fit what is written, the ones that start so first. The
 * one already written is only there when asked for.
 */
export function matching(
  { from, items }: Completion,
  text: string,
  offset: number,
  explicit = false,
): Suggestion[] {
  const typed = text.slice(from, offset).toLowerCase();
  if (!typed) return items;
  const at = items.map(({ label }) => label.toLowerCase().indexOf(typed));
  return [
    ...items.filter((_, i) => at[i] === 0),
    ...items.filter((_, i) => at[i] > 0),
  ].filter(({ insert }) => explicit || insert !== text.slice(from, offset));
}

/**
 * What is left to write of a suggestion, to show it faded after the caret:
 * its first line, and "" when it does not continue what is written.
 */
export function rest(item: Suggestion, typed: string): string {
  const [first, ...more] = item.insert.split("\n");
  if (!first.toLowerCase().startsWith(typed.toLowerCase())) return "";
  return first.slice(typed.length) + (more.length ? " … }" : "");
}
