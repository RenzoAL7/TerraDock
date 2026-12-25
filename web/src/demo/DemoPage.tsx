import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  CircleHelp,
  Download,
  Ellipsis,
  FileCode2,
  GraduationCap,
  Moon,
  Network,
  PanelLeft,
  RotateCcw,
  Sun,
  TriangleAlert,
  X,
} from "lucide-react";
import { declarationEnd, resourceAtLine } from "../app/blocks";
import { settledProperties } from "../app/drafts";
import {
  EMPTY,
  keep,
  record,
  redone,
  undone,
  type History as DiagramSteps,
  type Step,
} from "../app/history";
import { toggleTheme, useTheme } from "../app/theme";
import { Dialog } from "../components/Dialog";
import { Splitter } from "../components/Splitter";
import { AnalysisPanel } from "../features/analysis/AnalysisPanel";
import type { Arrangement } from "../features/architecture/arrangement";
import {
  ArchitectureCanvas,
  type ArrangeChange,
} from "../features/architecture/ArchitectureCanvas";
import { CreateResourceDialog } from "../features/create/CreateResourceDialog";
import { rebase } from "../features/editor/rebase";
import { Explorer } from "../features/explorer/Explorer";
import {
  Inspector,
  parsePropertyInput,
  type PropertyDraft,
} from "../features/inspector/Inspector";
import { LogoMark } from "../landing/LogoMark";
import { download } from "../lib/download";
import type { NewResource, Property, Resource } from "../lib/types";
import { DemoEditor, type Reveal } from "./DemoEditor";
import { createDemoEngine } from "./engine";
import { exampleIn, openable } from "./examples";
import { LESSON, review } from "./lesson/firstNetwork";
import { LessonPanel } from "./lesson/LessonPanel";
import type { Analysis, DemoRequest, DemoResponse } from "./types";
import firstAnswers from "virtual:first-answers";
import parserLicensesUrl from "./generated/parser-licenses.txt?url";
import layoutLicensesUrl from "../features/architecture/layout/layout-licenses.txt?url";
import awsIconsLicenseUrl from "../assets/aws/aws-icons-license.txt?url";
import azureIconsLicenseUrl from "../assets/azure/azure-icons-license.txt?url";
import ociIconsLicenseUrl from "../assets/oci/oci-icons-license.txt?url";
import fontLicensesUrl from "../landing/font-licenses.txt?url";

const FILE = "main.tf";
const DIAGRAM_SHARE = 56;
/** Same views, in the same order, as the app. */
const VIEWS = [
  { id: "architecture", label: "Arquitectura" },
  { id: "code", label: "Código" },
  { id: "split", label: "Dividir vista" },
  { id: "analysis", label: "Análisis" },
  { id: "deploy", label: "Emulador" },
] as const;
type View = (typeof VIEWS)[number]["id"];
const isWide = () => window.matchMedia("(min-width: 901px)").matches;
const swapLabel = "Intercambiar código y diagrama";
const message = (reason: unknown, fallback: string) =>
  reason instanceof Error ? reason.message : fallback;

interface Answer {
  content: string;
  project: string;
  analysis: Analysis;
}
/** The diagram of an example, ready since the page was built. */
const firstAnswer = (
  { id, content }: { id: string; content: string },
  project: string,
): Answer | null =>
  Object.hasOwn(firstAnswers, id)
    ? { content, project, analysis: firstAnswers[id] }
    : null;

/**
 * The app's window over an engine that lives in the browser: the same
 * diagram, inspector and dialogs, with one file kept in memory and no server.
 */
