import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import {
  Background,
  BackgroundVariant,
  Handle,
  MiniMap,
  NodeChangeset,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  ViewportPortal,
  getViewportForBounds,
  type Edge,
  type InternalNode,
  type NodeChange,
  type NodeProps,
} from "@xyflow/react";
import {
  Download,
  Maximize,
  Minus,
  Network,
  Plus,
  Redo2,
  Repeat2,
  Undo2,
  Workflow,
} from "lucide-react";
import { MOD, REDO_KEYS } from "../../lib/platform";
import type { Resource, ResourceEdge } from "../../lib/types";
import {
  buildGraph,
  cardDetail,
  nodeSignature,
  repeatMark,
  scopeMeta,
  shortType,
  type ResourceNode,
} from "./graph";
import { isNetworkType } from "../../lib/containers";
import { iconImages } from "../../lib/iconImages";
import { iconFor, markStyle } from "./diagramIcons";
import type { DeployMark } from "../deploy/useFloci";
import type { ExportFormat } from "./rasterize";
import { download } from "../../lib/download";
import { cloudFrames } from "./layout/clouds";
import { createRouter } from "./layout/route";
import { bridges } from "./layout/tracks";
import {
  cardsOf,
  runsOverCard,
  withBends,
  type Bend,
  type Bends,
} from "./layout/bends";
import { arrange, arrangementOf, type Arrangement } from "./arrangement";
import { Lines, RoutedLine, type LineActions } from "./RoutedLine";
import { placeUpdate, replacesDiagram, type Remembered } from "./layout/stable";

/**
 * The places of the last project shown, kept while the diagram is unmounted
 * (code and analysis views) so coming back does not move anything.
 */
let remembered: {
  projectKey: string;
  nodes: ResourceNode[];
  removed: Remembered;
  lines: Bends;
} | null = null;

function NodeMark({ mark }: { mark?: DeployMark }) {
  return mark ? (
    <span className={`deploy-mark mark-${mark}`} data-testid="deploy-mark">
      {markStyle[mark].label}
    </span>
  ) : null;
}
/** Everything that affects how a node renders, except its position. */
function nodeKey(node: ResourceNode) {
  const { resource, ...rest } = node.data;
  return JSON.stringify([
    node.type,
    node.parentId,
    node.style,
    node.width,
    node.height,
    node.selected,
    node.zIndex,
    node.extent,
    nodeSignature(resource),
    rest,
  ]);
}
const sameEdges = (a: Edge[], b: Edge[]) =>
  a.length === b.length && JSON.stringify(a) === JSON.stringify(b);

export function ResourceIcon({
  resource,
  size = 20,
}: {
  resource: Parameters<typeof iconFor>[0];
  size?: number;
}) {
  const { Icon, image } = iconFor(resource, iconImages);
  // Not draggable: pressing on it has to move the node, not the picture.
  if (image)
    return (
      <img
        className={`service-icon ${resource.type.startsWith("oci_") ? "oci-icon" : ""}`}
        src={image}
        alt=""
        width={size}
        height={size}
        draggable={false}
      />
    );
  return <Icon size={size} strokeWidth={1.65} />;
}

function RepeatMark({ resource }: { resource: Resource }) {
  const mark = repeatMark(resource);
  if (!mark) return null;
  return (
    <span className="repeat-mark" data-testid="repeat-mark" title={mark.title}>
      <Repeat2 size={11} />
      {mark.text}
    </span>
  );
}

