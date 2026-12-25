import {
  Box,
  Database,
  Globe2,
  Layers3,
  LogOut,
  Network,
  Plug,
  Route,
  Server,
  ShieldCheck,
  Sigma,
  SlidersHorizontal,
  Workflow,
  type LucideIcon,
  type LucideIconNode,
} from "lucide-react";
import { awsIconName, type IconResource } from "../../lib/awsIcons";
import { azureIconName } from "../../lib/azureIcons";
import { googleIconName } from "../../lib/googleIcons";
import { ociIconName } from "../../lib/ociIcons";
import type { Resource } from "../../lib/types";
import type { DeployMark } from "../deploy/useFloci";

/**
 * Icons of the diagram cards, shared by the canvas and the SVG/PNG export so
 * both draw the same shapes. The colors here are the export's, always light so
 * the file fits any document; the canvas takes its own from the theme
 * (`.cat-*` and `.mark-*` in styles.css).
 */
export interface IconSpec {
  /** Stable name, used as the `<symbol>` id in exports. */
  name: string;
  Icon: LucideIcon;
  /**
   * Official icon of the cloud, drawn instead of `Icon` and never recolored: a URL in
   * the canvas, the SVG itself in exports.
   */
  image?: string;
  color: string;
  background: string;
}

const icons: Record<string, [string, LucideIcon]> = {
  network: ["network", Network],
  compute: ["server", Server],
  security: ["shield-check", ShieldCheck],
  database: ["database", Database],
  storage: ["box", Box],
  loadbalancer: ["workflow", Workflow],
  variable: ["sliders-horizontal", SlidersHorizontal],
  local: ["sigma", Sigma],
  output: ["log-out", LogOut],
  provider: ["plug", Plug],
  other: ["layers-3", Layers3],
};

/** Icon color and background of a resource card, by category. */
const palette: Record<string, { color: string; background: string }> = {
  security: { color: "#789080", background: "#edf4ee" },
  database: { color: "#8e7ba8", background: "#f2edf7" },
  storage: { color: "#6e9a82", background: "#eaf4ef" },
  network: { color: "#6a93b4", background: "#eaf2f8" },
  loadbalancer: { color: "#6a93b4", background: "#eaf2f8" },
  variable: { color: "#6b7f94", background: "#f1f3f6" },
  local: { color: "#6b7f94", background: "#f1f3f6" },
  output: { color: "#5f8f86", background: "#eef6f4" },
  provider: { color: "#94708f", background: "#f6f0f6" },
};
const defaultColors = { color: "#a8784e", background: "#fbf2e9" };

/** VPC and subnet headings use their own icon color, without background. */
export const scopeIconColor = { vpc: "#7c9fb8", subnet: "#81a494" };

export function iconFor(
  resource: IconResource & Pick<Resource, "category">,
  images: Record<string, string> = {},
): IconSpec {
  const official =
    awsIconName(resource) ??
    ociIconName(resource.type) ??
    azureIconName(resource.type) ??
    googleIconName(resource.type);
  const image = official ? images[official] : undefined;
  const [name, Icon] =
    resource.type === "aws_internet_gateway"
      ? ["globe-2", Globe2]
      : resource.type.includes("route")
        ? ["route", Route]
        : (icons[resource.category] ?? icons.other);
  return {
    name: image
      ? `${resource.type.split("_", 1)[0]}-${official}`
      : (name as string),
    Icon: Icon as LucideIcon,
    image,
    ...(palette[resource.category] ?? defaultColors),
  };
}

/** Emulator marks: text, and the colors of the export. */
export const markStyle: Record<
  DeployMark,
  { label: string; color: string; background: string; border: string }
> = {
  create: {
    label: "+ crear",
    color: "#2f7a57",
    background: "#effaf3",
    border: "#9fd3b7",
  },
  update: {
    label: "~ actualizar",
    color: "#8a6420",
    background: "#fdf5e6",
    border: "#ecd3a3",
  },
  replace: {
    label: "± reemplazar",
    color: "#8b4f86",
    background: "#f8eef7",
    border: "#e0bfdc",
  },
  delete: {
    label: "− eliminar",
    color: "#a3473d",
    background: "#fbefed",
    border: "#e8c3be",
  },
  deployed: {
    label: "✓ desplegado",
    color: "#2f7a57",
    background: "#e8f5ee",
    border: "#c4e3d2",
  },
};

