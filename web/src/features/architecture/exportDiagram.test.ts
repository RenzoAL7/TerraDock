import { describe, expect, it, vi } from "vitest";
import { iconSvgs } from "../../lib/iconSvgs";
import type { Property, Resource, ResourceEdge } from "../../lib/types";
import { buildGraph } from "./graph";
import { diagramToSvg, type ExportCaption } from "./exportDiagram";
import { escapeXml, iconFor, iconNodes } from "./diagramIcons";
import { cloudFrames } from "./layout/clouds";
import { MAX_PIXELS, pngScale } from "./rasterize";

const blocks: Record<string, Resource["block"]> = {
  var: "variable",
  local: "local",
  output: "output",
  provider: "provider",
};

function resource(
  id: string,
  parentId?: string,
  extra: Partial<Resource> = {},
): Resource {
  const [type, name] = id.split(".");
  return {
    id,
    block: blocks[type] ?? "resource",
    type,
    name,
    label: name,
    file: "main.tf",
    line: 1,
    category: "other",
    properties: [],
    dependsOn: [],
    parentId,
    ...extra,
  };
}

const edge = (source: string, target: string): ResourceEdge => ({
  id: `${source}:${target}`,
  source,
  target,
  label: "ref",
  kind: "reference",
});

const caption: ExportCaption = {
  project: "web-app",
  date: "13 nov 2026, 10:00",
  resources: 0,
};

/** Like the e2e fixture: VPC, subnet, group and instance, repeated. */
function large(count: number) {
  const resources: Resource[] = [];
  const edges: ResourceEdge[] = [];
  for (let i = 0; i < count; i++) {
    const vpc = `aws_vpc.v${Math.floor(i / 4) * 4}`;
    if (i % 4 === 0) resources.push(resource(`aws_vpc.v${i}`));
    else if (i % 4 === 1) resources.push(resource(`aws_subnet.s${i}`, vpc));
    else if (i % 4 === 2)
      resources.push(resource(`aws_security_group.g${i}`, vpc));
    else {
      resources.push(
        resource(`aws_instance.i${i}`, `aws_subnet.s${i - 2}`, {
          category: "compute",
        }),
      );
      edges.push(edge(`aws_security_group.g${i - 1}`, `aws_instance.i${i}`));
    }
  }
  return { resources, edges };
}

const viewBox = (svg: string) =>
  svg
    .match(/viewBox="([^"]+)"/)![1]
    .split(" ")
    .map(Number);

