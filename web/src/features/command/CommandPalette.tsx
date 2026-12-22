import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { searchCommands, type Command } from "./commands";

/** ⌘/Ctrl + K: jump to a resource or file, or run an action, by typing. */
export function CommandPalette({
  commands,
  onClose,
}: {
  commands: readonly Command[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const results = useMemo(
    () => searchCommands(commands, query),
    [commands, query],
  );
  const index = Math.min(active, results.length - 1);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [index, results]);
  const run = (command: Command | undefined) => {
    if (!command) return;
    onClose();
    command.run();
  };
  return (
    <dialog
      ref={ref}
      className="palette"
      aria-label="Buscar y ejecutar"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      <div className="palette-body">
        <div className="palette-input">
          <Search size={18} />
          <input
            autoFocus
            role="combobox"
            aria-label="Buscar recursos, archivos y acciones"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={
              results.length ? `palette-${index}` : undefined
            }
            placeholder="Busca un recurso, un archivo o una acción"
            value={query}
            spellCheck={false}
            autoComplete="off"
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={(event) => {
              const last = results.length - 1;
              if (event.key === "ArrowDown")
                setActive(index >= last ? 0 : index + 1);
              else if (event.key === "ArrowUp")
                setActive(index <= 0 ? last : index - 1);
              else if (event.key === "Enter") run(results[index]);
              else return;
              event.preventDefault();
            }}
          />
          <kbd>Esc</kbd>
        </div>
        <div
          className="palette-list"
          id="palette-list"
          role="listbox"
          aria-label="Resultados"
          ref={listRef}
        >
          {results.map((command, i) => (
            <div key={command.id} role="presentation">
              {!query.trim() && command.group !== results[i - 1]?.group && (
                <div className="palette-group" role="presentation">
                  {command.group}
                </div>
              )}
              <div
                id={`palette-${i}`}
                role="option"
                aria-selected={i === index}
                className="palette-option"
                onPointerMove={() => i !== index && setActive(i)}
                onClick={() => run(command)}
              >
                <span className="palette-icon">{command.icon}</span>
                <span className="palette-label">{command.label}</span>
                {command.detail && <code>{command.detail}</code>}
                {command.shortcut && <kbd>{command.shortcut}</kbd>}
              </div>
            </div>
          ))}
          {!results.length && (
            <p className="palette-empty">Nada coincide con «{query.trim()}».</p>
          )}
        </div>
      </div>
    </dialog>
  );
}