function ResourceCard({ data }: NodeProps<ResourceNode>) {
  const r = data.resource;
  const detail = cardDetail(r);
  return (
    <div
      className={`resource-node ${r.category} ${data.muted ? "is-muted" : ""} ${data.updated ? "is-updated" : ""}`}
      data-testid={`node-${r.id}`}
    >
      <Handle type="target" position={Position.Top} />
      <div className="node-heading">
        <span className={`resource-icon cat-${r.category}`}>
          <ResourceIcon resource={r} size={16} />
        </span>
        <span className="node-kind">{shortType(r.type)}</span>
        <RepeatMark resource={r} />
        <NodeMark mark={data.mark as DeployMark | undefined} />
      </div>
      <strong title={r.id}>{r.label || r.name}</strong>
      {detail !== r.file && <span className="node-detail">{detail}</span>}
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}

function ScopeCard({ data }: NodeProps<ResourceNode>) {
  const r = data.resource;
  const [cidr, detail] = scopeMeta(r, data.childCount);
  return (
    <div
      className={`scope-node ${isNetworkType(r.type) ? "vpc-scope" : "subnet-scope"} ${data.muted ? "is-muted" : ""} ${data.updated ? "is-updated" : ""}`}
      data-testid={`node-${r.id}`}
    >
      <Handle type="target" position={Position.Top} />
      <div className="scope-heading">
        <span className="scope-icon">
          <ResourceIcon resource={r} size={17} />
        </span>
        <strong>{r.label || r.name}</strong>
        <span className="scope-type">{shortType(r.type)}</span>
        <RepeatMark resource={r} />
        <NodeMark mark={data.mark as DeployMark | undefined} />
      </div>
      <div className="scope-meta">
        <span>{cidr}</span>
        <span>{detail}</span>
      </div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}

const nodeTypes = { resource: ResourceCard, scope: ScopeCard };
const edgeTypes = { routed: RoutedLine };
/** Room for the controls over the canvas; a small diagram is not blown up. */
const FIT = {
  padding: { top: "76px", bottom: "72px", x: "28px" },
  maxZoom: 1.1,
} as const;
const MIN_ZOOM = 0.25;
/** Where a node is on the diagram, once it has a size. */
const boxOf = (node?: InternalNode) =>
  node && {
    ...node.internals.positionAbsolute,
    width: node.measured.width ?? 214,
    height: node.measured.height ?? 96,
  };
/** Smaller diagrams fit on screen, so a map of them adds nothing. */
const MAP_FROM = 40;
interface Props {
  resources: Resource[];
  edges: ResourceEdge[];
  selected: string;
  query: string;
  onSelect: (id: string) => void;
  /** Changes with the project or the view: refits the viewport, moves nothing. */
  resetKey: string;
  marks?: Record<string, DeployMark>;
  focus?: { id: string; n: number };
  /** Opens the "create resource" dialog (button and right click on the canvas). */
  onCreate?: () => void;
  /**
   * Identity of the project (its id): a different one is laid out from
   * scratch, the only time the layout runs by itself.
   */
  project?: string;
  /**
   * A resource this client just created. stabilize() places it like any new
   * node, next to its first neighbor; the app then centers it.
   */
  created?: string;
  /** The created resource is on the canvas. */
  onPlaced?: (id: string) => void;
  /** Named in the band of SVG/PNG exports. */
  projectName?: string;
  /** Files with unsaved drafts that the diagram reflects. */
  unsavedFiles?: number;
  /** Something was moved here, or arranged with "Ordenar". */
  onArrange?: (change: ArrangeChange) => void;
  /** The diagram was laid out again by itself: older places mean nothing. */
  onReplaced?: () => void;
  /** Filled by the canvas: puts things back where they were. */
  restore?: RefObject<((arrangement: Arrangement) => void) | null>;
  history?: DiagramHistory;
  /** The public demo cannot: its policy does not let it read the fonts. */
  canExport?: boolean;
}
export interface ArrangeChange {
  label: string;
  key?: string;
  before: Arrangement;
  after: Arrangement;
}
/** The undo and redo buttons; a label says what each one would do. */
export interface DiagramHistory {
  undo?: string;
  redo?: string;
  onUndo: () => void;
  onRedo: () => void;
}
function Graph({
  resources,
  edges: relations,
  selected,
  query,
  onSelect,
  resetKey,
  marks,
  focus,
  onCreate,
  project: projectKey = "",
  created = "",
  onPlaced,
  projectName = "Proyecto",
  unsavedFiles = 0,
  onArrange,
  onReplaced,
  restore,
  history,
  canExport = true,
}: Props) {
  const [nodes, setNodes, onNodesChange] = useNodesState<ResourceNode>(
    remembered?.projectKey === projectKey ? remembered.nodes : [],
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  // Lines placed by hand; the rest are automatic.
  const [bends, setBends] = useState<Bends>(
    remembered?.projectKey === projectKey ? remembered.lines : {},
  );
  const surface = useRef<HTMLDivElement>(null);
  const latest = useRef({ nodes, edges, bends, onArrange, onReplaced });
  latest.current = { nodes, edges, bends, onArrange, onReplaced };
  const {
    fitView,
    zoomIn,
    zoomOut,
    getInternalNode,
    getZoom,
    getViewport,
    setViewport,
    getNodesBounds,
    setCenter,
    getNodes,
    getEdges,
  } = useReactFlow<ResourceNode>();
  // Moving nodes, with the pointer or the arrow keys, is one step to undo from
  // the first change to the one that says it is over.
  const gesture = useRef<{
    before: Arrangement;
    moved: Map<string, { x: number; y: number }>;
    dragged: boolean;
  } | null>(null);
  const noteMoves = useCallback((changes: NodeChange<ResourceNode>[]) => {
    const moves = changes.filter((change) => change.type === "position");
    if (!moves.length) return;
    const { nodes, bends, onArrange } = latest.current;
    gesture.current ??= {
      before: arrangementOf(nodes, bends),
      moved: new Map(),
      dragged: false,
    };
    const { before, moved } = gesture.current;
    for (const { id, position } of moves) if (position) moved.set(id, position);
    if (moves.some((change) => change.dragging)) {
      gesture.current.dragged = true;
      return;
    }
    const { dragged } = gesture.current;
    gesture.current = null;
    const ids = [...moved.keys()].filter((id) => before.nodes[id]);
    const after = { ...before, nodes: { ...before.nodes } };
    for (const id of ids)
      after.nodes[id] = { ...before.nodes[id], ...moved.get(id)! };
    const { label, name } =
      nodes.find((node) => node.id === ids[0])?.data.resource ?? {};
    onArrange?.({
      label:
        ids.length === 1
          ? `mover ${label || name}`
          : `mover ${ids.length} recursos`,
      // Several presses of an arrow key are one move.
      key: dragged ? undefined : `move:${ids.join()}`,
      before,
      after,
    });
  }, []);
  const lineActions = useMemo<LineActions>(
    () => ({
      grab: (id) => {
        const { nodes, edges } = latest.current;
        const cards = cardsOf(nodes);
        const edge = edges.find((e) => e.id === id);
        // The keyboard goes with the pointer: undo is for the diagram now.
        surface.current?.focus({ preventScroll: true });
        return (points) =>
          !edge || runsOverCard(points, cards, edge.source, edge.target);
      },
      place: (id: string, bend: Bend | null) => {
        const { nodes, bends, onArrange } = latest.current;
        if (!bend && !Object.hasOwn(bends, id)) return;
        const next = { ...bends };
        if (bend) next[id] = bend;
        else delete next[id];
        setBends(next);
        onArrange?.({
          label: bend ? "mover una línea" : "volver a la línea automática",
          before: arrangementOf(nodes, bends),
          after: arrangementOf(nodes, next),
        });
      },
    }),
    [],
  );
  // The app decides which node is chosen (the one in the inspector). React Flow
  // would unselect it as soon as another one is dragged.
  const changeNodes = useCallback(
    (changeset: NodeChangeset<ResourceNode>) => {
      const changes = [...changeset];
      noteMoves(changes);
      onNodesChange(
        new NodeChangeset(
          changes.map((change) =>
            change.type === "select" && change.id === selected
              ? { ...change, selected: true }
              : change,
          ),
        ),
      );
    },
    [noteMoves, onNodesChange, selected],
  );
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState("");
  const [exportError, setExportError] = useState("");
  // From the model, not the DOM: with more than 150 resources only the
  // visible nodes are rendered.
  const exportAs = async (format: ExportFormat) => {
    setExportOpen(false);
    setExportError("");
    setExporting(format);
    try {
      // With its fonts and icons, only when someone exports.
      const { exportDiagram } = await import("./rasterize");
      const { blob, name } = await exportDiagram(format, {
        nodes: getNodes(),
        edges: getEdges(),
        caption: {
          project: projectName,
          date: new Intl.DateTimeFormat("es", {
            dateStyle: "medium",
            timeStyle: "short",
          }).format(new Date()),
          resources: resources.length,
          filter: query.trim() || undefined,
          drafts: unsavedFiles,
        },
      });
      download(name, blob);
    } catch (error) {
      // The browser's own message is technical and in English: it goes to
      // the console, the interface says what happened.
      console.error("No se pudo exportar el diagrama", error);
      setExportError(
        "No se pudo exportar el diagrama. El detalle está en la consola del navegador.",
      );
    } finally {
      setExporting("");
    }
  };
  // Center on resources chosen outside the canvas (explorer, editor caret,
  // inspector references), even in large diagrams that only render what is
  // visible. `focus.n` changes on every request, including repeated ones.
  const focusN = focus?.n ?? 0,
    focusId = focus?.id ?? "";
  const centerOn = useCallback(
    (id: string) => {
      const box = boxOf(getInternalNode(id));
      if (box)
        void setCenter(box.x + box.width / 2, box.y + box.height / 2, {
          zoom: Math.max(getZoom(), 0.75),
          duration: 250,
        });
    },
    [getInternalNode, getZoom, setCenter],
  );
  useEffect(() => {
    if (!focusId) return;
    const timer = window.setTimeout(() => centerOn(focusId), 60);
    return () => clearTimeout(timer);
  }, [focusN, focusId, centerOn]);
  // Choosing a node opens the inspector over the right of the canvas: bring
  // the node back if it was left underneath.
  useEffect(() => {
    if (!selected || selected === focusId) return;
    const timer = window.setTimeout(() => {
      const node = getInternalNode(selected);
      if (!node || !surface.current) return;
      const { x, y, zoom } = getViewport();
      const left = node.internals.positionAbsolute.x * zoom + x;
      const right = left + (node.measured.width ?? 214) * zoom;
      const hidden = right + 16 - surface.current.clientWidth;
      if (hidden > 0)
        void setViewport(
          { x: x - Math.min(hidden, Math.max(left - 16, 0)), y, zoom },
          { duration: 200 },
        );
    }, 60);
    return () => clearTimeout(timer);
  }, [selected, focusId, getInternalNode, getViewport, setViewport]);
  // Flash nodes whose declaration changed, so live edits are easy to follow.
  const signatures = useRef<Map<string, string> | null>(null);
  const [updated, setUpdated] = useState<Set<string>>(new Set());
  useEffect(() => {
    const next = new Map(resources.map((r) => [r.id, nodeSignature(r)]));
    const previous = signatures.current;
    signatures.current = next;
    if (!previous) return;
    const changed = new Set(
      [...next]
        .filter(([id, sig]) => previous.get(id) !== sig)
        .map(([id]) => id),
    );
    if (!changed.size) return;
    setUpdated(changed);
    const timer = window.setTimeout(() => setUpdated(new Set()), 900);
    return () => clearTimeout(timer);
  }, [resources]);
  useEffect(() => {
    signatures.current = null;
  }, [resetKey]);
  const decorate = useCallback(
    (list: ResourceNode[]) =>
      list.map((node) => ({
        ...node,
        data: {
          ...node.data,
          mark: marks?.[node.id],
          updated: updated.has(node.id),
        },
      })),
    [marks, updated],
  );
  // Reusing the previous node object when nothing visible changed and it did
  // not move lets React Flow skip re-rendering it, which keeps large diagrams
  // responsive while typing. The key travels in the node: this runs inside a
  // state update, which React may repeat, so it must not write anywhere else.
  const reuse = useCallback(
    (previous: ResourceNode[], placed: ResourceNode[]) => {
      const byId = new Map(previous.map((n) => [n.id, n]));
      return placed.map((node) => {
        const key = nodeKey(node);
        const old = byId.get(node.id);
        return old &&
          old.data.key === key &&
          // React Flow changes this one by itself (a click on the canvas).
          !!old.selected === !!node.selected &&
          old.position.x === node.position.x &&
          old.position.y === node.position.y
          ? old
          : { ...node, data: { ...node.data, key } };
      });
    },
    [],
  );
  // "Ordenar": the full layered layout, on demand.
  const layout = useCallback(() => {
    const graph = buildGraph(resources, relations, selected, query, "layered");
    const { nodes, bends, onArrange } = latest.current;
    setNodes((previous) => reuse(previous, decorate(graph.nodes)));
    setEdges(graph.edges);
    setBends({});
    onArrange?.({
      label: "ordenar",
      before: arrangementOf(nodes, bends),
      after: arrangementOf(graph.nodes, {}),
    });
  }, [
    resources,
    relations,
    selected,
    query,
    setNodes,
    setEdges,
    decorate,
    reuse,
  ]);
  // Undo and redo.
  useEffect(() => {
    if (!restore) return;
    restore.current = (arrangement) => {
      setNodes((previous) => reuse(previous, arrange(previous, arrangement)));
      setBends(arrangement.lines);
    };
    return () => {
      restore.current = null;
    };
  }, [restore, reuse, setNodes]);
  // The full layout runs once per project. After that, every update (typing,
  // the inspector, a file changed on disk, switching views) keeps the places
  // and only fits new nodes in: stabilize() never lays everything out again.
  // Only an update that brings mostly new nodes is laid out again.
  const laidOut = useRef(
    remembered?.projectKey === projectKey ? projectKey : "",
  );
  const forgotten = useRef<Remembered>(
    remembered?.projectKey === projectKey ? remembered.removed : new Map(),
  );
  useEffect(() => {
    const full = laidOut.current !== projectKey;
    if (full) forgotten.current = new Map();
    if (full && resources.length) laidOut.current = projectKey;
    const graph = buildGraph(
      resources,
      relations,
      selected,
      query,
      full ? "layered" : "grid",
    );
    // Another diagram: lines placed by hand on the old one mean nothing.
    if (
      full ||
      replacesDiagram(latest.current.nodes, graph.nodes, forgotten.current)
    ) {
      setBends({});
      latest.current.onReplaced?.();
    }
    setNodes((previous) => {
      if (full) return reuse(previous, decorate(graph.nodes));
      // Keep the places; only mostly new nodes (another branch, a large file
      // pasted) are laid out from scratch. Removed nodes are remembered.
      const placed = placeUpdate(
        previous,
        graph.nodes,
        graph.edges,
        forgotten.current,
      );
      return reuse(previous, decorate(placed));
    });
    setEdges((previous) =>
      sameEdges(previous, graph.edges) ? previous : graph.edges,
    );
    // The created resource went next to its first neighbor like any new
    // node; from now on it keeps its place like the rest.
    if (created && graph.nodes.some((node) => node.id === created))
      onPlaced?.(created);
  }, [
    resources,
    relations,
    selected,
    query,
    projectKey,
    created,
    onPlaced,
    setNodes,
    setEdges,
    decorate,
    reuse,
  ]);
  // The lines go around the cards, so they depend on the place of every node.
  // Typing seldom moves one: the same places and references keep the routes.
  const places = JSON.stringify([
    nodes.map((node) => [
      node.id,
      node.parentId,
      node.position.x,
      node.position.y,
      node.style?.width,
      node.style?.height,
      node.data.resource.label,
    ]),
    edges.map((edge) => [edge.id, edge.source, edge.target]),
  ]);
  const [route] = useState(createRouter);
  const routes = useMemo(
    () => withBends(route(nodes, edges), bends, nodes, edges),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `places` has all that a route uses
    [places, bends],
  );
  const clouds = useMemo(
    () => cloudFrames(nodes),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a region is the detail of a provider's card
    [places, resources],
  );
  // A line that did not change is the same object: React Flow skips it.
  const drawn = useRef(new Map<string, { edge: Edge; line: Edge }>());
  const drawnEdges = useMemo(() => {
    const over = bridges(
      routes,
      new Map(edges.map((edge) => [edge.id, edge.source])),
    );
    const next = new Map<string, { edge: Edge; line: Edge }>();
    for (const edge of edges) {
      const points = routes.get(edge.id) ?? [];
      const above = over.get(edge.id);
      const old = drawn.current.get(edge.id);
      next.set(
        edge.id,
        old?.edge === edge &&
          old.line.data?.points === points &&
          JSON.stringify(old.line.data?.over) === JSON.stringify(above)
          ? old
          : {
              edge,
              line: {
                ...edge,
                selectable: false,
                data: { ...edge.data, points, over: above },
              },
            },
      );
    }
    drawn.current = next;
    return [...next.values()].map(({ line }) => line);
  }, [edges, routes]);
  // Leaving the diagram (the code view unmounts it) and coming back keeps
  // the places of the same project.
  useEffect(() => {
    remembered = {
      projectKey,
      nodes,
      removed: forgotten.current,
      lines: bends,
    };
  }, [projectKey, nodes, bends]);
  // All of it in view; or, if it is too large for that and the chosen
  // resource would be left out, that one.
  const showAll = useEffectEvent(() => {
    const chosen = boxOf(getInternalNode(selected));
    const { clientWidth, clientHeight } = surface.current!;
    const { x, y, zoom } = getViewportForBounds(
      getNodesBounds(nodes),
      clientWidth,
      clientHeight,
      MIN_ZOOM,
      FIT.maxZoom,
      FIT.padding,
    );
    if (
      chosen &&
      (chosen.x * zoom + x < 0 ||
        chosen.y * zoom + y < 0 ||
        (chosen.x + chosen.width) * zoom + x > clientWidth ||
        (chosen.y + chosen.height) * zoom + y > clientHeight)
    )
      centerOn(selected);
    else void fitView({ ...FIT, duration: 250 });
  });
  useEffect(() => {
    const timer = window.setTimeout(() => showAll(), 160);
    return () => clearTimeout(timer);
  }, [resetKey]);
  return (
    <div
      ref={surface}
      className="graph-surface"
      data-testid="architecture-canvas"
      tabIndex={-1}
    >
      <Lines.Provider value={lineActions}>
        <ReactFlow
          nodes={nodes}
          edges={drawnEdges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={changeNodes}
          onEdgesChange={onEdgesChange}
          onNodeClick={(_, node) => onSelect(node.id)}
          onPaneClick={() => onSelect("")}
          // Moving a node is not choosing it: the inspector would show another.
          selectNodesOnDrag={false}
          onPaneContextMenu={(event) => {
            if (!onCreate) return;
            event.preventDefault();
            onCreate();
          }}
          fitView
          fitViewOptions={FIT}
          // Stacking comes from buildGraph(), also for selected nodes.
          zIndexMode="manual"
          onlyRenderVisibleElements={resources.length > 150}
          minZoom={MIN_ZOOM}
          maxZoom={1.75}
          nodesConnectable={false}
          deleteKeyCode={null}
          proOptions={{ hideAttribution: false }}
        >
          <Background
            color="var(--grid)"
            gap={22}
            size={1.2}
            variant={BackgroundVariant.Dots}
          />
          <ViewportPortal>
            {clouds.map(({ cloud, name, region, x, y, width, height }) => (
              <div
                key={cloud}
                className={`cloud-frame cloud-${cloud}`}
                data-testid={`cloud-${cloud}`}
                style={{
                  transform: `translate(${x}px, ${y}px)`,
                  width,
                  height,
                }}
              >
                <span className="cloud-name">
                  <strong>{name}</strong>
                  {region && <span>{region}</span>}
                </span>
              </div>
            ))}
          </ViewportPortal>
          {resources.length > MAP_FROM && (
            <MiniMap
              style={{ width: 118, height: 80 }}
              pannable
              zoomable
              position="bottom-right"
              nodeColor={(node) =>
                node.type === "scope" ? "var(--map-scope)" : "var(--map-node)"
              }
              maskColor="var(--map-mask)"
            />
          )}
        </ReactFlow>
      </Lines.Provider>
      {onCreate && (
        <button
          className="button-primary canvas-create"
          title="Crear recurso (N, o clic derecho en el lienzo)"
          onClick={onCreate}
        >
          <Plus size={15} /> Crear recurso
        </button>
      )}
      <div className="canvas-controls">
        <button
          className="zoom-control"
          aria-label="Alejar"
          title="Alejar"
          onClick={() => void zoomOut()}
        >
          <Minus size={16} />
        </button>
        <button
          className="zoom-control"
          aria-label="Acercar"
          title="Acercar"
          onClick={() => void zoomIn()}
        >
          <Plus size={16} />
        </button>
        <span className="zoom-control" />
        <button
          aria-label="Ajustar diagrama"
          title="Ajustar diagrama"
          onClick={() => void fitView({ ...FIT, duration: 250 })}
        >
          <Maximize size={16} />
        </button>
        {history && (
          <>
            <button
              aria-label="Deshacer"
              title={`Deshacer${history.undo ? `: ${history.undo}` : ""} (${MOD} Z)`}
              disabled={!history.undo}
              onClick={history.onUndo}
            >
              <Undo2 size={16} />
            </button>
            <button
              aria-label="Rehacer"
              title={`Rehacer${history.redo ? `: ${history.redo}` : ""} (${REDO_KEYS})`}
              disabled={!history.redo}
              onClick={history.onRedo}
            >
              <Redo2 size={16} />
            </button>
            <span />
          </>
        )}
        <button
          className="layout-button"
          onClick={() => {
            layout();
            window.setTimeout(
              () => void fitView({ ...FIT, duration: 250 }),
              60,
            );
          }}
        >
          <Workflow size={15} /> Ordenar
        </button>
        {canExport && (
          <button
            className="layout-button"
            aria-haspopup="menu"
            aria-expanded={exportOpen}
            disabled={!resources.length || !!exporting}
            title="Exportar el diagrama completo como imagen"
            onClick={() => setExportOpen((open) => !open)}
          >
            <Download size={15} />{" "}
            {exporting ? `Exportando ${exporting.toUpperCase()}…` : "Exportar"}
          </button>
        )}
        {exportOpen && (
          <div
            className="export-menu"
            role="menu"
            aria-label="Formato de exportación"
            onKeyDown={(event) => {
              if (event.key === "Escape") setExportOpen(false);
            }}
          >
            <button role="menuitem" onClick={() => void exportAs("svg")}>
              SVG <span>vectorial, con fuentes</span>
            </button>
            <button role="menuitem" onClick={() => void exportAs("png")}>
              PNG <span>imagen a 2×</span>
            </button>
          </div>
        )}
      </div>
      {exportError && (
        <div className="export-error" role="alert">
          {exportError}
          <button aria-label="Cerrar aviso" onClick={() => setExportError("")}>
            ×
          </button>
        </div>
      )}
      {!resources.length && (
        <div className="canvas-empty">
          <Network size={32} />
          <h3>Este proyecto no declara recursos todavía</h3>
          <p>
            Crea el primero aquí, o escríbelo en el código y aparecerá al
            momento.
          </p>
          {onCreate && (
            <button className="button-secondary" onClick={onCreate}>
              <Plus size={15} /> Crear el primer recurso
            </button>
          )}
        </div>
      )}
    </div>
  );
}
export function ArchitectureCanvas(props: Props) {
  return (
    <ReactFlowProvider>
      <Graph {...props} />
    </ReactFlowProvider>
  );
}
