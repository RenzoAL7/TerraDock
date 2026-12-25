import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import type { Suggestion } from "../features/editor/completion";
import type { Resource } from "../lib/types";

type Engine = typeof import("../features/editor/completion");
/** The list weighs more than the editor: it comes when the editor is used. */
const loadEngine = () => import("../features/editor/completion");

interface Open {
  items: Suggestion[];
  from: number;
  to: number;
  active: number;
  /** Text and caret it was made for: with others, it is not valid. */
  text: string;
  caret: number;
  /** Characters that fit in a line. */
  columns: number;
}

/** The rest of the chosen suggestion, faded in the line of the caret. */
export interface Ghost {
  line: number;
  column: number;
  text: string;
}
function ghostOf(engine: Engine, open: Open): Ghost | null {
  const { items, active, from, to, text, caret, columns } = open;
  // What replaces the text after the caret does not continue it.
  if (to !== caret) return null;
  const left = engine.rest(items[active], text.slice(from, caret));
  const before = text.slice(0, caret).split("\n");
  const column = before[before.length - 1].length;
  const after = text.slice(caret).split("\n", 1)[0].length;
  // It never makes the line wrap: the field below would not.
  if (!left || column + left.length + after > columns) return null;
  return { line: before.length, column, text: left };
}

const LIST = "demo-suggestions";
/** Rows drawn at once: a list can have more than a thousand. */
const PAGE = 100;
const WIDTH = 380;
const HEIGHT = 270;

/** How many characters fit in a line of the copy. */
function columnsOf(copy: HTMLElement) {
  const line = copy.children[0];
  const context = document.createElement("canvas").getContext("2d");
  if (!line || !context) return 0;
  const { font, paddingLeft, paddingRight } = getComputedStyle(line);
  context.font = font;
  const width =
    line.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
  return Math.floor(width / context.measureText("0").width);
}

/** Where a character is on screen, measured on the colored copy. */
function placeOf(copy: HTMLElement, text: string, offset: number) {
  const before = text.slice(0, offset).split("\n");
  const line = copy.children[before.length - 1];
  if (!line) return null;
  const box = line.getBoundingClientRect();
  let column = before[before.length - 1].length;
  const start = {
    left: box.left + parseFloat(getComputedStyle(line).paddingLeft),
    top: box.top,
    bottom: box.top + 22,
  };
  if (!column) return start;
  // The right side of the character before: an empty range has no size in
  // every browser.
  const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (column > node.length) {
      column -= node.length;
      continue;
    }
    const range = document.createRange();
    range.setStart(node, column - 1);
    range.setEnd(node, column);
    const rects = range.getClientRects();
    const { right, top, bottom } = rects[rects.length - 1] ?? box;
    return { left: right, top, bottom };
  }
  return start;
}

/**
 * The suggestions of the app's editor for a plain text field: the same keys as
 * Visual Studio Code, over a list that a screen reader can follow.
 */
