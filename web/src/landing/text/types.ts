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
    "home" | "content" | "features" | "architectures" | "download",
    string
  >;
  skip: string;
  theme: { light: string; dark: string };
  header: Record<
    | "brand"
    | "navigation"
    | "features"
    | "architectures"
    | "download"
    | "documentation",
    string
  >;
  hero: {
    title: string;
    description: string;
    demo: string;
    download: string;
    note: string;
  };
  /** The project under the title, half code and half diagram. */
  curtain: Record<
    "region" | "clouds" | "code" | "diagram" | "handle",
    string
  > & {
    /** Where the curtain is, for who cannot see it. */
    position: (code: number) => string;
  };
  features: {
    title: string;
    edit: Item & { sample: string };
    suggest: Item & { sample: string };
    explain: Item & { sample: string };
    emulator: Omit<Item, "text"> & {
      text: (links: { floci: ReactNode; emulator: ReactNode }) => ReactNode;
      sample: string;
    };
    practices: Item & {
      todo: string;
      done: string;
      /** From the Analysis tab: what to improve, and what is already right. */
      todos: { text: string; area: string }[];
      dones: string[];
    };
    create: Item;
  };
  architectures: {
    title: string;
    intro: string;
    /** For whoever has never written Terraform: the lesson of the demo. */
    lesson: { question: string; link: string };
    single: string;
    multi: string;
    region: string;
    scrollHint: string;
    use: string;
    mind: string;
    open: string;
    note: string;
    groups: Record<GroupLabel, string>;
    items: Record<ArchitectureId, ArchitectureText>;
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
    sample: string;
    all: string;
  };
  footer: Record<
    | "visits"
    | "project"
    | "limits"
    | "roadmap"
    | "licenses"
    | "awsIcons"
    | "azureIcons"
    | "googleIcons"
    | "ociIcons"
    | "systemLogos"
    | "fonts",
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
