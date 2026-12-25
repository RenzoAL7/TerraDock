import { useMemo, useState } from "react";
import { ChevronRight, FileCode2, Search, X } from "lucide-react";
import type { Resource, SourceFile } from "../../lib/types";
import { ResourceIcon } from "../architecture/ArchitectureCanvas";
import { shortType } from "../architecture/graph";
import { groupResources } from "./groups";

export function Explorer({
  resources,
  files,
  selected,
  activeFile,
  draftFiles,
  query,
  onQuery,
  onResource,
  onFile,
}: {
  resources: Resource[];
  /** Listed under the resources; none hides the section. */
  files: SourceFile[];
  selected: string;
  /** File open in the editor, when the editor is on screen. */
  activeFile: string;
  draftFiles: ReadonlySet<string>;
  query: string;
  onQuery: (query: string) => void;
  onResource: (id: string) => void;
  onFile: (path: string) => void;
}) {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const visible = useMemo(() => {
    const text = query.toLowerCase();
    return resources.filter((r) =>
      `${r.id} ${r.label} ${r.file}`.toLowerCase().includes(text),
    );
  }, [resources, query]);
  const groups = useMemo(() => groupResources(visible), [visible]);
  const toggle = (name: string) =>
    setClosed((current) => {
      const next = new Set(current);
      if (!next.delete(name)) next.add(name);
      return next;
    });
  return (
    <aside className="explorer" aria-label="Explorador">
      <div className="search-field">
        <Search size={15} />
        <input
          aria-label="Buscar recursos"
          placeholder="Filtrar recursos"
          value={query}
          spellCheck={false}
          onChange={(e) => onQuery(e.target.value)}
        />
        {query && (
          <button aria-label="Quitar filtro" onClick={() => onQuery("")}>
            <X size={14} />
          </button>
        )}
      </div>
      <div className="explorer-scroll">
        {groups.map((group) => {
          // A search shows every match, even inside a closed section.
          const open = !!query || !closed.has(group.name);
          return (
            <section key={group.name}>
              <button
                className="explorer-group"
                aria-expanded={open}
                onClick={() => toggle(group.name)}
              >
                <ChevronRight size={14} />
                {group.name}
                {!open && <span>{group.resources.length}</span>}
              </button>
              {open &&
                group.resources.map((r) => (
                  <button
                    data-testid={`resource-${r.id}`}
                    key={r.id}
                    className={`explorer-resource ${selected === r.id ? "active" : ""}`}
                    title={`${shortType(r.type)} · ${r.id}`}
                    onClick={() => onResource(r.id)}
                  >
                    <span className={`tree-icon cat-${r.category}`}>
                      <ResourceIcon resource={r} size={20} />
                    </span>
                    <span className="explorer-name">{r.label || r.name}</span>
                  </button>
                ))}
            </section>
          );
        })}
        {!visible.length && (
          <p className="search-empty">
            {query
              ? `Ningún recurso coincide con «${query}».`
              : "Este proyecto no declara recursos todavía."}
          </p>
        )}
      </div>
      {files.length > 0 && (
        <div className="explorer-files">
          <h2>Archivos</h2>
          <div>
            {files.map((f) => (
              <button
                className={`explorer-file ${activeFile === f.path ? "active" : ""}`}
                key={f.path}
                onClick={() => onFile(f.path)}
              >
                <FileCode2 size={15} />
                <span>{f.path}</span>
                {draftFiles.has(f.path) && (
                  <i className="draft-dot" title="Con cambios sin guardar" />
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
