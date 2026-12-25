export type Mode = "demo" | "local";
export type Category =
  | "network"
  | "compute"
  | "security"
  | "storage"
  | "database"
  | "loadbalancer"
  | "variable"
  | "local"
  | "output"
  | "provider"
  | "other";
/** The HCL block a declaration comes from; locals give one per key. */
export type BlockKind =
  "resource" | "data" | "module" | "variable" | "local" | "output" | "provider";
export interface SourceFile {
  path: string;
  content: string;
  revision: string;
}
export interface Property {
  name: string;
  expression: string;
  value?: string | number | boolean;
  kind: "literal" | "expression";
  editable: boolean;
  line: number;
  /** Why the inspector cannot edit it (set for every read-only property). */
  readOnlyReason?: string;
}
export interface Resource {
  id: string;
  block: BlockKind;
  type: string;
  name: string;
  file: string;
  line: number;
  /** Last line of the block (or of the attribute, for a local value). */
  endLine?: number;
  category: Category;
  label: string;
  properties: Property[];
  dependsOn: string[];
  parentId?: string;
}
export interface ResourceEdge {
  id: string;
  source: string;
  target: string;
  kind: "reference" | "dependency";
  label: string;
}
export interface Diagnostic {
  severity: "error" | "warning";
  message: string;
  file: string;
  line: number;
}
export interface Finding {
  id: string;
  severity: "warning" | "info";
  resourceId: string;
  title: string;
  detail: string;
  file: string;
  line: number;
  /** ID of the practice that explains the same problem. */
  practice?: string;
}
/** Result of a good practice that applies to the project. */
export interface Practice {
  id: string;
  /** "unknown": the code alone does not tell. It never counts as met. */
  status: "ok" | "improve" | "unknown";
  /** Where to look; empty when met or when nothing is written yet. */
  targets: { resourceId?: string; file: string; line: number }[];
}
export interface Project {
  id: string;
  instanceId: string;
  sequence: number;
  name: string;
  mode: Mode;
  path: string;
  revision: string;
  files: SourceFile[];
  resources: Resource[];
  edges: ResourceEdge[];
  diagnostics: Diagnostic[];
  findings: Finding[];
  practices: Practice[];
  valid: boolean;
}
export interface Session {
  token: string;
  instanceId: string;
  root: string;
  mode: Mode;
  version: string;
}
export interface Directory {
  path: string;
  parent: string;
  root: string;
  entries: { name: string; path: string; hasTerraform: boolean }[];
}
export interface Draft {
  projectId: string;
  content: string;
  baseRevision: string;
  /** Text of the file at `baseRevision`, for comparing and rebasing. */
  baseContent: string;
}

export function normalizeProject(project: Project): Project {
  return {
    ...project,
    files: project.files ?? [],
    resources: (project.resources ?? []).map((r) => ({
      ...r,
      block: r.block ?? "resource",
      properties: r.properties ?? [],
      dependsOn: r.dependsOn ?? [],
    })),
    edges: project.edges ?? [],
    diagnostics: project.diagnostics ?? [],
    findings: project.findings ?? [],
    practices: project.practices ?? [],
  };
}

/** One argument of a resource created from the diagram: a literal or an expression. */
export type NewAttribute =
  | { name: string; value: string | number | boolean }
  | { name: string; expression: string };
export interface NewBlock {
  type: string;
  attributes: NewAttribute[];
  /** Nested blocks, written after the attributes. */
  blocks?: NewBlock[];
}
export interface NewResource extends NewBlock {
  name: string;
}

/** Analysis of unsaved drafts layered over the saved project (no disk write). */
export interface Preview {
  projectId: string;
  revision: string;
  resources: Resource[];
  edges: ResourceEdge[];
  diagnostics: Diagnostic[];
  findings: Finding[];
  practices: Practice[];
  valid: boolean;
}

export type DeployAction = "create" | "update" | "delete" | "replace";
export type EmulatorId = "floci" | "aws";
export interface EmulatorInfo {
  id: EmulatorId;
  name: string;
  endpoint: string;
  experimental: boolean;
  canStart: boolean;
}
export interface FlociJob {
  id: string;
  action: "start" | "plan" | "apply" | "destroy" | "refresh";
  emulator: EmulatorId;
  projectId: string;
  state: "running" | "succeeded" | "failed" | "canceled";
  error?: string;
  log: string[];
  started: string;
  finished?: string;
}
export interface FlociPlan {
  projectId: string;
  changes: Record<string, DeployAction>;
  counts: Partial<Record<DeployAction, number>>;
  createdAt: string;
  stale: boolean;
}
export interface FlociStatus {
  /** Selected local emulator; plans and state are kept per emulator. */
  emulator: EmulatorId;
  emulators: EmulatorInfo[];
  endpoint: string;
  /** Emulators the open project needs, one per cloud. Only with Floci. */
  clouds: { id: string; name: string; endpoint: string; reachable: boolean }[];
  /** Terraform runs in a container without internet. */
  isolated: boolean;
  /** Why the project cannot run on this emulator. */
  blocked?: string;
  reachable: boolean;
  terraform: string;
  terraformVersion: string;
  canStart: boolean;
  job?: FlociJob;
  plan?: FlociPlan;
  deployed: string[];
  variables: FlociVariable[];
}
export interface FlociVariable {
  name: string;
  description?: string;
  required: boolean;
  provided: boolean;
  /** Value that exists in the emulator, such as its compartment. */
  suggestion?: string;
}