export function DemoPage() {
  const [first] = useState(() => exampleIn(window.location.hash));
  const [exampleId, setExampleId] = useState(first.id);
  // Counts the examples opened: opening one again starts over.
  const [round, setRound] = useState(0);
  const project = `${exampleId}:${round}`;
  const [code, setCode] = useState(first.content);
  const codeRef = useRef(code);
  const engine = useRef<ReturnType<typeof createDemoEngine> | null>(null);
  const [epoch, setEpoch] = useState(0);
  // What the engine said last, and the last valid diagram: it stays on
  // screen while the text has errors.
  const [answer, setAnswer] = useState(() => firstAnswer(first, project));
  const [live, setLive] = useState(answer);
  const [engineError, setEngineError] = useState("");
  const [parserReady, setParserReady] = useState(false);
  const [error, setError] = useState("");

  const [view, setView] = useState<View>(() =>
    isWide() ? "split" : exampleId === LESSON.id ? "code" : "architecture",
  );
  const home = useRef<View>(view);
  if (view === "split" || view === "architecture") home.current = view;
  const [sidebars, setSidebars] = useState(() => ({
    split: false,
    other: isWide(),
  }));
  const layout = view === "split" ? "split" : "other";
  // In the lesson, what it asks for takes the place of the explorer.
  const learning = exampleId === LESSON.id;
  const [lesson, setLesson] = useState({ open: true, step: 0 });
  const sidebar = learning ? lesson.open : sidebars[layout];
  const sidebarLabel = `${sidebar ? "Ocultar" : "Mostrar"} ${learning ? "lección" : "explorador"}`;
  const [split, setSplit] = useState(DIAGRAM_SHARE);
  const [codeFirst, setCodeFirst] = useState(true);
  const theme = useTheme();
  const themeLabel = theme === "dark" ? "Usar tema claro" : "Usar tema oscuro";

  const [selected, setSelected] = useState("");
  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState({ id: "", n: 0 });
  const focusOn = (id: string) => setFocus(({ n }) => ({ id, n: n + 1 }));
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const revealed = useCallback(() => setReveal(null), []);
  const [properties, setProperties] = useState<Record<string, PropertyDraft>>(
    {},
  );
  const [dialog, setDialog] = useState<"" | "create" | "examples" | "about">(
    "",
  );
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [created, setCreated] = useState<{ id: string; step: Step } | null>(
    null,
  );
  const [placeId, setPlaceId] = useState("");
  const placed = useCallback(
    (id: string) => setPlaceId((current) => (current === id ? "" : current)),
    [],
  );

  // What was done in the diagram, as in the app.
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

  useEffect(() => {
    const instance = createDemoEngine();
    engine.current = instance;
    return () => {
      instance.dispose();
      engine.current = null;
    };
  }, [epoch]);

  const show = useCallback((result: DemoResponse, project: string) => {
    if (!result.analysis) return;
    const { content, analysis } = result;
    // The same text has the same answer: what is on screen stays as it is.
    const next = (current: Answer | null) =>
      current?.content === content && current.project === project
        ? current
        : { content, project, analysis };
    setAnswer(next);
    if (analysis.valid) setLive(next);
    setParserReady(true);
    setEngineError("");
  }, []);
  const changeCode = useCallback((next: string) => {
    codeRef.current = next;
    setCode(next);
  }, []);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      engine.current?.request({ operation: "parse", content: code }).then(
        (result) => active && show(result, project),
        (reason) =>
          active &&
          setEngineError(message(reason, "No se pudo leer el código.")),
      );
    }, 60);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [code, epoch, project, show]);
  // Inspector text is dropped once the diagram reflects it.
  useEffect(() => {
    if (live)
      setProperties((current) =>
        settledProperties(current, live.analysis.resources, live.project),
      );
  }, [live]);

  const current = answer?.content === code && answer.project === project;
  const valid = !answer || answer.analysis.valid;
  const analysis = live?.analysis;
  const resources = analysis?.resources ?? [];
  const edges = analysis?.edges ?? [];
  const diagnostics = answer?.analysis.diagnostics ?? [];
  const findings = analysis?.findings ?? [];
  const issues = diagnostics.length + findings.length;
  const resource = resources.find((r) => r.id === selected);
  const steps = useMemo(
    () =>
      learning
        ? review(live?.analysis.resources ?? [], live?.content ?? "")
        : [],
    [learning, live],
  );
  const linked = resource
    ? { start: resource.line, end: declarationEnd(resource, code) }
    : null;

  // One change at a time, each on top of the text the last one left.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const enqueue = <T,>(job: () => Promise<T>): Promise<T> => {
    const next = queue.current.then(job);
    queue.current = next.catch(() => undefined);
    return next;
  };
  /** Asks for a change; again if the text moved on while it was made. */
  const change = async (request: Omit<DemoRequest, "content">) => {
    for (;;) {
      const before = codeRef.current;
      if (!engine.current) throw new Error("El analizador no está disponible.");
      const result = await engine.current.request({
        ...request,
        content: before,
      });
      if (before !== codeRef.current) continue;
      changeCode(result.content);
      show(result, project);
      return { before, after: result.content };
    }
  };
  const applyProperty = (target: Resource, property: Property, text: string) =>
    enqueue(async () => {
      try {
        const step = await change({
          operation: "edit",
          resourceId: target.id,
          property: property.name,
          value: parsePropertyInput(property, text),
        });
        remember({
          kind: "text",
          label: `cambiar ${property.name}`,
          key: `${target.id}:${property.name}`,
          at: Date.now(),
          path: FILE,
          ...step,
        });
        return "";
      } catch (reason) {
        return message(reason, "No se pudo aplicar el cambio.");
      }
    });
  const createResource = (spec: NewResource) => {
    const id = `${spec.type}.${spec.name}`;
    setCreating(true);
    setCreateError("");
    void enqueue(async () => {
      try {
        const text = await change({ operation: "create", resource: spec });
        const step: Step = {
          kind: "text",
          label: `crear ${id}`,
          at: Date.now(),
          path: FILE,
          created: id,
          ...text,
        };
        remember(step);
        setDialog("");
        setCreated({ id, step });
        setSelected(id);
        setPlaceId(id);
        setReveal({ line: text.after.split("\n").length - 1, focus: false });
        if (view !== "split") setView("architecture");
      } catch (reason) {
        setCreateError(message(reason, "No se pudo crear el recurso."));
      } finally {
        setCreating(false);
      }
    });
  };
  const applyStep = useCallback(
    (step: Step, back: boolean) => {
      changeHistory((back ? undone : redone)(historyRef.current, step));
      if (step.kind === "layout") {
        restoreArrangement.current?.(back ? step.before : step.after);
        return;
      }
      const [from, to] = back
        ? [step.after, step.before]
        : [step.before, step.after];
      const merged = rebase(from, to, codeRef.current);
      if (!merged.clean) {
        setError(
          "Esa parte del código cambió después. Corrígela en el código.",
        );
        changeHistory(keep(historyRef.current, (s) => s !== step));
        return;
      }
      if (back && step.created) {
        setCreated(null);
        setSelected((id) => (id === step.created ? "" : id));
      }
      changeCode(merged.text);
    },
    [changeCode, changeHistory],
  );
  const undo = useCallback(() => {
    const step = historyRef.current.past.at(-1);
    if (step) applyStep(step, true);
  }, [applyStep]);
  const redo = useCallback(() => {
    const step = historyRef.current.future[0];
    if (step) applyStep(step, false);
  }, [applyStep]);

  const selectResource = (id: string, fromCanvas = false) => {
    setSelected(id);
    if (!fromCanvas) focusOn(id);
    const target = resources.find((r) => r.id === id);
    if (target && view === "split")
      setReveal({ line: target.line, focus: false });
  };
  const openResource = (id: string) => {
    selectResource(id);
    if (view !== "architecture" && view !== "split") setView(home.current);
  };
  const openCode = (_file: string, line: number) => {
    setView((current) => (current === "split" ? current : "code"));
    setReveal({ line, focus: true });
  };
  const startCreate = useCallback(() => {
    setCreateError("");
    setDialog("create");
  }, []);
  const openExample = (id: string) => {
    const next = openable.find((example) => example.id === id)!;
    setDialog("");
    // The address says which one is open: reloading or sharing it keeps it.
    window.history.replaceState(null, "", `#${id}`);
    setExampleId(id);
    setRound(round + 1);
    changeCode(next.content);
    const known = firstAnswer(next, `${id}:${round + 1}`);
    setAnswer(known);
    if (known) setLive(known);
    changeHistory(EMPTY);
    setProperties({});
    setSelected("");
    setQuery("");
    setCreated(null);
    setPlaceId("");
    setError("");
    setLesson({ open: true, step: 0 });
    setView(id === LESSON.id ? (isWide() ? "split" : "code") : home.current);
  };
  /** The blocks of a step, at the end of the file. It can be undone. */
  const writeStep = (blocks: string) => {
    const before = codeRef.current;
    const kept = `${before.trimEnd()}\n\n`;
    const after = kept + blocks;
    changeCode(after);
    remember({
      kind: "text",
      label: "escribir el paso",
      at: Date.now(),
      path: FILE,
      before,
      after,
    });
    setReveal({ line: kept.split("\n").length, focus: false });
  };

  const ready = Boolean(live);
  useEffect(() => {
    if (!ready) return;
    const key = (event: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      const target = event.target as HTMLElement;
      // Text fields have their own undo.
      if (target.closest("input, textarea, select")) return;
      const letter = event.key.toLowerCase();
      const command = event.metaKey || event.ctrlKey;
      if (event.altKey) return;
      if (command && (letter === "z" || letter === "y")) {
        if (view !== "architecture" && view !== "split") return;
        if (letter === "y" || event.shiftKey) redo();
        else undo();
      } else if (command) return;
      else if (VIEWS[Number(event.key) - 1])
        setView(VIEWS[Number(event.key) - 1].id);
      else if (letter === "n") startCreate();
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [ready, view, undo, redo, startCreate]);

  const codePane = (
    <Fragment key="code">
      <div className="editor-pane">
        <div className="file-tabs">
          <button className="active">
            <FileCode2 size={14} />
            {FILE}
          </button>
        </div>
        <div className="editor-toolbar">
          <span className="sync-state">
            <i />
            En memoria · se pierde al recargar
          </span>
          <div>
            <button onClick={() => openExample(exampleId)}>
              <RotateCcw size={14} />
              {learning ? "Empezar de nuevo" : "Reiniciar ejemplo"}
            </button>
            <button onClick={() => download("terradock-demo.tf", code)}>
              <Download size={14} />
              Descargar .tf
            </button>
          </div>
        </div>
        <DemoEditor
          key={project}
          value={code}
          highlight={linked}
          diagnostics={current ? diagnostics : []}
          resources={resources}
          reveal={reveal}
          onRevealed={revealed}
          onChange={changeCode}
          onCursor={(line) => {
            // Code → diagram: the caret chooses the resource it is in.
            const target = resourceAtLine(resources, FILE, code, line);
            if (target && target.id !== selected) {
              setSelected(target.id);
              focusOn(target.id);
            }
          }}
        />
      </div>
    </Fragment>
  );
  const diagramPane = (
    <Fragment key="diagram">
      {live ? (
        <ArchitectureCanvas
          resources={resources}
          edges={edges}
          selected={selected}
          query={query}
          onSelect={(id) => selectResource(id, true)}
          focus={focus}
          // The lesson starts from nothing: all of it stays in view as it grows.
          resetKey={`${live.project}:${view}:${learning ? resources.length : ""}`}
          project={live.project}
          created={placeId}
          onPlaced={placed}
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
          canExport={false}
        />
      ) : (
        <div className="graph-surface">
          <div className="editor-loading">
            {engineError ? "El diagrama no está disponible." : "Abriendo…"}
          </div>
        </div>
      )}
    </Fragment>
  );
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
      onClick={() => setCodeFirst(!codeFirst)}
    >
      <ArrowLeftRight size={14} />
    </button>
  );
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
  const withInspector = Boolean(resource) && view === "architecture";

  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#demo-code"
        onClick={(event) => {
          event.preventDefault();
          openCode(FILE, 1);
        }}
      >
        Saltar al editor
      </a>
      <header className="topbar">
        <button
          className="icon-button sidebar-toggle"
          aria-label={sidebarLabel}
          title={sidebarLabel}
          aria-expanded={sidebar}
          onClick={() =>
            learning
              ? setLesson({ ...lesson, open: !sidebar })
              : setSidebars({ ...sidebars, [layout]: !sidebar })
          }
        >
          <PanelLeft size={18} />
        </button>
        <a className="brand" href="../" aria-label="TerraDock, ir a la portada">
          <LogoMark size={24} />
          <strong>TerraDock</strong>
        </a>
        <div className="top-project">
          <h1>
            <button
              title="Cambiar de ejemplo"
              onClick={() => setDialog("examples")}
            >
              {exampleId}
              <ChevronDown size={14} />
            </button>
          </h1>
          <span>Demo en tu navegador</span>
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
                <small className={valid ? "" : "is-error"}>{issues}</small>
              )}
            </button>
          ))}
        </nav>
        <div className="top-actions">
          <button
            className="icon-button"
            aria-label={themeLabel}
            title={themeLabel}
            onClick={toggleTheme}
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <a
            className="top-button"
            href="../#descargar"
            title="Descargar la app"
          >
            <Download size={16} />
            <span>Descargar la app</span>
          </a>
          <button
            className="icon-button"
            aria-label="Más opciones"
            title="Más opciones"
            popoverTarget="more-menu"
          >
            <Ellipsis size={18} />
          </button>
          <div
            id="more-menu"
            className="more-menu"
            popover="auto"
            onClick={(event) => event.currentTarget.hidePopover()}
          >
            <button onClick={() => setDialog("examples")}>
              <BookOpen size={16} /> Ejemplos
            </button>
            <button onClick={() => setDialog("about")}>
              <CircleHelp size={16} /> Sobre esta demo
            </button>
            <a href="../">
              <ArrowLeft size={16} /> Volver a la portada
            </a>
          </div>
        </div>
      </header>
      {engineError && (
        <div className="global-message" role="alert">
          <TriangleAlert size={16} />
          <span>{engineError}</span>
          <button
            onClick={() => {
              setEngineError("");
              setEpoch((n) => n + 1);
            }}
          >
            Reintentar
          </button>
        </div>
      )}
      {error && (
        <div className="global-message" role="alert">
          <TriangleAlert size={16} />
          <span>{error}</span>
          <button aria-label="Cerrar aviso" onClick={() => setError("")}>
            <X size={15} />
          </button>
        </div>
      )}
      {created && (
        <div className="global-message created-message" role="status">
          <Check size={16} />
          <span>
            Se añadió {created.id} al final de {FILE}.
          </span>
          {history.past.includes(created.step) && (
            <button onClick={() => applyStep(created.step, true)}>
              Deshacer
            </button>
          )}
          <button aria-label="Cerrar aviso" onClick={() => setCreated(null)}>
            <X size={15} />
          </button>
        </div>
      )}
      <div
        className={`workspace ${sidebar ? "" : "sidebar-hidden"} ${withInspector ? "with-inspector" : ""} ${learning && sidebar ? "with-lesson" : ""}`}
      >
        {sidebar && learning && (
          <LessonPanel
            key={project}
            steps={steps}
            step={lesson.step}
            onStep={(step) => setLesson({ open: true, step })}
            errorLine={current && !valid ? diagnostics[0]?.line : undefined}
            onWrite={writeStep}
            onDownload={() => download("mi-primera-red.tf", code)}
            onExamples={() => setDialog("examples")}
          />
        )}
        {sidebar && !learning && (
          <Explorer
            resources={resources}
            files={[]}
            selected={selected}
            activeFile=""
            draftFiles={new Set()}
            query={query}
            onQuery={setQuery}
            onResource={openResource}
            onFile={(path) => openCode(path, 1)}
          />
        )}
        <main className={`main-panel view-${view}`}>
          {/* The lesson says it itself, without moving the code. */}
          {!valid &&
            !(learning && sidebar) &&
            view !== "analysis" &&
            view !== "deploy" && (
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
            {view === "analysis" && (
              <AnalysisPanel
                resources={resources}
                diagnostics={diagnostics}
                findings={findings}
                practices={analysis?.practices ?? []}
                onCode={openCode}
                onSelect={openResource}
              />
            )}
            {view === "deploy" && (
              <div className="page-content">
                <div className="page-inner">
                  <header className="page-header">
                    <h2>Despliegue local</h2>
                    <p>
                      En la app puedes generar un plan, aplicarlo y destruirlo
                      en nubes simuladas en tu equipo, sin tocar tu cuenta ni
                      recibir facturas. El diagrama marca lo que cambiaría.
                    </p>
                    <p>
                      La demo vive en tu navegador y no ejecuta Terraform: para
                      esta parte hace falta la app.
                    </p>
                  </header>
                  <a className="button-primary" href="../#descargar">
                    <Download size={15} /> Descargar la app
                  </a>
                </div>
              </div>
            )}
          </div>
        </main>
        {withInspector && (
          <Inspector
            resource={resource!}
            project={{ id: project }}
            resources={resources}
            valid={valid}
            drafts={properties}
            onDraft={(key, next) =>
              setProperties((drafts) => {
                const rest = { ...drafts };
                delete rest[key];
                return next ? { ...rest, [key]: next } : rest;
              })
            }
            onApply={applyProperty}
            onCode={openCode}
            onSelect={selectResource}
            onClose={() => setSelected("")}
          />
        )}
      </div>
      <footer className="statusbar">
        <span
          role="status"
          data-parser={parserReady ? "ready" : "loading"}
          className={`live-status ${current && !valid ? "is-warning" : ""}`}
        >
          {engineError
            ? "Sin analizador"
            : !current
              ? "Leyendo el código…"
              : valid
                ? "Diagrama al día con el código"
                : "Diagrama en la última versión válida"}
        </span>
        <span>
          Prueba a cambiar un valor en el código. No sale de tu navegador ni
          crea recursos en la nube.
        </span>
      </footer>
      {dialog === "create" && (
        <CreateResourceDialog
          resources={resources}
          files={[{ path: FILE }]}
          defaultFile={FILE}
          singleFile
          preferred={selected}
          busy={creating}
          error={createError}
          onCreate={({ resource }) => createResource(resource)}
          onClose={() => {
            if (!creating) setDialog("");
          }}
        />
      )}
      {dialog === "examples" && (
        <Dialog title="Explorar un ejemplo" onClose={() => setDialog("")}>
          <p className="dialog-intro">
            Al abrir uno se descartan los cambios del actual.
          </p>
          <div className="template-list">
            {openable.map((example) => (
              <button key={example.id} onClick={() => openExample(example.id)}>
                {example === LESSON ? (
                  <GraduationCap size={25} />
                ) : (
                  <Network size={25} />
                )}
                <span>
                  <strong>{example.name}</strong>
                  <small>{example.detail}</small>
                </span>
                <ArrowUpRight size={18} />
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {dialog === "about" && (
        <Dialog title="Sobre esta demo" onClose={() => setDialog("")}>
          <div className="help-content">
            <p>
              Es la interfaz de TerraDock con un archivo de ejemplo. Muestra lo
              que declara el código: no valida proveedores, no evalúa variables
              ni módulos y no ejecuta Terraform. Admite hasta 1000 líneas y 60
              declaraciones.
            </p>
            <p>
              La app, además, abre tus carpetas, guarda los cambios en tus
              archivos, exporta el diagrama y despliega en nubes simuladas.{" "}
              <a href="https://github.com/RenzoAL7/TerraDock#opción-2-descargarlo-para-usar-tus-archivos">
                Abrir tus archivos con la app local
              </a>
            </p>
            <p className="field-note help-licenses">
              Avisos de terceros incluidos:{" "}
              <a href={parserLicensesUrl}>licencias del analizador</a>,{" "}
              <a href={layoutLicensesUrl}>
                licencias del ordenado del diagrama
              </a>
              , <a href={awsIconsLicenseUrl}>iconos oficiales de AWS</a>,{" "}
              <a href={azureIconsLicenseUrl}>iconos oficiales de Azure</a>,{" "}
              <a href={ociIconsLicenseUrl}>iconos oficiales de OCI</a> y{" "}
              <a href={fontLicensesUrl}>licencias de fuentes</a>.
            </p>
          </div>
        </Dialog>
      )}
    </div>
  );
}
