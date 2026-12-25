import type { Resource } from "../../lib/types";
import { fits, rangeOf, rangeProblem, subrange } from "../../lib/ranges";

/**
 * «Tu primera red»: five steps from an empty file to a server that reaches
 * the internet. What each step asks is checked against what the analyzer
 * read, so any names and any order are fine. Words between backticks are code.
 */
export const LESSON = {
  id: "primera-red",
  name: "Tu primera red",
  detail: "Lección: cinco pasos para escribirla tú, desde cero.",
  content: "# Tu primera red. Escribe debajo de esta línea.\n",
};

export interface Check {
  label: string;
  ok: boolean;
  /** What to change, when the block is there and this is not right yet. */
  hint: string;
}
interface Step {
  title: string;
  intro: string;
  task: string;
  note?: string;
  /** What there is to see in the diagram once it is right. */
  done: string;
}
export interface StepState extends Step {
  checks: Check[];
  ok: boolean;
  /** The code of the step, with the names the project already uses. */
  solution: string;
  /** Only the blocks of it that the project does not have. */
  missing: string;
}

const steps: Step[] = [
  {
    title: "Crea la red",
    intro:
      "En AWS casi todo vive dentro de una red privada, la VPC. Es la primera pieza porque las demás van dentro.",
    task: "Escribe un bloque `resource` de tipo `aws_vpc`, llámalo `main` y dale un rango de direcciones con `cidr_block`.",
    note: "Mientras escribes sale en gris lo que falta: `Tab` lo completa, o tócalo en la lista. `10.0.0.0/16` reserva unas 65.000 direcciones. Cuanto mayor es el número tras la barra, más pequeño es el rango.",
    done: "Tu red ya está en el diagrama, todavía vacía.",
  },
  {
    title: "Haz sitio: una subred",
    intro:
      "Los servidores no se ponen directamente en la red, sino en una de sus partes: una subred.",
    task: "Crea un `aws_subnet` llamado `public`. Con `vpc_id` dices en qué red va y con `cidr_block`, qué parte del rango ocupa. `map_public_ip_on_launch = true` da una dirección pública a lo que pongas dentro.",
    note: "`aws_vpc.main.id` se lee «el identificador de la `aws_vpc` llamada `main`». Así se conectan las piezas en Terraform, y va sin comillas.",
    done: "La subred está dibujada dentro de la red, porque su `vpc_id` apunta a ella.",
  },
  {
    title: "Abre una puerta a internet",
    intro:
      "Una red nueva está cerrada: nada entra ni sale. La puerta se llama `aws_internet_gateway`.",
    task: "Crea un `aws_internet_gateway` llamado `main` y ponlo en tu red con `vpc_id`.",
    done: "La puerta está puesta, pero la subred todavía no sabe llegar a ella.",
  },
  {
    title: "Indica el camino",
    intro:
      "Una tabla de rutas dice por dónde sale el tráfico. `0.0.0.0/0` significa «cualquier dirección de internet».",
    task: "Crea un `aws_route_table` en tu red, con un bloque `route` que envíe `0.0.0.0/0` a la puerta. Después únelo a la subred con un `aws_route_table_association`.",
    note: "`route` va dentro de las llaves de la tabla: es un bloque dentro de otro.",
    done: "Ahora la subred es pública. La hace pública esta ruta, no su nombre.",
  },
  {
    title: "Pon un servidor",
    intro: "Ya hay dónde ponerlo. En AWS un servidor es un `aws_instance`.",
    task: "Crea un `aws_instance` llamado `web` en la subred, con `subnet_id`. Necesita la imagen con la que arranca, `ami`, y un tamaño, `instance_type`.",
    note: "Cada región tiene sus propias imágenes: la `ami` de la solución es solo un ejemplo.",
    done: "El servidor está dentro de la subred, y la subred, dentro de la red.",
  },
];

interface Rule {
  label: string;
  test: (resource: Resource) => boolean;
  hint: (resource: Resource) => string;
}

const property = (resource: Resource, name: string) =>
  resource.properties.find((p) => p.name === name);
