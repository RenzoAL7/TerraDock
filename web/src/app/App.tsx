import {
  Fragment,
  type CSSProperties,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ArrowLeftRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CircleHelp,
  Code2,
  Download,
  FileCode2,
  FolderOpen,
  History,
  Layers3,
  LayoutPanelLeft,
  Moon,
  Network,
  PanelLeft,
  Plus,
  Redo2,
  Undo2,
  Rocket,
  Search,
  ShieldCheck,
  Sun,
  TriangleAlert,
  X,
  Ellipsis,
} from "lucide-react";
import { useOtherTabDrafts, useWorkspace } from "./useWorkspace";
import {
  afterFileSave,
  liveFile,
  sameText,
  settledProperties,
  withDraft,
} from "./drafts";
import { useLivePreview } from "./useLivePreview";
import { useDraftRecovery } from "./useDraftRecovery";
import { SaveQueue } from "./saveQueue";
import type { StoredDraft } from "./draftStore";
import { declarationEnd, resourceAtLine } from "./blocks";
import { DeployPanel } from "../features/deploy/DeployPanel";
import { deployMarks, useFloci } from "../features/deploy/useFloci";
import {
  ArchitectureCanvas,
  ResourceIcon,
  type ArrangeChange,
} from "../features/architecture/ArchitectureCanvas";
import type { Arrangement } from "../features/architecture/arrangement";
import { rebase } from "../features/editor/rebase";
import {
  EMPTY,
  keep,
  record,
  redone,
  undone,
  type History as DiagramSteps,
  type Step,
  type TextStep,
} from "./history";
import { AnalysisPanel } from "../features/analysis/AnalysisPanel";
import { CommandPalette } from "../features/command/CommandPalette";
import type { Command } from "../features/command/commands";
import { Explorer } from "../features/explorer/Explorer";
import { LogoMark } from "../landing/LogoMark";
import { Splitter } from "../components/Splitter";
import { MOD, REDO_KEYS } from "../lib/platform";
import { toggleTheme, useTheme } from "./theme";
import {
  insideRoot,
  readRecent,
  withRecent,
  writeRecent,
} from "./recentProjects";
import {
  Inspector,
  parsePropertyInput,
  propertyKey,
  type PropertyDraft,
} from "../features/inspector/Inspector";
import { FolderPicker } from "../features/project/FolderPicker";
import {
  CreateResourceDialog,
  type CreateTarget,
} from "../features/create/CreateResourceDialog";
import type { DiskBasis } from "../features/editor/ConflictDiff";
import { Dialog } from "../components/Dialog";
import { download } from "../lib/download";
import awsIconsLicenseUrl from "../assets/aws/aws-icons-license.txt?url&no-inline";
import azureIconsLicenseUrl from "../assets/azure/azure-icons-license.txt?url&no-inline";
import googleIconsLicenseUrl from "../assets/google/google-cloud-icons-license.txt?url&no-inline";
import ociIconsLicenseUrl from "../assets/oci/oci-icons-license.txt?url&no-inline";
import layoutLicensesUrl from "../features/architecture/layout/layout-licenses.txt?url&no-inline";
import editorLicensesUrl from "../features/editor/editor-licenses.txt?url&no-inline";
import fontLicensesUrl from "../landing/font-licenses.txt?url&no-inline";
import { ApiError, api, errorMessage, liveApi } from "../lib/api";
import type {
  Draft,
  NewResource,
  Project,
  Property,
  Resource,
} from "../lib/types";

const CodeEditor = lazy(() => import("../features/editor/CodeEditor"));
// Only loaded when a file changed on disk under a draft.
const ConflictDiff = lazy(() => import("../features/editor/ConflictDiff"));
type View = "architecture" | "code" | "split" | "analysis" | "deploy";
const AUTOSAVE_KEY = "terradock.autosave";
const AUTOSAVE_DELAY = 600;
/** Percentage of the split view that the diagram takes. */
const SPLIT_KEY = "terradock.split";
const DIAGRAM_SHARE = 56;
const SIDES_KEY = "terradock.sides";
/** The two views with the diagram: alone, or beside the code. */
type Home = Extract<View, "architecture" | "split">;
const HOME_KEY = "terradock.view";
const isWide = () => window.matchMedia("(min-width: 901px)").matches;
/** Where a project opens: the diagram view used last, side by side at first. */
function readHome(): Home {
  if (!isWide()) return "architecture";
  try {
    return localStorage.getItem(HOME_KEY) === "architecture"
      ? "architecture"
      : "split";
  } catch {
    return "split";
  }
}
const swapLabel = "Intercambiar código y diagrama";
const VIEWS = [
  { id: "architecture", label: "Arquitectura", icon: Network },
  { id: "code", label: "Código", icon: Code2 },
  { id: "split", label: "Dividir vista", icon: LayoutPanelLeft },
  { id: "analysis", label: "Análisis", icon: ShieldCheck },
  { id: "deploy", label: "Emulador", icon: Rocket },
] as const;
function readSplit() {
  try {
    const value = Number(localStorage.getItem(SPLIT_KEY));
    return value >= 25 && value <= 75 ? value : DIAGRAM_SHARE;
  } catch {
    return DIAGRAM_SHARE;
  }
}
/** Code on the left and diagram on the right, unless the user swapped them. */
function readCodeFirst() {
  try {
    return localStorage.getItem(SIDES_KEY) !== "diagram-code";
  } catch {
    return true;
  }
}
function readAutosave() {
  try {
    return localStorage.getItem(AUTOSAVE_KEY) !== "off";
  } catch {
    return true;
  }
}
const relativeTime = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
/** "hace 5 minutos", "ayer"… for a past timestamp. */
function ago(timestamp: number) {
  const minutes = Math.round((timestamp - Date.now()) / 60_000);
  if (minutes > -60) return relativeTime.format(Math.min(minutes, 0), "minute");
  const hours = Math.round(minutes / 60);
  if (hours > -24) return relativeTime.format(hours, "hour");
  return relativeTime.format(Math.round(hours / 24), "day");
}
/** The last resource created from the diagram, for the undo notice. */
interface Created {
  id: string;
  path: string;
  projectId: string;
  /** Its step in the history; null for a new file. */
  step: TextStep | null;
}
function without<T>(items: Record<string, T>, key: string) {
  const next = { ...items };
  delete next[key];
  return next;
}