describe("diagramToSvg", () => {
  it("draws every one of 300 nodes and one path per edge", () => {
    const { resources, edges } = large(300);
    const graph = buildGraph(resources, edges, "");
    const { svg } = diagramToSvg({
      ...graph,
      caption: { ...caption, resources: 300 },
    });
    const ids = [...svg.matchAll(/data-id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toHaveLength(300);
    expect(new Set(ids)).toEqual(new Set(resources.map((r) => r.id)));
    const paths = [...svg.matchAll(/<path data-edge="([^"]+)"/g)];
    expect(paths).toHaveLength(graph.edges.length);
    expect(graph.edges.length).toBe(75);
  });

  it("places nested nodes at the sum of their parents' positions", () => {
    const graph = buildGraph(
      [
        resource("aws_vpc.main"),
        resource("aws_subnet.app", "aws_vpc.main"),
        resource("aws_instance.web", "aws_subnet.app"),
      ],
      [],
      "",
    );
    const at = (id: string) => graph.nodes.find((n) => n.id === id)!;
    const x =
      at("aws_vpc.main").position.x +
      at("aws_subnet.app").position.x +
      at("aws_instance.web").position.x;
    const y =
      at("aws_vpc.main").position.y +
      at("aws_subnet.app").position.y +
      at("aws_instance.web").position.y;
    const { svg } = diagramToSvg({ ...graph, caption });
    const card = svg.match(
      /data-id="aws_instance\.web"[^>]*><svg x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/,
    )!;
    expect(Number(card[1])).toBe(x);
    expect(Number(card[2])).toBe(y);
    expect(Number(card[3])).toBe(214);
    expect(Number(card[4])).toBe(96);
  });

  it("escapes < > & \" ' and never writes a script or an event attribute", () => {
    const hostile = `<script>alert("x")</script> & 'q' <img onerror=1>`;
    const graph = buildGraph(
      [
        resource("aws_instance.web", undefined, { label: hostile }),
        resource("aws_s3_bucket.logs", undefined, {
          properties: [
            {
              name: "bucket_prefix",
              expression: `"a&b<c>"`,
              value: `a&b<c>`,
              kind: "literal",
              editable: true,
              line: 2,
            } as Property,
          ],
        }),
      ],
      [],
      "",
    );
    const { svg } = diagramToSvg({
      ...graph,
      caption: { ...caption, project: `"proyecto" <b>&</b>`, filter: hostile },
    });
    expect(svg).not.toMatch(/<script/i);
    expect(svg).not.toMatch(/<img/i);
    // Text is escaped, so every "<" opens a tag this serializer wrote.
    const tags = svg.match(/<[^>]*>/g)!;
    expect(tags.filter((tag) => /\son[a-z]+\s*=/i.test(tag))).toEqual([]);
    expect(
      tags.map((tag) => tag.match(/^<\/?([a-zA-Z?!][\w-]*)/)?.[1]),
    ).not.toContain("script");
    expect(svg).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
    expect(svg).toContain("&amp; &apos;q&apos;");
    expect(svg).toContain("a&amp;b&lt;c&gt;");
    expect(svg).toContain("&quot;proyecto&quot; &lt;b&gt;&amp;&lt;/b&gt;");
    // Every & starts an entity: the XML stays well formed.
    expect(svg).not.toMatch(/&(?!(amp|lt|gt|quot|apos);)/);
  });

  it("replaces characters XML cannot hold, so the file still opens", () => {
    const value = "a\u0001b";
    const graph = buildGraph(
      [
        resource("aws_s3_bucket.logs", undefined, {
          label: value,
          properties: [
            {
              name: "bucket_prefix",
              expression: `"${value}"`,
              value,
              kind: "literal",
              editable: true,
              line: 2,
            } as Property,
          ],
        }),
      ],
      [],
      "",
    );
    const { svg } = diagramToSvg({
      ...graph,
      caption: { ...caption, project: value, filter: "\uFFFF" },
    });
    // XML 1.0 forbids C0 controls other than tab, LF and CR, and U+FFFE/F.
    const forbidden = [...svg].filter((char) => {
      const code = char.codePointAt(0)!;
      return (
        (code < 0x20 && ![0x09, 0x0a, 0x0d].includes(code)) ||
        code === 0xfffe ||
        code === 0xffff
      );
    });
    expect(forbidden).toEqual([]);
    expect(svg).toContain("a\uFFFDb");
    // Tab, line feed and carriage return are valid XML and stay.
    expect(escapeXml("a\tb\nc\rd")).toBe("a\tb\nc\rd");
  });

  it("frames all nodes plus a margin and the band in the viewBox", () => {
    const graph = buildGraph(
      [resource("aws_vpc.main"), resource("aws_s3_bucket.logs")],
      [],
      "",
    );
    const { svg, width, height } = diagramToSvg({ ...graph, caption });
    const [x, y, w, h] = viewBox(svg);
    // The outline of the cloud holds every node.
    const [cloud] = cloudFrames(graph.nodes);
    const left = cloud.x;
    const top = cloud.y;
    const right = cloud.x + cloud.width;
    const bottom = cloud.y + cloud.height;
    for (const { position, style } of graph.nodes) {
      expect(position.x).toBeGreaterThan(left);
      expect(position.y).toBeGreaterThan(top);
      expect(position.x + Number(style!.width)).toBeLessThan(right);
      expect(position.y + Number(style!.height)).toBeLessThan(bottom);
    }
    expect(x).toBe(left - 40);
    expect(x + w).toBeGreaterThanOrEqual(right + 40);
    // The band sits above the diagram, inside the frame.
    expect(y).toBeLessThan(top - 40);
    expect(y + h).toBe(bottom + 40);
    expect([w, h]).toEqual([width, height]);
    expect(svg).toMatch(new RegExp(`width="${w}" height="${h}" viewBox`));
  });

  it("names project, date, count, filter and unsaved drafts in the band", () => {
    const graph = buildGraph([resource("aws_s3_bucket.logs")], [], "", "logs");
    const { svg } = diagramToSvg({
      ...graph,
      caption: { ...caption, resources: 1, filter: "logs", drafts: 2 },
    });
    const band = svg.match(/<g data-band="caption">.*?<\/g>/)![0];
    expect(band).toContain("web-app");
    expect(band).toContain("13 nov 2026, 10:00");
    expect(band).toContain("1 recurso");
    expect(band).toContain("Filtro activo: «logs»");
    expect(band).toContain("Incluye cambios sin guardar en 2 archivos");
    const plain = diagramToSvg({ ...graph, caption }).svg;
    expect(plain).toContain("Configuración declarada, no estado desplegado");
  });

  it("is deterministic and draws marks, faded nodes and hidden values like the canvas", () => {
    const secret = resource("var.token", undefined, {
      properties: [
        {
          name: "default",
          expression: `"s3cr3t"`,
          value: "s3cr3t",
          kind: "literal",
          editable: true,
          line: 2,
        } as Property,
        {
          name: "sensitive",
          expression: "true",
          value: true,
          kind: "literal",
          editable: true,
          line: 3,
        } as Property,
      ],
    });
    const graph = buildGraph(
      [resource("aws_instance.web"), secret],
      [],
      "",
      "web",
    );
    const nodes = graph.nodes.map((n) =>
      n.id === "aws_instance.web"
        ? { ...n, data: { ...n.data, mark: "deployed" } }
        : n,
    );
    const first = diagramToSvg({ nodes, edges: graph.edges, caption }).svg;
    expect(diagramToSvg({ nodes, edges: graph.edges, caption }).svg).toBe(
      first,
    );
    expect(first).toContain("✓ desplegado");
    expect(first).toContain("(sensible)");
    expect(first).not.toContain("s3cr3t");
    expect(first).toMatch(
      /data-id="var\.token" data-kind="resource" opacity="0\.3"/,
    );
  });

  it("returns a framed empty drawing for an empty diagram", () => {
    const { svg, width } = diagramToSvg({ nodes: [], edges: [], caption });
    expect(svg).not.toContain("data-id=");
    expect(width).toBe(640);
  });
});

describe("diagram icons", () => {
  it("embeds the official AWS icon once, and keeps the shapes of the rest", () => {
    const graph = buildGraph(
      [
        resource("aws_instance.a"),
        resource("aws_instance.b"),
        resource("var.region", undefined, { category: "variable" }),
      ],
      [],
      "",
    );
    const { svg } = diagramToSvg({ ...graph, caption, iconSvgs });
    const ec2 = "aws-Arch_Amazon-EC2_64";
    // Inside the file, as AWS drew it: an exported SVG cannot depend on
    // TerraDock running, nor on an editor that shows pictures.
    const shape = / d="[^"]+"/.exec(iconSvgs["Arch_Amazon-EC2_64"])![0];
    expect(svg.split(shape)).toHaveLength(2);
    expect(svg).toContain(`<symbol id="icon-${ec2}" viewBox="0 0 80 80"><svg`);
    expect(svg).not.toContain("<image");
    expect(svg.split(`href="#icon-${ec2}"`)).toHaveLength(3);
    expect(svg).not.toMatch(new RegExp(`href="#icon-${ec2}"[^>]*color=`));
    expect(svg).toMatch(/<symbol id="icon-(?!aws-)[^"]+"/);
  });

  it("gives each official icon its own gradient", () => {
    const graph = buildGraph(
      [
        resource("aws_instance.a"),
        resource("aws_s3_bucket.b"),
        resource("azurerm_storage_account.c"),
      ],
      [],
      "",
    );
    const { svg } = diagramToSvg({ ...graph, caption, iconSvgs });
    const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id);
    expect(new Set(ids).size).toBe(ids.length);
    const used = [...svg.matchAll(/(?:url\(|href=")#([^")]+)/g)];
    expect(used.length).toBeGreaterThan(3);
    for (const [, id] of used) expect(ids).toContain(id);
    // The green of S3, not the orange of EC2, which comes first.
    const [, bucket] = svg.split('<symbol id="icon-aws-Arch_Amazon-Simple-');
    expect(bucket.split("</symbol>")[0]).toMatch(
      /<linearGradient[^>]* id="(aws-Arch_Amazon-Simple-[^"]+)">\s*<stop stop-color="#1B660F"[\s\S]*url\(#\1\)/,
    );
  });

  it("gives each Google icon its own colors", () => {
    const graph = buildGraph(
      [
        resource("google_compute_network.a"),
        resource("google_storage_bucket.b"),
        resource("google_secret_manager_secret.c"),
      ],
      [],
      "",
    );
    const { svg } = diagramToSvg({ ...graph, caption, iconSvgs });
    // Google calls them all `cls-1`: a style in a file reaches all of it.
    const styles = [...svg.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)];
    expect(styles.length).toBeGreaterThan(1);
    const names = styles.map(
      ([, css]) =>
        new Set([...css.matchAll(/\.([A-Za-z_][\w-]*)/g)].map(([, n]) => n)),
    );
    expect(new Set(names.flatMap((one) => [...one])).size).toBe(
      names.reduce((total, { size }) => total + size, 0),
    );
    const used = [...svg.matchAll(/\sclass="(google-[^"]+)"/g)].flatMap(
      ([, classes]) => classes.split(/\s+/),
    );
    expect(used.length).toBeGreaterThan(3);
    const known = names.flatMap((one) => [...one]);
    for (const name of used) expect(known).toContain(name);
  });

  it("reads the shapes of every icon the cards use", () => {
    for (const category of [
      "network",
      "compute",
      "security",
      "database",
      "storage",
      "loadbalancer",
      "variable",
      "local",
      "output",
      "provider",
      "other",
    ]) {
      const spec = iconFor(
        resource("aws_x.y", undefined, {
          category: category as Resource["category"],
        }),
      );
      expect(iconNodes(spec.Icon).length, category).toBeGreaterThan(0);
    }
  });

  it("warns instead of failing silently when an icon has no readable shapes", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const Changed = { displayName: "Changed" } as unknown as Parameters<
        typeof iconNodes
      >[0];
      expect(iconNodes(Changed)).toEqual([]);
      expect(warn).toHaveBeenCalledOnce();
      expect(String(warn.mock.calls[0][0])).toContain("Changed");
    } finally {
      warn.mockRestore();
    }
  });
});

describe("pngScale", () => {
  it("keeps 2× for normal diagrams and caps very large ones near 16.7 M px", () => {
    expect(pngScale(1200, 800)).toBe(2);
    const scale = pngScale(20_000, 6_000);
    expect(20_000 * scale * 6_000 * scale).toBeLessThanOrEqual(MAX_PIXELS);
    expect(20_000 * scale).toBeLessThanOrEqual(16_384);
  });
});