/** `aws_vpc.main.id`, also written the old way: `"${aws_vpc.main.id}"`. */
const refers = (resource: Resource, name: string, target?: Resource) =>
  Boolean(target) &&
  property(resource, name)
    ?.expression.trim()
    .replace(/^"\$\{\s*(.*?)\s*\}"$/, "$1") === `${target!.id}.id`;
const text = (resource: Resource, name: string) => {
  const value = property(resource, name)?.value;
  return typeof value === "string" ? value : undefined;
};
const link = (name: string, target: string) =>
  `Escribe \`${name} = ${target}.id\`, sin comillas.`;

/** The blocks nested in a resource with a name, without their comments. */
function nested(resource: Resource, name: string, code: string) {
  const block = code
    .split("\n")
    .slice(resource.line - 1, resource.endLine)
    .join("\n")
    .replace(/(#|\/\/).*$/gm, "");
  const found = block.matchAll(
    new RegExp(`\\b${name}\\s*(?:=\\s*\\[?\\s*)?\\{([^}]*)\\}`, "g"),
  );
  return [...found].map((match) => match[1]);
}
const says = (block: string, name: string, value: string) =>
  block
    .split(/[\n,]/)
    .some(
      (line) =>
        line.replace(/\s+/g, "").replace("=", " = ") === `${name} = ${value}`,
    );

/** How far a project is in each step of the lesson. */
export function review(resources: Resource[], code: string): StepState[] {
  /**
   * The block of a type that meets the most rules: a second network that is
   * half written does not undo the first.
   */
  const look = (type: string, label: string, rules: Rule[]) => {
    const score = (r: Resource) => rules.filter((rule) => rule.test(r)).length;
    const found = resources
      .filter((r) => r.block === "resource" && r.type === type)
      .reduce<Resource | undefined>(
        (best, r) => (best && score(best) >= score(r) ? best : r),
        undefined,
      );
    const checks: Check[] = [
      { label, ok: Boolean(found), hint: "" },
      ...rules.map((rule) => {
        const ok = Boolean(found) && rule.test(found!);
        return {
          label: rule.label,
          ok,
          hint: found && !ok ? rule.hint(found) : "",
        };
      }),
    ];
    return { found, checks };
  };
  const inNetwork = (label: string): Rule => ({
    label,
    test: (r) => refers(r, "vpc_id", vpc.found),
    hint: () => link("vpc_id", vpcId),
  });

  const vpc = look("aws_vpc", "Hay una red, `aws_vpc`", [
    {
      label: "Su rango de direcciones es válido",
      test: (r) => !rangeProblem(text(r, "cidr_block")),
      hint: (r) => rangeProblem(text(r, "cidr_block")),
    },
  ]);
  const vpcId = vpc.found?.id ?? "aws_vpc.main";
  const whole = rangeOf(vpc.found && text(vpc.found, "cidr_block"));
  const part = subrange(whole);

  const subnet = look("aws_subnet", "Hay una subred, `aws_subnet`", [
    inNetwork("Está en tu red"),
    {
      label: "Su rango cabe en el de la red",
      test: (r) =>
        !rangeProblem(text(r, "cidr_block")) &&
        fits(rangeOf(text(r, "cidr_block")), whole),
      hint: (r) =>
        rangeProblem(text(r, "cidr_block"), part) ||
        `Tiene que ser una parte del rango de la red, como \`${part}\`.`,
    },
    {
      label: "Da direcciones públicas",
      test: (r) => property(r, "map_public_ip_on_launch")?.value === true,
      hint: () => "Escribe `map_public_ip_on_launch = true`.",
    },
  ]);
  const subnetId = subnet.found?.id ?? "aws_subnet.public";

  const gateway = look(
    "aws_internet_gateway",
    "Hay una puerta, `aws_internet_gateway`",
    [inNetwork("Está en tu red")],
  );
  const gatewayId = gateway.found?.id ?? "aws_internet_gateway.main";

  const leaves = (r: Resource) =>
    nested(r, "route", code).some(
      (block) =>
        says(block, "cidr_block", '"0.0.0.0/0"') &&
        says(block, "gateway_id", `${gatewayId}.id`),
    ) ||
    // The same route, as a resource of its own.
    resources.some(
      (route) =>
        route.type === "aws_route" &&
        refers(route, "route_table_id", r) &&
        refers(route, "gateway_id", gateway.found) &&
        text(route, "destination_cidr_block") === "0.0.0.0/0",
    );
  const table = look(
    "aws_route_table",
    "Hay una tabla de rutas, `aws_route_table`",
    [
      inNetwork("Está en tu red"),
      {
        label: "Envía `0.0.0.0/0` a la puerta",
        test: leaves,
        hint: () =>
          `Dentro de la tabla, abre un bloque \`route\` con \`cidr_block = "0.0.0.0/0"\` y \`gateway_id = ${gatewayId}.id\`.`,
      },
    ],
  );
  const tableId = table.found?.id ?? "aws_route_table.public";
  const joins = (r: Resource) =>
    refers(r, "subnet_id", subnet.found) &&
    refers(r, "route_table_id", table.found);
  const association = look("aws_route_table_association", "", [
    { label: "", test: joins, hint: () => "" },
  ]).found;
  const joined: Check = {
    label: "Está unida a tu subred",
    ok: Boolean(association) && joins(association!),
    hint: association
      ? `En la unión escribe \`subnet_id = ${subnetId}.id\` y \`route_table_id = ${tableId}.id\`.`
      : "Falta el `aws_route_table_association`, que une la tabla con la subred.",
  };

  const server = look("aws_instance", "Hay un servidor, `aws_instance`", [
    {
      label: "Está en tu subred",
      test: (r) => refers(r, "subnet_id", subnet.found),
      hint: () => link("subnet_id", subnetId),
    },
    {
      label: "Tiene imagen y tamaño",
      test: (r) =>
        ["ami", "instance_type"].every(
          (name) => (property(r, name)?.expression ?? '""') !== '""',
        ),
      hint: (r) =>
        property(r, "ami")
          ? 'Escribe un tamaño: `instance_type = "t3.micro"`.'
          : `Escribe una imagen: \`ami = "${AMI}"\`.`,
    },
  ]);

  const answers: { checks: Check[]; blocks: [boolean, string][] }[] = [
    {
      checks: vpc.checks,
      blocks: [
        [
          Boolean(vpc.found),
          `resource "aws_vpc" "main" {
  cidr_block = "10.0.0.0/16"
}
`,
        ],
      ],
    },
    {
      checks: subnet.checks,
      blocks: [
        [
          Boolean(subnet.found),
          `resource "aws_subnet" "public" {
  vpc_id                  = ${vpcId}.id
  cidr_block              = "${part}"
  map_public_ip_on_launch = true
}
`,
        ],
      ],
    },
    {
      checks: gateway.checks,
      blocks: [
        [
          Boolean(gateway.found),
          `resource "aws_internet_gateway" "main" {
  vpc_id = ${vpcId}.id
}
`,
        ],
      ],
    },
    {
      checks: [...table.checks, joined],
      blocks: [
        [
          Boolean(table.found),
          `resource "aws_route_table" "public" {
  vpc_id = ${vpcId}.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = ${gatewayId}.id
  }
}
`,
        ],
        [
          Boolean(association),
          `resource "aws_route_table_association" "public" {
  subnet_id      = ${subnetId}.id
  route_table_id = ${tableId}.id
}
`,
        ],
      ],
    },
    {
      checks: server.checks,
      blocks: [
        [
          Boolean(server.found),
          `resource "aws_instance" "web" {
  ami           = "${AMI}"
  instance_type = "t3.micro"
  subnet_id     = ${subnetId}.id
}
`,
        ],
      ],
    },
  ];
  return steps.map((step, i) => {
    const { checks, blocks } = answers[i];
    const join = (some: [boolean, string][]) =>
      some.map(([, block]) => block).join("\n");
    return {
      ...step,
      checks,
      ok: checks.every((check) => check.ok),
      solution: join(blocks),
      missing: join(blocks.filter(([there]) => !there)),
    };
  });
}

const AMI = "ami-0c55b159cbfafe1f0";