export default function App() {
  const { project, session, error, setError, busy, connected, perform } =
    useWorkspace();
  const [home, setHome] = useState(readHome);
  const [view, setView] = useState<View>(home);
  useEffect(() => {
    if (view !== "architecture" && view !== "split") return;
    setHome(view);
    try {
      localStorage.setItem(HOME_KEY, view);
    } catch {
      /* preference is optional */
    }
  }, [view]);
  const [selected, setSelected] = useState("");
  const [filePath, setFilePath] = useState("main.tf");
  const [line, setLine] = useState(1);
  // Nonces: re-reveal in the editor / re-center in the canvas even when the
  // same resource or line is chosen again.
  const [reveal, setReveal] = useState(0);
  const [focus, setFocus] = useState({ id: "", n: 0 });
  const focusOn = (id: string) => setFocus((f) => ({ id, n: f.n + 1 }));
  const [query, setQuery] = useState("");
  // Side by side, the diagram and the code need the whole width: the explorer
  // starts hidden there, and each layout remembers its own.
  const [sidebars, setSidebars] = useState(() => ({
    split: false,
    other: isWide(),
  }));
  const layout = view === "split" ? "split" : "other";
  const sidebar = sidebars[layout];
  const [folder, setFolder] = useState(false),
    [examples, setExamples] = useState(false),
    [help, setHelp] = useState(false),
    [creating, setCreating] = useState(false),
    [creatingDraft, setCreatingDraft] = useState(false),
    [palette, setPalette] = useState(false);
  const theme = useTheme();
  const themeLabel = theme === "dark" ? "Usar tema claro" : "Usar tema oscuro";
  const [split, setSplit] = useState(readSplit);
  const [codeFirst, setCodeFirst] = useState(readCodeFirst);
  const swapSides = () => {
    setCodeFirst(!codeFirst);
    try {
      localStorage.setItem(
        SIDES_KEY,
        codeFirst ? "diagram-code" : "code-diagram",
      );
    } catch {
      /* preference is optional */
    }
  };
  const [recent, setRecent] = useState(readRecent);
  // The create dialog shows its own failures; the app-wide banner stays free.
  const [createError, setCreateError] = useState("");
  const [created, setCreated] = useState<Created | null>(null);
  // The last resource created here: the diagram places it in free space.
  const [placeId, setPlaceId] = useState("");
  const placed = useCallback(
    (id: string) => setPlaceId((current) => (current === id ? "" : current)),
    [],
  );
  // What was done in the diagram, to undo and redo it.
  const [history, setHistory] = useState<DiagramSteps>(EMPTY);
  const historyRef = useRef(history);
  const changeHistory = useCallback((next: DiagramSteps) => {
    historyRef.current = next;
    setHistory(next);
  }, []);
  const remember = useCallback(
    (step: Step) => changeHistory(record(historyRef.current, step)),
    [changeHistory],
  );
  const restoreArrangement = useRef<((a: Arrangement) => void) | null>(null);
  const arranged = useCallback(
    (change: ArrangeChange) =>
      remember({ kind: "layout", at: Date.now(), ...change }),
    [remember],
  );
  const replaced = useCallback(
    () =>
      changeHistory(keep(historyRef.current, (step) => step.kind === "text")),
    [changeHistory],
  );
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [properties, setProperties] = useState<Record<string, PropertyDraft>>(
    {},
  );
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [cleared, setCleared] = useState("");
  const [autosave, setAutosave] = useState(readAutosave);
  const hasUnsaved =
    Object.keys(drafts).length > 0 || Object.keys(properties).length > 0;
  // Saved files + unsaved drafts, re-analyzed as you type.
  const urgentPreview = useRef(false);
  const live = useLivePreview(project, drafts, 60, urgentPreview);
  const floci = useFloci(project?.id, project?.revision, view === "deploy");
  // Drafts survive closing or reloading the tab (browser profile, 7 days).
  const { files: otherTabs, presence } = useOtherTabDrafts(
    session,
    project,
    drafts,
  );
  const recovery = useDraftRecovery(session, project, drafts, presence);
  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;
  const projectRef = useRef(project);
  projectRef.current = project;
  const applyQueue = useRef(Promise.resolve(""));
  // Our own save reaches this tab over SSE before its HTTP response; until
  // then the draft looks based on an old revision but is not a conflict.
  const [savingPath, setSavingPath] = useState("");
  // The save in flight, for actions that must run after it lands.
  const inFlight = useRef<{ path: string; done: Promise<void> } | null>(null);
  // One save at a time; one asked for meanwhile waits instead of vanishing.
  const [waitingSaves, setWaitingSaves] = useState<readonly string[]>([]);
  const [saveQueue] = useState(() => new SaveQueue(setWaitingSaves));

  const writeDraft = useCallback(
    async (path: string) => {
      const current = projectRef.current;
      const captured = draftsRef.current[path];
      const file = current?.files.find((f) => f.path === path);
      if (!current || !captured || !file) return;
      if (
        captured.projectId !== current.id ||
        captured.baseRevision !== file.revision
      )
        return;
      setSavingPath(path);
      let finish = () => {};
      inFlight.current = {
        path,
        done: new Promise<void>((resolve) => (finish = resolve)),
      };
      try {
        const next = await perform(() =>
          api.save(
            captured.projectId,
            path,
            captured.content,
            captured.baseRevision,
          ),
        );
        if (next) {
          // A save queued behind this one runs before React renders again:
          // update the refs now so it reads the saved revision, not the
          // previous one (which would skip it or report a false conflict).
          draftsRef.current = afterFileSave(
            draftsRef.current,
            path,
            captured,
            next,
          );
          projectRef.current = next;
          setDrafts(draftsRef.current);
        }
      } finally {
        finish();
        inFlight.current = null;
        setSavingPath("");
      }
    },
    [perform],
  );
  const saveDraft = useCallback(
    (path: string) => saveQueue.request(path, () => writeDraft(path)),
    [saveQueue, writeDraft],
  );

  // Graph → code: apply an inspector value to the file draft immediately.
  const applyProperty = useCallback(
    (target: Resource, property: Property, text: string) => {
      const job = applyQueue.current.then(async () => {
        let value: string | number | boolean;
        try {
          value = parsePropertyInput(property, text);
        } catch (reason) {
          return errorMessage(reason);
        }
        for (let attempt = 0; attempt < 2; attempt++) {
          // Read the file on every attempt: a save or reload that landed
          // during the previous request changes its revision or its text.
          const before = liveFile(
            projectRef.current,
            draftsRef.current,
            target.file,
          );
          if (!before) return "El archivo ya no está disponible.";
          try {
            const result = await liveApi.editDraft(
              before.projectId,
              target.file,
              before.content,
              target.id,
              property.name,
              value,
            );
            const now = liveFile(
              projectRef.current,
              draftsRef.current,
              target.file,
            );
            // Typing in the editor during the request: retry on fresh text.
            if (!sameText(before, now)) continue;
            const next = withDraft(
              draftsRef.current,
              target.file,
              result.content,
              now.file,
              now.projectId,
            );
            draftsRef.current = next;
            urgentPreview.current = true;
            setDrafts(next);
            remember({
              kind: "text",
              label: `cambiar ${property.name}`,
              key: `${target.id}:${property.name}`,
              at: Date.now(),
              path: target.file,
              before: before.content,
              after: result.content,
            });
            return "";
          } catch (reason) {
            return errorMessage(reason);
          }
        }
        return "El código cambió mientras se aplicaba. Vuelve a intentarlo.";
      });
      applyQueue.current = job.catch(() => "");
      return job;
    },
    [remember],
  );

  // Diagram → code: append a new resource to the file draft, like an
  // inspector edit. The draft reaches disk through autosave or a save, with
  // the usual revision check.
  const createDraft = useCallback(
    (path: string, spec: NewResource) => {
      const job = applyQueue.current.then(async () => {
        for (let attempt = 0; attempt < 2; attempt++) {
          // Read the file on every attempt: our own autosave may land during
          // the request, clearing the draft and advancing the revision.
          const before = liveFile(projectRef.current, draftsRef.current, path);
          if (!before) return { error: "El archivo ya no está disponible." };
          try {
            const result = await liveApi.resourceDraft(
              before.projectId,
              path,
              before.content,
              before.baseRevision,
              spec,
            );
            const now = liveFile(projectRef.current, draftsRef.current, path);
            // Typing in the editor during the request: retry on fresh text.
            if (!sameText(before, now)) continue;
            const next = withDraft(
              draftsRef.current,
              path,
              result.content,
              now.file,
              now.projectId,
            );
            draftsRef.current = next;
            urgentPreview.current = true;
            setDrafts(next);
            const id = `${spec.type}.${spec.name}`;
            const step: TextStep = {
              kind: "text",
              label: `crear ${id}`,
              at: Date.now(),
              path,
              before: before.content,
              after: result.content,
              created: id,
            };
            remember(step);
            return {
              error: "",
              line: result.line,
              created: { id, path, projectId: now.projectId, step },
            };
          } catch (reason) {
            // The revision we sent went stale because a save landed meanwhile:
            // the next attempt sends the new one.
            const now = liveFile(projectRef.current, draftsRef.current, path);
            if (
              reason instanceof ApiError &&
              reason.code === "revision_conflict" &&
              now &&
              now.baseRevision !== before.baseRevision
            )
              continue;
            return { error: errorMessage(reason) };
          }
        }
        return {
          error:
            "El código cambió mientras se creaba el recurso. Vuelve a intentarlo.",
        };
      });
      applyQueue.current = job.then(
        () => "",
        () => "",
      );
      return job;
    },
    [remember],
  );

  // Undo and redo of a change in the text. If the file changed since, only
  // that change is taken out of it (or put back), like a merge.
  const replaceText = useCallback(
    (path: string, from: string, to: string): Promise<string> => {
      const job = applyQueue.current.then(async () => {
        // An autosave may be in flight: go on top of what it writes, or it
        // would land later and bring back what was undone.
        for (
          let save = inFlight.current;
          save?.path === path;
          save = inFlight.current
        )
          await save.done;
        const now = liveFile(projectRef.current, draftsRef.current, path);
        if (!now) return `${path} ya no está disponible.`;
        const merged = rebase(from, to, now.content);
        if (!merged.clean)
          return `Esa parte de ${path} cambió después. Corrígela en el código.`;
        const next = withDraft(
          draftsRef.current,
          path,
          merged.text,
          now.file,
          now.projectId,
        );
        draftsRef.current = next;
        urgentPreview.current = true;
        setDrafts(next);
        return "";
      });
      applyQueue.current = job.catch(() => "");
      return job;
    },
    [],
  );
  const applyStep = useCallback(
    (step: Step, back: boolean) => {
      const [from, to] = back
        ? [step.after, step.before]
        : [step.before, step.after];
      changeHistory((back ? undone : redone)(historyRef.current, step));
      if (step.kind === "layout") {
        restoreArrangement.current?.(to as Arrangement);
        return;
      }
      if (back && step.created) {
        setCreated(null);
        setSelected((id) => (id === step.created ? "" : id));
      }
      void replaceText(step.path, from as string, to as string).then(
        (message) => {
          if (!message) return;
          setError(message);
          // It can no longer be done or undone: the others still can.
          changeHistory(keep(historyRef.current, (s) => s !== step));
        },
      );
    },
    [changeHistory, replaceText, setError],
  );
  const undo = useCallback(() => {
    const step = historyRef.current.past.at(-1);
    if (step) applyStep(step, true);
  }, [applyStep]);
  const redo = useCallback(() => {
    const step = historyRef.current.future[0];
    if (step) applyStep(step, false);
  }, [applyStep]);

  // A created resource is centered once the live view includes it, after the
  // canvas has fitted the split view it may have just switched to.
  const pendingFocus = useRef("");
  useEffect(() => {
    const id = pendingFocus.current;
    if (!id || !live?.resources.some((r) => r.id === id)) return;
    const timer = window.setTimeout(() => {
      pendingFocus.current = "";
      setFocus((f) => ({ id, n: f.n + 1 }));
    }, 220);
    return () => clearTimeout(timer);
  }, [live]);

  // Inspector text is dropped once the live view reflects it.
  useEffect(() => {
    if (!project || !live || live.pending) return;
    setProperties((current) =>
      settledProperties(current, live.resources, project.id),
    );
  }, [project, live]);

  // Code → disk: autosave valid drafts shortly after typing stops.
  const autosaveTarget =
    autosave && project && live && live.live && live.valid && !live.pending
      ? Object.entries(drafts).find(
          ([path, d]) =>
            d.projectId === project.id &&
            project.files.find((f) => f.path === path)?.revision ===
              d.baseRevision,
        )?.[0]
      : undefined;
  useEffect(() => {
    if (!autosaveTarget || busy || !connected) return;
    const timer = window.setTimeout(
      () => void saveDraft(autosaveTarget),
      AUTOSAVE_DELAY,
    );
    return () => clearTimeout(timer);
  }, [autosaveTarget, drafts, busy, connected, saveDraft]);
  const toggleAutosave = () =>
    setAutosave((current) => {
      try {
        localStorage.setItem(AUTOSAVE_KEY, current ? "off" : "on");
      } catch {
        /* preference is optional */
      }
      return !current;
    });
  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      if (hasUnsaved) e.preventDefault();
    };
    window.addEventListener("beforeunload", before);
    return () => window.removeEventListener("beforeunload", before);
  }, [hasUnsaved]);
  const ready = !!project && !!session && !!live;
  useEffect(() => {
    if (!ready) return;
    const key = (e: KeyboardEvent) => {
      // A dialog keeps the keyboard to itself.
      if (document.querySelector("dialog[open]")) return;
      if (
        (e.metaKey || e.ctrlKey) &&
        !e.altKey &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        e.stopPropagation();
        setPalette(true);
        return;
      }
      const target = e.target as HTMLElement;
      // Text fields and the code editor have their own undo.
      if (
        target.closest(
          "input, textarea, select, [contenteditable], .monaco-editor",
        )
      )
        return;
      const letter = e.key.toLowerCase();
      if (
        (e.metaKey || e.ctrlKey) &&
        !e.altKey &&
        (letter === "z" || letter === "y")
      ) {
        if (view !== "architecture" && view !== "split") return;
        e.preventDefault();
        if (letter === "y" || e.shiftKey) redo();
        else undo();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const next = VIEWS[Number(e.key) - 1];
      if (next) setView(next.id);
      else if (e.key.toLowerCase() === "n") {
        setCreateError("");
        setCreating(true);
      } else if (e.key === "?") {
        setCleared("");
        setHelp(true);
      } else return;
      e.preventDefault();
    };
    // Capture: the code editor would otherwise take ⌘/Ctrl + K for itself.
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [ready, view, undo, redo]);
  // Local folders opened here, whatever opened them, are offered again later.
  const localPath = project?.mode === "local" ? project.path : "";
  const localName = project?.name ?? "";
  useEffect(() => {
    if (!localPath) return;
    setRecent((current) => {
      const next = withRecent(current, { name: localName, path: localPath });
      writeRecent(next);
      return next;
    });
  }, [localPath, localName]);
  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_KEY, String(split));
    } catch {
      /* preference is optional */
    }
  }, [split]);

  if (!project || !session || !live)
    return (
      <div className="startup" aria-busy={!error}>
        <LogoMark size={56} />
        <h1>TerraDock</h1>
        <p role={error ? "alert" : "status"}>
          {error || "Abriendo tu proyecto…"}
        </p>
        {error && (
          <button
            className="button-primary"
            onClick={() => window.location.reload()}
          >
            Reintentar conexión
          </button>
        )}
      </div>
    );
  const resource = live.resources.find((r) => r.id === selected);
  const file =
    project.files.find((f) => f.path === filePath) ?? project.files[0];
  const draft = file && drafts[file.path];
  const projectConflict = !!draft && draft.projectId !== project.id;
  // The file changed on disk under the draft: compare instead of editing.
  const revisionConflict =
    !!draft &&
    !projectConflict &&
    draft.baseRevision !== file.revision &&
    savingPath !== file.path;
  const conflict = projectConflict || revisionConflict;
  const orphanDrafts = Object.entries(drafts).filter(
    ([path, d]) =>
      d.projectId !== project.id || !project.files.some((f) => f.path === path),
  );
  const staleProperties = Object.entries(properties).some(
    ([key, p]) =>
      p.projectId !== project.id ||
      !live.resources.some((r) =>
        r.properties.some(
          (prop) => prop.editable && propertyKey(r, prop) === key,
        ),
      ),
  );
  const issues = live.diagnostics.length + live.findings.length;
  const marks = deployMarks(
    floci.status,
    { projectId: project.id, revision: project.revision },
    floci.read,
    live.resources,
  );
  const editorContent = file ? (draft?.content ?? file.content) : "";
  // Listed so their warning is visible; their content is not interpreted.
  const readOnlyFile = !!file && file.path.endsWith(".tf.json");
  const linked =
    resource && file && resource.file === file.path
      ? { start: resource.line, end: declarationEnd(resource, editorContent) }
      : null;
  const conflictCount = Object.entries(drafts).filter(([path, d]) => {
    const f = project.files.find((x) => x.path === path);
    return f && d.projectId === project.id && d.baseRevision !== f.revision;
  }).length;
  const syncNote = conflictCount
    ? "Conflicto: el archivo cambió fuera de TerraDock."
    : !live.valid && live.live
      ? "HCL con errores: el diagrama espera una versión válida."
      : live.pending
        ? "Actualizando diagrama…"
        : hasUnsaved
          ? autosave
            ? "Cambios en vivo · se guardan automáticamente"
            : "Cambios en vivo · ⌘/Ctrl + S para guardar"
          : "Sincronizado con el archivo";
  const selectResource = (id: string, fromCanvas = false) => {
    setSelected(id);
    if (!fromCanvas) focusOn(id);
    const target = live.resources.find((r) => r.id === id);
    // Graph → code: in split view, follow the selected node in the editor.
    if (target && view === "split") {
      setFilePath(target.file);
      setLine(target.line);
      setReveal((n) => n + 1);
    }
  };
  const code = (path: string, targetLine = 1) => {
    setFilePath(path);
    setLine(targetLine);
    setReveal((n) => n + 1);
    setView("code");
  };
  const restoreDraft = (entry: StoredDraft) => {
    const restored = recovery.restore(entry);
    if (!restored) return;
    const next = { ...draftsRef.current, [entry.file]: restored };
    draftsRef.current = next;
    urgentPreview.current = true;
    setDrafts(next);
    code(entry.file);
  };
  const discardDraft = (path: string) => {
    const next = without(draftsRef.current, path);
    draftsRef.current = next;
    setDrafts(next);
    // Inspector text for this file belonged to the discarded draft.
    const inFile = new Set(
      live.resources.filter((r) => r.file === path).map((r) => r.id),
    );
    setProperties((current) =>
      Object.fromEntries(
        Object.entries(current).filter(
          ([key]) => !inFile.has(key.split(":")[0]),
        ),
      ),
    );
  };
  /**
   * Put a draft on top of the disk version it was resolved against, and
   * optionally save it. If the file changed again since (`basis` is older
   * than the file), the draft stays in conflict with the newer version.
   */
  const rebaseDraft = (
    path: string,
    content: string,
    save: boolean,
    basis: DiskBasis,
  ) => {
    if (!project.files.some((f) => f.path === path)) return;
    const next = { ...draftsRef.current };
    if (content === basis.content) delete next[path];
    else
      next[path] = {
        projectId: project.id,
        content,
        baseRevision: basis.revision,
        baseContent: basis.content,
      };
    draftsRef.current = next;
    urgentPreview.current = true;
    setDrafts(next);
    if (save && next[path]) void saveDraft(path);
  };
  /** Select the new node and show its block next to the diagram. */
  const showCreated = (id: string, path: string, targetLine: number) => {
    setSelected(id);
    setPlaceId(id);
    pendingFocus.current = id;
    // Stop waiting if it never shows up (an error elsewhere in the file).
    window.setTimeout(() => {
      if (pendingFocus.current === id) pendingFocus.current = "";
    }, 5_000);
    setFilePath(path);
    setLine(targetLine);
    setReveal((n) => n + 1);
    if (view !== "split") setView("split");
  };
  const createResource = async (request: {
    resource: NewResource;
    path: string;
    newFile: boolean;
  }) => {
    const id = `${request.resource.type}.${request.resource.name}`;
    setCreateError("");
    if (request.newFile) {
      const next = await perform(
        () =>
          api.createResourceFile(project.id, request.path, request.resource),
        setCreateError,
      );
      if (!next) return;
      setCreating(false);
      setCreated({ id, path: request.path, projectId: next.id, step: null });
      remember({
        kind: "text",
        label: `crear ${id}`,
        at: Date.now(),
        path: request.path,
        before: "",
        after:
          next.files.find((file) => file.path === request.path)?.content ?? "",
        created: id,
      });
      showCreated(id, request.path, 1);
      return;
    }
    setCreatingDraft(true);
    try {
      const result = await createDraft(request.path, request.resource);
      if (result.error || !result.created) {
        setCreateError(result.error);
        return;
      }
      setCreating(false);
      setCreated(result.created);
      showCreated(id, request.path, result.line);
    } finally {
      setCreatingDraft(false);
    }
  };
  // A file can receive a new resource unless its draft is in conflict.
  const createTargets: CreateTarget[] = project.files
    .filter((f) => f.path.endsWith(".tf"))
    .map((f) => {
      const d = drafts[f.path];
      return {
        path: f.path,
        blocked: !d
          ? undefined
          : d.projectId !== project.id
            ? "borrador de otro proyecto"
            : d.baseRevision !== f.revision && savingPath !== f.path
              ? "en conflicto con el disco"
              : undefined,
      };
    });
  const switchWorkspace = (action: () => void) => {
    if (hasUnsaved) setPending(() => action);
    else action();
  };
  const adopt = (next: Project) => {
    changeHistory(EMPTY);
    setCreated(null);
    setPlaceId("");
    setDrafts({});
    setProperties({});
    setSelected("");
    setFilePath(
      next.files.find((f) => f.path === "main.tf")?.path ??
        next.files[0]?.path ??
        "",
    );
    setQuery("");
    setView(home);
  };
  const openFolder = async (path: string) => {
    const next = await perform(() => api.open(path));
    if (!next) {
      // Moved or deleted: stop offering it.
      setRecent((current) => {
        const kept = current.filter((r) => r.path !== path);
        writeRecent(kept);
        return kept;
      });
      return;
    }
    adopt(next);
    setFolder(false);
  };
  /** Show a resource on the diagram, from wherever the user is. */
  const openResource = (id: string) => {
    selectResource(id);
    if (view !== "architecture" && view !== "split") setView(home);
  };
  const startCreate = () => {
    setCreateError("");
    setCreating(true);
  };
  const openHelp = () => {
    setCleared("");
    setHelp(true);
  };
  const reachable = recent.filter(
    (r) => insideRoot(r.path, session.root) && r.path !== localPath,
  );
  const template = async (name: string) => {
    const next = await perform(() => api.demo(name));
    if (next) {
      adopt(next);
      setExamples(false);
    }
  };
  const canvasShown = view === "architecture" || view === "split";
  // Built only while the palette is open.
  const commands = (): Command[] => [
    ...VIEWS.map((v, i) => ({
      id: `view-${v.id}`,
      group: "Acciones" as const,
      label: `Ir a ${v.label}`,
      shortcut: String(i + 1),
      icon: <v.icon size={16} />,
      run: () => setView(v.id),
    })),
    {
      id: "create",
      group: "Acciones",
      label: "Crear recurso",
      keywords: "nuevo añadir agregar",
      shortcut: "N",
      icon: <Plus size={16} />,
      run: startCreate,
    },
    ...(canvasShown && history.past.length
      ? [
          {
            id: "undo",
            group: "Acciones" as const,
            label: `Deshacer: ${history.past.at(-1)!.label}`,
            shortcut: `${MOD} Z`,
            icon: <Undo2 size={16} />,
            run: undo,
          },
        ]
      : []),
    ...(canvasShown && history.future.length
      ? [
          {
            id: "redo",
            group: "Acciones" as const,
            label: `Rehacer: ${history.future[0].label}`,
            shortcut: REDO_KEYS,
            icon: <Redo2 size={16} />,
            run: redo,
          },
        ]
      : []),
    {
      id: "open",
      group: "Acciones",
      label: "Abrir carpeta",
      keywords: "proyecto",
      icon: <FolderOpen size={16} />,
      run: () => switchWorkspace(() => setFolder(true)),
    },
    {
      id: "examples",
      group: "Acciones",
      label: "Ver ejemplos",
      icon: <BookOpen size={16} />,
      run: () => setExamples(true),
    },
    ...(view === "split"
      ? [
          {
            id: "swap-sides",
            group: "Acciones" as const,
            label: swapLabel,
            keywords: "lados izquierda derecha mover",
            icon: <ArrowLeftRight size={16} />,
            run: swapSides,
          },
        ]
      : []),
    {
      id: "theme",
      group: "Acciones",
      label: themeLabel,
      keywords: "apariencia color modo",
      icon: theme === "dark" ? <Sun size={16} /> : <Moon size={16} />,
      run: toggleTheme,
    },
    {
      id: "help",
      group: "Acciones",
      label: "Ayuda y atajos",
      shortcut: "?",
      icon: <CircleHelp size={16} />,
      run: openHelp,
    },
    ...reachable.map((r) => ({
      id: `recent-${r.path}`,
      group: "Recientes" as const,
      label: r.name,
      detail: r.path,
      icon: <FolderOpen size={16} />,
      run: () => switchWorkspace(() => void openFolder(r.path)),
    })),
    ...project.files.map((f) => ({
      id: `file-${f.path}`,
      group: "Archivos" as const,
      label: f.path,
      icon: <FileCode2 size={16} />,
      run: () => code(f.path),
    })),
    ...live.resources.map((r) => ({
      id: `resource-${r.id}`,
      group: "Recursos" as const,
      label: r.label || r.name,
      detail: r.id,
      icon: (
        <span className={`cat-${r.category}`}>
          <ResourceIcon resource={r} size={16} />
        </span>
      ),
      run: () => openResource(r.id),
    })),
  ];
  const saveFile = () => {
    if (file && draft && !conflict) void saveDraft(file.path);
  };
  const editor = (
    <div className="editor-pane">
      <div className="file-tabs">
        {project.files.map((f) => (
          <button
            key={f.path}
            className={file?.path === f.path ? "active" : ""}
            onClick={() => {
              setFilePath(f.path);
              setLine(1);
            }}
          >
            <FileCode2 size={14} />
            {f.path}
            {drafts[f.path] && <i className="draft-dot" />}
          </button>
        ))}
      </div>
      {file ? (
        <>
          <div className="editor-toolbar">
            <span className={`sync-state ${draft ? "is-draft" : ""}`}>
              <i />
              {readOnlyFile
                ? "Solo lectura · TerraDock no interpreta .tf.json"
                : waitingSaves.includes(file.path)
                  ? "Guardado pendiente · espera a que termine otro guardado"
                  : draft
                    ? autosave && !conflict
                      ? live.valid
                        ? "En vivo · guardando automáticamente"
                        : "En vivo · autoguardado en pausa (HCL con errores)"
                      : "En vivo · sin guardar"
                    : "Archivo sincronizado"}
            </span>
            <div>
              <button
                aria-label="Descargar archivo"
                title="Descargar archivo"
                onClick={() =>
                  download(file.path, draft?.content ?? file.content)
                }
              >
                <Download size={15} />
              </button>
              {draft && (
                <button onClick={() => discardDraft(file.path)}>
                  Descartar borrador
                </button>
              )}
              <label className="autosave-toggle">
                <input
                  type="checkbox"
                  checked={autosave}
                  onChange={toggleAutosave}
                />
                Autoguardado
              </label>
              <button
                className="save-file"
                disabled={!draft || busy || !!conflict}
                onClick={saveFile}
              >
                <Check size={14} />
                Guardar archivo
              </button>
            </div>
          </div>
          {otherTabs.has(file.path) && (
            <div className="conflict-banner" role="status">
              Otra pestaña tiene un borrador sin guardar de {file.path}. Si
              también lo editas aquí, se guardará primero el que llegue antes y
              el otro tendrá que compararse con el disco.
            </div>
          )}
          {projectConflict && (
            <div className="conflict-banner" role="alert">
              Cambió el proyecto abierto. Tu borrador se conserva: descárgalo
              antes de descartarlo para cargar la versión actual.
            </div>
          )}
          <div className="editor-content">
            <Suspense
              fallback={<div className="editor-loading">Cargando editor…</div>}
            >
              {revisionConflict ? (
                <ConflictDiff
                  key={`${project.id}:${file.path}:${draft.baseRevision}`}
                  file={file.path}
                  base={draft.baseContent}
                  mine={draft.content}
                  disk={file.content}
                  diskRevision={file.revision}
                  onKeepMine={(text, basis) =>
                    rebaseDraft(file.path, text, true, basis)
                  }
                  onUseDisk={() => discardDraft(file.path)}
                  onApply={(text, basis) =>
                    rebaseDraft(file.path, text, false, basis)
                  }
                />
              ) : (
                <CodeEditor
                  key={`${project.id}:${file.path}`}
                  path={`${project.id}/${file.path}`}
                  readOnly={readOnlyFile}
                  value={editorContent}
                  line={line}
                  revealKey={reveal}
                  highlight={linked}
                  resources={live.resources}
                  diagnostics={live.diagnostics.map((d) => ({
                    ...d,
                    file: `${project.id}/${d.file}`,
                  }))}
                  onSave={saveFile}
                  onCursor={(cursor) => {
                    // Code → graph: the caret selects the resource it is in.
                    const target = resourceAtLine(
                      live.resources,
                      file.path,
                      editorContent,
                      cursor,
                    );
                    if (target && target.id !== selected) {
                      setSelected(target.id);
                      focusOn(target.id);
                    }
                  }}
                  onChange={(content) => {
                    const next = withDraft(
                      draftsRef.current,
                      file.path,
                      content,
                      file,
                      project.id,
                    );
                    draftsRef.current = next;
                    setDrafts(next);
                  }}
                />
              )}
            </Suspense>
          </div>
        </>
      ) : (
        <div className="empty-state">
          <FileCode2 />
          <h2>No hay archivos .tf</h2>
          <p>Selecciona una carpeta con un módulo Terraform.</p>
        </div>
      )}
    </div>
  );

  const canvas = (
    <ArchitectureCanvas
      resources={live.resources}
      edges={live.edges}
      selected={selected}
      query={query}
      onSelect={(id) => selectResource(id, true)}
      focus={focus}
      resetKey={`${project.id}:${view}`}
      project={project.id}
      created={placeId}
      onPlaced={placed}
      marks={marks}
      projectName={project.name}
      unsavedFiles={
        live.live
          ? Object.values(drafts).filter((d) => d.projectId === project.id)
              .length
          : 0
      }
      onCreate={startCreate}
      onArrange={arranged}
      onReplaced={replaced}
      restore={restoreArrangement}
      history={{
        undo: history.past.at(-1)?.label,
        redo: history.future[0]?.label,
        onUndo: undo,
        onRedo: redo,
      }}
    />
  );
  const diagramPane = <Fragment key="diagram">{canvas}</Fragment>;
  const codePane = <Fragment key="code">{editor}</Fragment>;
  const divider = (
    <Splitter
      key="divider"
      label={codeFirst ? "Tamaño del código" : "Tamaño del diagrama"}
      value={codeFirst ? 100 - split : split}
      initial={codeFirst ? 100 - DIAGRAM_SHARE : DIAGRAM_SHARE}
      onChange={(first) => setSplit(codeFirst ? 100 - first : first)}
    />
  );
  const swap = (
    <button
      key="swap"
      className="icon-button swap-sides"
      aria-label={swapLabel}
      title={swapLabel}
      onClick={swapSides}
    >
      <ArrowLeftRight size={14} />
    </button>
  );
  // Keyed: changing the view or the sides moves a pane without mounting it
  // again, so the code keeps its scroll and the diagram its zoom.
  const panes =
    view === "split"
      ? codeFirst
        ? [codePane, divider, diagramPane, swap]
        : [diagramPane, divider, codePane, swap]
      : view === "architecture"
        ? [diagramPane]
        : view === "code"
          ? [codePane]
          : [];
  return (
    <div className="app-shell">
      <header className="topbar">
        <button
          className="icon-button sidebar-toggle"
          aria-label={sidebar ? "Ocultar explorador" : "Mostrar explorador"}
          title={sidebar ? "Ocultar explorador" : "Mostrar explorador"}
          aria-expanded={sidebar}
          onClick={() => setSidebars({ ...sidebars, [layout]: !sidebar })}
        >
          <PanelLeft size={18} />
        </button>
        <span className="brand">
          <LogoMark size={24} />
          <strong>TerraDock</strong>
        </span>
        <div className="top-project">
          <h1 title={project.path || project.name}>{project.name}</h1>
          {project.mode === "demo" && <span>Ejemplo en memoria</span>}
        </div>
        <nav className="view-tabs" aria-label="Vista del proyecto">
          {VIEWS.map((v, i) => (
            <button
              key={v.id}
              className={view === v.id ? "active" : ""}
              aria-pressed={view === v.id}
              title={`${v.label} (${i + 1})`}
              onClick={() => setView(v.id)}
            >
              <span>{v.label}</span>
              {v.id === "analysis" && issues > 0 && (
                <small className={live.valid ? "" : "is-error"}>{issues}</small>
              )}
            </button>
          ))}
        </nav>
        <div className="top-actions">
          <button
            className="icon-button"
            aria-label="Buscar y ejecutar"
            aria-keyshortcuts="Meta+K Control+K"
            title={`Buscar (${MOD} K)`}
            onClick={() => setPalette(true)}
          >
            <Search size={18} />
          </button>
          <button
            className="icon-button"
            aria-label={themeLabel}
            title={themeLabel}
            onClick={toggleTheme}
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            className="top-button open-folder"
            onClick={() => switchWorkspace(() => setFolder(true))}
          >
            <FolderOpen size={16} />
            <span>Abrir carpeta</span>
          </button>
          <button
            className="icon-button"
            aria-label="Más opciones"
            title="Más opciones"
            popoverTarget="more-menu"
          >
            <Ellipsis size={18} />
          </button>
          {/* A native popover: Escape and a click outside close it. */}
          <div
            id="more-menu"
            className="more-menu"
            popover="auto"
            onClick={(event) => event.currentTarget.hidePopover()}
          >
            <button onClick={() => setExamples(true)}>
              <BookOpen size={16} /> Ejemplos
            </button>
            <button onClick={openHelp}>
              <CircleHelp size={16} /> Ayuda
            </button>
          </div>
        </div>
      </header>
      {error && !folder && (
        <div className="global-message" role="alert">
          <TriangleAlert size={16} />
          <span>{error}</span>
          <button aria-label="Cerrar aviso" onClick={() => setError("")}>
            <X size={15} />
          </button>
        </div>
      )}
      {created && created.projectId === project.id && (
        <div className="global-message created-message" role="status">
          <Check size={16} />
          <span>
            {created.step === null
              ? `Se creó ${created.path} con ${created.id}.`
              : `Se añadió ${created.id} al final de ${created.path}.`}
          </span>
          {created.step && history.past.includes(created.step) && (
            <button onClick={() => applyStep(created.step!, true)}>
              Deshacer
            </button>
          )}
          <button aria-label="Cerrar aviso" onClick={() => setCreated(null)}>
            <X size={15} />
          </button>
        </div>
      )}
      {(orphanDrafts.length > 0 || staleProperties) && (
        <div className="global-message">
          <TriangleAlert size={16} />
          <span>
            Cambió el proyecto o desapareció un recurso. Conservamos los
            borradores anteriores.
          </span>
          {orphanDrafts.map(([path, d]) => (
            <button key={path} onClick={() => download(path, d.content)}>
              Descargar {path}
            </button>
          ))}
          {staleProperties && (
            <button
              onClick={() =>
                download(
                  "terradock-property-drafts.json",
                  JSON.stringify(properties, null, 2),
                )
              }
            >
              Descargar propiedades
            </button>
          )}
          <button
            onClick={() => {
              setDrafts({});
              setProperties({});
            }}
          >
            Descartar borradores
          </button>
        </div>
      )}
      {/* A draft that another open tab is editing is not offered here. */}
      {recovery.offers
        .filter((offer) => !otherTabs.has(offer.file))
        .map(({ entries: [entry, ...older] }) => {
          const saved = project.files.find((f) => f.path === entry.file);
          const current = saved?.revision === entry.baseRevision;
          // This tab already has its own draft of the file (typed before
          // deciding): the stored one is kept apart until the user decides.
          const mine = !!drafts[entry.file];
          // Several closed tabs may have left one each: newest first.
          const more = older.length
            ? older.length === 1
              ? " Hay otro más antiguo; se ofrece después."
              : ` Hay ${older.length} más antiguos; se ofrecen después.`
            : "";
          return (
            <div
              className="global-message recovery-message"
              role="status"
              key={entry.key}
            >
              <History size={16} />
              <span>
                {mine
                  ? `Hay otro borrador de ${entry.file} (${ago(entry.savedAt)}) sin restaurar. Tu borrador actual no lo reemplaza: descárgalo o descártalo cuando decidas.`
                  : !saved
                    ? `Hay un borrador de ${entry.file} (${ago(entry.savedAt)}), pero el archivo ya no está en el proyecto.`
                    : current
                      ? `Hay un borrador sin guardar de ${entry.file} (${ago(entry.savedAt)}).`
                      : `Hay un borrador de ${entry.file} (${ago(entry.savedAt)}), pero el archivo cambió fuera de TerraDock desde entonces.`}
                {more}
              </span>
              {saved && !mine ? (
                <button onClick={() => restoreDraft(entry)}>
                  {current ? "Restaurar borrador" : "Comparar con el disco"}
                </button>
              ) : (
                <button onClick={() => download(entry.file, entry.content)}>
                  Descargar {entry.file}
                </button>
              )}
              <button onClick={() => recovery.discard(entry)}>Descartar</button>
            </div>
          );
        })}
      <div
        className={`workspace ${sidebar ? "" : "sidebar-hidden"} ${resource && view === "architecture" ? "with-inspector" : ""}`}
      >
        {sidebar && (
          <Explorer
            resources={live.resources}
            // With the diagram alone on screen, the files are one view away.
            files={view === "code" || view === "split" ? project.files : []}
            selected={selected}
            activeFile={file?.path ?? ""}
            draftFiles={new Set(Object.keys(drafts))}
            query={query}
            onQuery={setQuery}
            onResource={openResource}
            onFile={(path) => code(path)}
          />
        )}
        <main className={`main-panel view-${view}`}>
          {!live.valid && view !== "analysis" && view !== "deploy" && (
            <button
              className="syntax-banner"
              onClick={() => setView("analysis")}
            >
              <TriangleAlert size={15} /> Hay errores de HCL. El diagrama
              conserva la última versión válida.
              <span>
                Ver errores <ArrowUpRight size={14} />
              </span>
            </button>
          )}
          <div
            className={`view-content ${view === "split" ? "split-content" : ""}`}
            style={
              {
                "--split": split,
                "--first": codeFirst ? 100 - split : split,
              } as CSSProperties
            }
          >
            {panes}
            {view === "deploy" && (
              <DeployPanel
                status={floci.status}
                available={floci.available}
                error={floci.error}
                running={floci.running}
                hasUnsaved={hasUnsaved}
                jsonFiles={project.files
                  .map((f) => f.path)
                  .filter((path) => path.endsWith(".tf.json"))}
                resourceCount={
                  project.resources.filter((r) => r.block === "resource").length
                }
                onRun={(action, variables) => void floci.run(action, variables)}
                onCancel={() => void floci.cancel()}
                onSelectEmulator={(id) => void floci.selectEmulator(id)}
                resources={live.resources}
                onSelect={openResource}
              />
            )}
            {view === "analysis" && (
              <AnalysisPanel
                resources={live.resources}
                diagnostics={live.diagnostics}
                findings={live.findings}
                practices={live.practices}
                onCode={code}
                onSelect={openResource}
              />
            )}
          </div>
        </main>
        {/* Side by side, the chosen block is already in the editor. */}
        {resource && view === "architecture" && (
          <Inspector
            resource={resource}
            project={project}
            resources={live.resources}
            valid={live.valid}
            drafts={properties}
            onDraft={(key, next) =>
              setProperties((current) =>
                next ? { ...current, [key]: next } : without(current, key),
              )
            }
            onApply={applyProperty}
            onCode={code}
            onSelect={selectResource}
            onClose={() => setSelected("")}
          />
        )}
      </div>
      <footer className="statusbar">
        {!connected && (
          <span className="connection-state">
            <i />
            Reconectando al servidor…
          </span>
        )}
        <span
          className={`live-status ${conflictCount || (hasUnsaved && !live.valid) ? "is-warning" : hasUnsaved ? "is-draft" : ""}`}
          data-testid="sync-status"
        >
          {syncNote}
        </span>
      </footer>
      {palette && (
        <CommandPalette
          commands={commands()}
          onClose={() => setPalette(false)}
        />
      )}
      {folder && (
        <FolderPicker
          root={session.root}
          busy={busy}
          error={error}
          onClose={() => {
            if (busy) return;
            setFolder(false);
            setError("");
          }}
          recent={reachable}
          onOpen={openFolder}
        />
      )}
      {creating && (
        <CreateResourceDialog
          resources={live.resources}
          files={createTargets}
          defaultFile={
            resource?.file.endsWith(".tf")
              ? resource.file
              : (file?.path ?? "main.tf")
          }
          preferred={selected}
          busy={busy || creatingDraft}
          error={createError}
          onCreate={(request) => void createResource(request)}
          onClose={() => {
            if (busy || creatingDraft) return;
            setCreating(false);
            setCreateError("");
          }}
        />
      )}
      {examples && (
        <Dialog
          title="Explorar un ejemplo"
          onClose={() => {
            if (!busy) setExamples(false);
          }}
        >
          <p className="dialog-intro">
            Configuraciones de muestra para descubrir TerraDock. Puedes
            editarlas en memoria y descargar sus archivos.
          </p>
          <div className="template-list">
            <button
              disabled={busy}
              onClick={() => switchWorkspace(() => void template("web-app"))}
            >
              <Network size={25} />
              <span>
                <strong>Aplicación web AWS</strong>
                <small>VPC, subredes, cómputo, balanceador y datos.</small>
              </span>
              <ArrowUpRight size={18} />
            </button>
            <button
              disabled={busy}
              onClick={() => switchWorkspace(() => void template("basic-vpc"))}
            >
              <Layers3 size={25} />
              <span>
                <strong>Red mínima AWS</strong>
                <small>Un punto de partida con tres recursos.</small>
              </span>
              <ArrowUpRight size={18} />
            </button>
          </div>
          <p className="root-note">
            Los ejemplos ilustran el análisis; no son plantillas verificadas
            para desplegar.
          </p>
        </Dialog>
      )}
      {help && (
        <Dialog
          title="Tu workspace de Terraform"
          onClose={() => setHelp(false)}
        >
          <div className="help-content">
            <p>
              TerraDock lee los archivos <code>.tf</code> de una carpeta y los
              muestra como un diagrama. Lo que cambias en el código aparece en
              el diagrama, y lo que cambias en el inspector se escribe en el
              código. Muestra lo que declaran tus archivos, no lo que existe en
              tu cuenta de AWS.
            </p>
            <h3>Atajos de teclado</h3>
            <dl className="shortcut-list">
              {(
                [
                  [`${MOD} K`, "Buscar un recurso, un archivo o una acción"],
                  ["1 – 5", "Cambiar de vista"],
                  ["N", "Crear un recurso"],
                  [`${MOD} Z`, "Deshacer el último cambio del diagrama"],
                  [REDO_KEYS, "Rehacer lo que deshiciste"],
                  [`${MOD} S`, "Guardar el archivo abierto en el editor"],
                  ["?", "Abrir esta ayuda"],
                ] as const
              ).map(([keys, action]) => (
                <div key={keys}>
                  <dt>
                    <kbd>{keys}</kbd>
                  </dt>
                  <dd>{action}</dd>
                </div>
              ))}
            </dl>
            <h3>Qué se puede editar</h3>
            <p>
              El inspector edita valores literales. Las referencias y
              expresiones se conservan y se editan en el código. Con el
              autoguardado activo, los cambios válidos llegan al archivo, y los
              cambios hechos en otro editor aparecen al momento.
            </p>
            <h3>Qué se ejecuta en tu equipo</h3>
            <p>
              Abrir una carpeta, analizar y editar no ejecutan Terraform ni
              contactan proveedores cloud ni emuladores. Los módulos se muestran
              sin expandir y <code>count</code>/<code>for_each</code> no se
              evalúan.
            </p>
            <p>
              Solo la pestaña Emulador, mientras está abierta o hay una
              operación en curso, consulta el emulador local y la versión de
              Terraform. Plan, aplicar, destruir y Leer estado ejecutan
              Terraform contra Floci o AWS Emulator: <code>terraform init</code>{" "}
              descarga providers la primera vez en cada proyecto, e Iniciar
              puede descargar la imagen Docker del emulador si falta.
            </p>
            <h3>Borradores</h3>
            <p>
              Una instancia del servidor comparte el proyecto entre sus
              pestañas. Los borradores sin guardar se conservan en este
              navegador: al volver a abrir el proyecto puedes restaurarlos. Se
              eliminan al volver a abrir TerraDock en esta dirección pasados 7
              días. Cualquier otra aplicación servida en el mismo puerto
              comparte ese almacenamiento.
            </p>
            <div className="help-actions">
              <button
                className="button-secondary"
                onClick={() =>
                  void recovery
                    .clearStored()
                    .then((count) =>
                      setCleared(
                        count === 0
                          ? "No había borradores guardados de pestañas cerradas."
                          : count === 1
                            ? "Se borró 1 borrador guardado."
                            : `Se borraron ${count} borradores guardados.`,
                      ),
                    )
                }
              >
                Borrar borradores guardados en este navegador
              </button>
              {cleared && <span role="status">{cleared}</span>}
            </div>
            <p className="field-note">
              Los borradores abiertos en esta pestaña se siguen guardando
              mientras la tengas abierta.
            </p>
            <p className="field-note help-licenses">
              {session.version && <>TerraDock {session.version}. </>}
              Avisos de terceros incluidos:{" "}
              <a href={layoutLicensesUrl} target="_blank" rel="noreferrer">
                licencias del ordenado del diagrama (dagre, graphlib)
              </a>
              ,{" "}
              <a href={editorLicensesUrl} target="_blank" rel="noreferrer">
                licencias del editor (Monaco, Codicons)
              </a>
              ,{" "}
              <a href={awsIconsLicenseUrl} target="_blank" rel="noreferrer">
                iconos oficiales de AWS
              </a>
              ,{" "}
              <a href={azureIconsLicenseUrl} target="_blank" rel="noreferrer">
                iconos oficiales de Azure
              </a>
              ,{" "}
              <a href={googleIconsLicenseUrl} target="_blank" rel="noreferrer">
                iconos oficiales de Google Cloud
              </a>
              ,{" "}
              <a href={ociIconsLicenseUrl} target="_blank" rel="noreferrer">
                iconos oficiales de OCI
              </a>{" "}
              y{" "}
              <a href={fontLicensesUrl} target="_blank" rel="noreferrer">
                licencias de fuentes
              </a>
              .
            </p>
          </div>
        </Dialog>
      )}
      {pending && (
        <Dialog
          title="Hay cambios sin guardar"
          onClose={() => setPending(null)}
        >
          <p className="dialog-intro">
            Cambiar de proyecto descartará tus borradores. Si quieres
            conservarlos, vuelve al editor y guárdalos o descárgalos primero.
          </p>
          <div className="dialog-footer">
            <button
              className="button-secondary"
              onClick={() => setPending(null)}
            >
              Seguir editando
            </button>
            <button
              className="button-primary"
              onClick={() => {
                const action = pending;
                setPending(null);
                action();
              }}
            >
              Descartar y continuar
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