/**
 * The shapes of a Lucide icon. lucide-react keeps them on the element its
 * component renders; reading them there avoids a second icon package.
 */
export function iconNodes(Icon: LucideIcon): LucideIconNode[] {
  const render = (
    Icon as unknown as {
      render?: (
        props: object,
        ref: null,
      ) => { props?: { icon?: { node?: LucideIconNode[] } } };
    }
  ).render;
  const nodes = render?.({}, null)?.props?.icon?.node ?? [];
  // Lucide's internals are not a public API: if they change, exports lose
  // their icons; say so instead of failing silently.
  if (!nodes.length)
    console.warn(
      `No se pudieron leer las formas del icono ${Icon.displayName ?? ""}: la exportación lo dibujará vacío.`,
    );
  return nodes;
}

const attribute = (name: string, value: unknown) =>
  `${name}="${escapeXml(String(value))}"`;

function shape([tag, attributes, children]: LucideIconNode): string {
  // Only drawing elements; nothing that could run or load anything.
  if (!/^(path|circle|rect|line|polyline|polygon|ellipse|g)$/.test(tag))
    return "";
  const attrs = Object.entries(attributes)
    .filter(([name]) => name !== "key" && /^[a-zA-Z-]+$/.test(name))
    .filter(([name]) => !/^on/i.test(name))
    .map(([name, value]) => attribute(name, value))
    .join(" ");
  const inner = (children ?? []).map(shape).join("");
  return `<${tag} ${attrs}>${inner}</${tag}>`;
}

/**
 * The same drawing with names of its own. AWS calls the gradient of every icon
 * `linearGradient-1` and Google the colors of each one `cls-1`: together in
 * one file, all would take those of a single icon.
 */
const withOwnNames = (svg: string, name: string) =>
  svg
    .replace(/(\sid=")([^"]+")/g, `$1${name}-$2`)
    .replace(/(url\(#|href="#)/g, `$1${name}-`)
    .replace(/(\sclass=")([^"]+)/g, (_, start: string, classes: string) =>
      [start, classes.trim().replace(/(^|\s+)(?=\S)/g, `$1${name}-`)].join(""),
    )
    .replace(/<style[\s\S]*?<\/style>/g, (style) =>
      style.replace(/\.(?=[A-Za-z_])/g, `.${name}-`),
    );

/**
 * A `<symbol>` with the icon: the official SVG, or the shapes drawn with
 * `currentColor`, like the canvas.
 */
export function iconSymbol({
  name,
  Icon,
  image,
}: Pick<IconSpec, "name" | "Icon" | "image">): string {
  if (image) {
    // As drawings and not as a picture, which some editors do not show.
    const viewBox = /viewBox="([\d. ]+)"/.exec(image)?.[1] ?? "0 0 64 64";
    return (
      `<symbol id="icon-${escapeXml(name)}" viewBox="${viewBox}">` +
      withOwnNames(
        image.slice(Math.max(0, image.indexOf("<svg"))),
        escapeXml(name),
      ) +
      `</symbol>`
    );
  }
  return (
    `<symbol id="icon-${escapeXml(name)}" viewBox="0 0 24 24" fill="none" ` +
    `stroke="currentColor" stroke-width="1.65" stroke-linecap="round" ` +
    `stroke-linejoin="round">${iconNodes(Icon).map(shape).join("")}</symbol>`
  );
}

/**
 * Characters XML 1.0 forbids even as references: C0 controls other than
 * tab, line feed and carriage return, and U+FFFE/U+FFFF. (Lone surrogates
 * become U+FFFD when the Blob encodes the file as UTF-8.)
 */
// eslint-disable-next-line no-control-regex -- matching them is the point
const NOT_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;

/**
 * Escapes text and attribute values for XML: `< > & " '`. A character XML
 * cannot hold (a control character pasted into a value) becomes U+FFFD, so
 * the file still opens.
 */
export function escapeXml(text: string): string {
  return text
    .replace(NOT_XML, "\uFFFD")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
