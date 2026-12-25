import type { ReactNode } from "react";
import type { System } from "../SystemLogo";
import type { ArchitectureId, GroupLabel } from "../diagrams";

export type Language = "es" | "en";
type Item = { title: string; text: string };

/** Everything the landing says. Each language has all of it. */
export interface LandingText {
  language: Language;
  /** Addresses are relative: each language lives in its own folder. */
  paths: { demo: string };
  /** The same page in the other language, named in that language. */
  other: { language: Language; label: string; href: string };
  /** The id of each section, which readers see in the address. */
  sections: Record<
    | "home"
    | "content"
    | "example"
    | "how"
    | "architectures"
    | "download"
    | "features",
    string
  >;
  skip: string;
  theme: { light: string; dark: string };
  header: Record<
    | "brand"
    | "navigation"
    | "download"
    | "how"
    | "architectures"
    | "features"
    | "documentation"
    | "source"
    | "license",
    string
  >;
  hero: Record<
    | "title"
    | "description"
    | "demo"
    | "download"
    | "note"
    | "scrollHint"
    | "works",
    string
  >;
  example: Record<
    | "badge"
    | "region"
    | "code"
    | "architecture"
    | "architectureAlt"
    | "caption"
    | "open",
    string
  >;
  how: { title: string; intro: string; steps: Item[] };
  architectures: {
    title: string;
    intro: string;
    single: string;
    multi: string;
    multiNote: string;
    region: string;
    scrollHint: string;
    use: string;
    mind: string;
    open: string;
    note: string;
    groups: Record<GroupLabel, string>;
    items: Record<ArchitectureId, ArchitectureText>;
  };
  deploy: {
    title: string;
    intro: string;
    detail: (links: { floci: ReactNode; emulator: ReactNode }) => ReactNode;
    log: string;
    caption: string;
  };
  download: {
    title: string;
    intro: string;
    current: string;
    link: (system: string) => string;
    /** One detail for each file of the platform, in the same order. */
    platforms: Record<System, { details: string[]; hint: string }>;
    afterTitle: string;
    after: ReactNode[];
    firstRun: ReactNode;
    needsTitle: string;
    needs: {
      demo: { what: string; need: string; link: string };
      edit: { what: string; need: string };
      deploy: { what: string; need: string; link: string };
    };
    all: string;
  };
  features: {
    title: string;
    currentTitle: string;
    current: Item[];
    limits: string;
    plannedTitle: string;
    planned: Item[];
    plannedNote: string;
    roadmap: string;
  };
  closing: Record<"title" | "text" | "demo" | "source", string>;
  footer: Record<
    "visits" | "links" | "awsIcons" | "ociIcons" | "systemLogos" | "fonts",
    string
  >;
}

export interface ArchitectureText {
  name: string;
  /** What it is. It also describes the drawing to who cannot see it. */
  summary: string;
  use: string;
  mind: string;
  /** The name of each piece of its diagram, by id. */
  nodes: Record<string, string>;
  /** What the lines with a label say. */
  links?: Record<string, string>;
}
