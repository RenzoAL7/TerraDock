import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import type { Diagnostic, Resource } from "../lib/types";
import { useSuggestions } from "./useSuggestions";

/**
 * The words the app's editor colors (features/editor/monacoSetup.ts). The demo
 * does not load Monaco: it weighs more than the rest of the page, and its
 * inline styles would need a looser policy on the public site.
 */
const TOKENS =
  /(#.*$|\/\/.*$)|("(?:[^"\\]|\\.)*")|\b(resource|data|variable|output|locals|module|terraform|provider)\b|\b(true|false|null|var|local|each|count)\b|\b(\d+(?:\.\d+)?)\b|([{}[\]()])/g;
const KINDS = ["comment", "string", "keyword", "constant", "number", "bracket"];

function colored(text: string, ghostAt: number, ghost: string) {
  const parts: ReactNode[] = [];
  const add = (from: number, to: number, kind?: string) =>
    parts.push(
      <span key={from} className={kind && `hcl-${kind}`}>
        {text.slice(from, to)}
      </span>,
    );
  /** A piece of the line, with the suggestion in it if it goes there. */
  const piece = (from: number, to: number, kind?: string) => {
    if (!ghost || ghostAt < from || ghostAt >= to) return add(from, to, kind);
    if (ghostAt > from) add(from, ghostAt, kind);
    parts.push(faded);
    add(ghostAt, to, kind);
  };
  const faded = (
    <span key="ghost" className="demo-ghost">
      {ghost}
    </span>
  );
  let from = 0;
  for (const match of text.matchAll(TOKENS)) {
    const at = match.index;
    if (at > from) piece(from, at);
    from = at + match[0].length;
    piece(at, from, KINDS[match.slice(1).findIndex((group) => group)]);
  }
  if (from < text.length) piece(from, text.length);
  if (ghost && ghostAt >= text.length) parts.push(faded);
  return parts;
}

const Line = memo(function Line({
  number,
  text,
  state,
  ghostAt = 0,
  ghost = "",
}: {
  number: number;
  text: string;
  state: string;
  ghostAt?: number;
  ghost?: string;
}) {
  return (
    <span className={`demo-line ${state}`} data-line={number}>
      {colored(text, ghostAt, ghost)}
    </span>
  );
});

/** Offset where a line (from 1) starts. */
function lineStart(text: string, line: number) {
  let at = 0;
  for (let i = 1; i < line; i++) {
    const next = text.indexOf("\n", at);
    if (next < 0) break;
    at = next + 1;
  }
  return at;
}

/** A line to show; `focus` also puts the caret there. */
export interface Reveal {
  line: number;
  focus: boolean;
}

/**
 * A text field over its own colored copy. Both wrap the same way, so the
 * copy gives the height and the field gives the caret and the selection.
 */
export function DemoEditor({
  value,
  highlight,
  diagnostics,
  resources,
  reveal,
  onRevealed,
  onChange,
  onCursor,
}: {
  value: string;
  /** Lines of the resource chosen in the diagram. */
  highlight: { start: number; end: number } | null;
  diagnostics: Diagnostic[];
  /** What the example declares, to suggest it while typing. */
  resources: readonly Resource[];
  reveal: Reveal | null;
  onRevealed: () => void;
  onChange: (value: string) => void;
  onCursor: (line: number) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const copy = useRef<HTMLPreElement>(null);
  const [current, setCurrent] = useState(0);
  const cursor = useRef(0);
  const suggestions = useSuggestions(value, resources, field, copy, scroller);

  useEffect(() => {
    if (!reveal) return;
    const line = copy.current?.children[reveal.line - 1] as
      HTMLElement | undefined;
    const box = scroller.current;
    if (line && box) {
      const top = line.offsetTop;
      if (
        top < box.scrollTop ||
        top + line.offsetHeight > box.scrollTop + box.clientHeight
      )
        box.scrollTop = Math.max(0, top - box.clientHeight / 4);
    }
    if (reveal.focus && field.current) {
      const at = lineStart(field.current.value, reveal.line);
      field.current.focus({ preventScroll: true });
      field.current.setSelectionRange(at, at);
      setCurrent(reveal.line);
    }
    onRevealed();
  }, [reveal, onRevealed]);

  const { ghost } = suggestions;
  const errors = new Map(
    diagnostics.map((diagnostic) => [diagnostic.line, diagnostic.message]),
  );
  return (
    <div className="editor-content demo-editor" ref={scroller}>
      <div className="demo-code">
        <pre ref={copy} aria-hidden="true">
          {value.split("\n").map((text, index) => {
            const number = index + 1;
            const linked =
              highlight && number >= highlight.start && number <= highlight.end;
            return (
              <Line
                key={number}
                number={number}
                text={text}
                ghostAt={ghost?.line === number ? ghost.column : undefined}
                ghost={ghost?.line === number ? ghost.text : undefined}
                state={[
                  linked && "linked-resource-line",
                  number === current && "is-current",
                  errors.has(number) && "is-error",
                ]
                  .filter(Boolean)
                  .join(" ")}
              />
            );
          })}
        </pre>
        <textarea
          ref={field}
          id="demo-code"
          aria-label="Código Terraform del ejemplo"
          value={value}
          {...suggestions.field}
          onChange={(event) => {
            onChange(event.target.value);
            suggestions.typed((event.nativeEvent as InputEvent).inputType);
          }}
          onSelect={({
            currentTarget: { value, selectionStart, selectionEnd },
          }) => {
            suggestions.moved(selectionStart, selectionEnd);
            const line = value.slice(0, selectionStart).split("\n").length;
            setCurrent(line);
            if (line === cursor.current) return;
            cursor.current = line;
            onCursor(line);
          }}
          onBlur={() => {
            setCurrent(0);
            cursor.current = 0;
            suggestions.close();
          }}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
        />
        {suggestions.list}
      </div>
    </div>
  );
}