export function useSuggestions(
  value: string,
  resources: readonly Resource[],
  field: RefObject<HTMLTextAreaElement | null>,
  copy: RefObject<HTMLElement | null>,
  scroller: RefObject<HTMLElement | null>,
) {
  const engine = useRef<Engine | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const [shown, setShown] = useState(PAGE);
  const list = useRef<HTMLDivElement>(null);
  const accepting = useRef(false);
  const declared = useRef(resources);
  declared.current = resources;
  const close = useCallback(() => setOpen(null), []);

  const suggest = useCallback(
    (explicit = false) => {
      const box = field.current;
      if (!box) return;
      if (!engine.current) {
        const { value, selectionStart } = box;
        void loadEngine().then(
          (loaded) => {
            engine.current = loaded;
            if (box.value === value && box.selectionStart === selectionStart)
              suggest(explicit);
          },
          // Without a connection the editor still works, without suggestions.
          () => undefined,
        );
        return;
      }
      const { value: text, selectionStart: caret, selectionEnd } = box;
      const found =
        caret === selectionEnd
          ? engine.current.complete(text, caret, declared.current, explicit)
          : null;
      const items = found
        ? engine.current.matching(found, text, caret, explicit)
        : [];
      setShown(PAGE);
      setOpen(
        found && items.length
          ? {
              items,
              from: found.from,
              to: found.to,
              active: 0,
              text,
              caret,
              columns: copy.current ? columnsOf(copy.current) : 0,
            }
          : null,
      );
    },
    [field, copy],
  );

  const accept = (item: Suggestion) => {
    const box = field.current;
    if (!box || !open) return;
    const line = open.text.slice(
      open.text.lastIndexOf("\n", open.from - 1) + 1,
      open.from,
    );
    const indent = /^\s*/.exec(line)![0];
    const indented = (text: string) => text.replaceAll("\n", `\n${indent}`);
    const text = indented(item.insert);
    const caret = open.from + indented(item.insert.slice(0, item.caret)).length;
    accepting.current = true;
    box.focus({ preventScroll: true });
    box.setSelectionRange(open.from, open.to);
    // The only way to write in a field that Ctrl+Z can undo.
    if (!document.execCommand("insertText", false, text)) {
      box.setRangeText(text, open.from, open.to, "end");
      box.dispatchEvent(new Event("input", { bubbles: true }));
    }
    // After the type of a new block, its name: ready to write another.
    const name = /^" "nombre"/.test(box.value.slice(caret)) ? caret + 3 : 0;
    if (item.kind === "type" && name) box.setSelectionRange(name, name + 6);
    else box.setSelectionRange(caret, caret);
    accepting.current = false;
    setOpen(null);
    if (item.more) suggest();
  };

  // The code changed from outside: the inspector, undo, another example.
  const stale = open && open.text !== value;
  useEffect(() => {
    if (stale) setOpen(null);
  }, [stale]);

  // Under the word being written, or over it if there is no room.
  useLayoutEffect(() => {
    const box = list.current;
    if (!open || !box) return;
    const place = () => {
      const at = copy.current && placeOf(copy.current, open.text, open.from);
      const pane = scroller.current?.getBoundingClientRect();
      if (!at || !pane) return;
      const bottom = window.visualViewport?.height ?? window.innerHeight;
      const width = Math.min(WIDTH, document.documentElement.clientWidth - 16);
      const above =
        bottom - at.bottom < Math.min(HEIGHT, box.offsetHeight + 8) &&
        at.top > bottom - at.bottom;
      const room = Math.min(HEIGHT, (above ? at.top : bottom - at.bottom) - 8);
      box.style.width = `${width}px`;
      box.style.maxHeight = `${room}px`;
      box.style.left = `${Math.max(8, Math.min(at.left - 10, document.documentElement.clientWidth - width - 8))}px`;
      box.style.top = above ? "auto" : `${at.bottom + 2}px`;
      box.style.bottom = above
        ? `${window.innerHeight - at.top + 2}px`
        : "auto";
      // Out of sight with its line.
      box.style.visibility =
        at.bottom < pane.top || at.top > pane.bottom ? "hidden" : "visible";
    };
    place();
    const pane = scroller.current;
    pane?.addEventListener("scroll", place);
    window.addEventListener("resize", place);
    // A notice over the editor pushes the line down.
    const resized = new ResizeObserver(place);
    if (pane) resized.observe(pane);
    return () => {
      resized.disconnect();
      pane?.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    };
  }, [open, copy, scroller]);
  const active = open?.active ?? 0;
  useLayoutEffect(() => {
    list.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [active, shown, open?.items]);

  const move = (to: number) => {
    if (!open) return;
    const next = Math.max(0, Math.min(open.items.length - 1, to));
    setShown((rows) => Math.max(rows, next + 20));
    setOpen({ ...open, active: next });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const { key, ctrlKey, metaKey, altKey, shiftKey } = event;
    if (event.nativeEvent.isComposing) return;
    if (
      (ctrlKey && event.code === "Space") ||
      ((ctrlKey || metaKey) && !shiftKey && key.toLowerCase() === "i")
    ) {
      event.preventDefault();
      suggest(true);
      return;
    }
    if (!open || stale || ctrlKey || metaKey || altKey || shiftKey) return;
    const last = open.items.length - 1;
    switch (key) {
      case "ArrowDown":
        move(active === last ? 0 : active + 1);
        break;
      case "ArrowUp":
        move(active ? active - 1 : last);
        break;
      case "PageDown":
        move(active + 7);
        break;
      case "PageUp":
        move(active - 7);
        break;
      case "Enter":
      case "Tab":
        accept(open.items[active]);
        break;
      case "Escape":
        event.stopPropagation();
        close();
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  const visible = !!open && !stale;
  const info = visible ? open.items[active].info : undefined;
  return {
    field: {
      "aria-autocomplete": "list" as const,
      "aria-controls": visible ? LIST : undefined,
      "aria-activedescendant": visible ? `${LIST}-${active}` : undefined,
      onKeyDown,
      onFocus: () => {
        void loadEngine().then(
          (loaded) => (engine.current = loaded),
          () => undefined,
        );
      },
    },
    /** After the text changed by hand. */
    typed: (inputType: string | undefined) => {
      if (accepting.current) return;
      if (inputType === "insertText") suggest();
      else if (inputType?.startsWith("deleteContent") && open) suggest();
      else close();
    },
    /** After the caret moved. */
    moved: (start: number, end: number) => {
      if (open && (start !== open.caret || end !== open.caret)) close();
    },
    close,
    ghost: visible && engine.current ? ghostOf(engine.current, open) : null,
    list:
      visible &&
      createPortal(
        <div
          className="demo-suggestions"
          ref={list}
          // Choosing with the mouse keeps the caret in the text.
          onMouseDown={(event) => event.preventDefault()}
        >
          <div
            role="listbox"
            id={LIST}
            aria-label="Sugerencias"
            onScroll={({ currentTarget: { scrollTop, scrollHeight } }) => {
              if (scrollTop + 2 * HEIGHT > scrollHeight)
                setShown((rows) =>
                  rows < open.items.length ? rows + PAGE : rows,
                );
            }}
          >
            {open.items.slice(0, shown).map((item, index) => (
              <div
                role="option"
                id={`${LIST}-${index}`}
                key={item.label}
                aria-selected={index === active}
                onClick={() => accept(item)}
              >
                <span>{item.label}</span>
                {item.detail && <small>{item.detail}</small>}
              </div>
            ))}
          </div>
          {info && <p>{info}</p>}
        </div>,
        document.body,
      ),
  };
}
