import { useCallback, useEffect, useRef, useState } from "react";
import Editor from "@monaco-editor/react";
import type { Diagnostic, Resource } from "../../lib/types";
import { Echoes } from "./echo";
import { minimalEdit } from "./minimalEdit";
import { monaco } from "./monacoSetup";
import { PendingReveal } from "./reveal";
import { suggestFrom } from "./suggest";
import { useTheme } from "../../app/theme";

/** Apply a change from outside as one minimal, undoable edit. */
function applyEdit(
  editor: monaco.editor.IStandaloneCodeEditor,
  model: monaco.editor.ITextModel,
  current: string,
  next: string,
) {
  const edit = minimalEdit(current, next);
  editor.pushUndoStop();
  editor.executeEdits("terradock", [
    {
      range: monaco.Range.fromPositions(
        model.getPositionAt(edit.start),
        model.getPositionAt(edit.end),
      ),
      text: edit.text,
      forceMoveMarkers: true,
    },
  ]);
  editor.pushUndoStop();
}

export default function CodeEditor({
  path,
  value,
  line,
  revealKey = 0,
  diagnostics,
  resources,
  onChange,
  onSave,
  onCursor,
  highlight,
  readOnly = false,
}: {
  path: string;
  value: string;
  line: number;
  /** Changes whenever `line` must be revealed again, even if unchanged. */
  revealKey?: number;
  diagnostics: Diagnostic[];
  /** What the project declares, to suggest it while typing. */
  resources: readonly Resource[];
  onChange: (value: string) => void;
  onSave: () => void;
  /** Called when the user (not the program) moves the caret. */
  onCursor?: (line: number) => void;
  /** Lines of the resource selected in the diagram, inclusive. */
  highlight?: { start: number; end: number } | null;
  readOnly?: boolean;
}) {
  const theme = useTheme();
  useEffect(() => suggestFrom(resources), [resources]);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const decorations = useRef<monaco.editor.IEditorDecorationsCollection | null>(
    null,
  );
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const lineRef = useRef(line);
  lineRef.current = line;
  const onCursorRef = useRef(onCursor);
  onCursorRef.current = onCursor;
  const start = highlight?.start ?? 0,
    end = highlight?.end ?? 0;
  const applyHighlight = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    decorations.current ??= editor.createDecorationsCollection();
    decorations.current.set(
      start > 0
        ? [
            {
              range: new monaco.Range(start, 1, Math.max(start, end), 1),
              options: {
                isWholeLine: true,
                className: "linked-resource-line",
                linesDecorationsClassName: "linked-resource-gutter",
              },
            },
          ]
        : [],
    );
  }, [start, end]);
  useEffect(applyHighlight, [applyHighlight, value]);
  const updateMarkers = useCallback(() => {
    const model = editorRef.current?.getModel();
    if (!model) return;
    monaco.editor.setModelMarkers(
      model,
      "terradock",
      diagnostics
        .filter((d) => d.file === path)
        .map((d) => ({
          severity:
            d.severity === "error"
              ? monaco.MarkerSeverity.Error
              : monaco.MarkerSeverity.Warning,
          message: d.message,
          startLineNumber: d.line,
          endLineNumber: d.line,
          startColumn: 1,
          endColumn: 120,
        })),
    );
  }, [diagnostics, path]);
  useEffect(updateMarkers, [updateMarkers]);
  // Apply external changes (inspector edits, saves, external files) as a
  // minimal edit, so scroll position, cursor and undo history survive.
  const valueRef = useRef(value);
  valueRef.current = value;
  const [echoes] = useState(() => new Echoes());
  const applying = useRef(false);
  const [pendingReveal] = useState(() => new PendingReveal());
  const revealAt = useCallback(
    (editor: monaco.editor.IStandaloneCodeEditor, target: number) => {
      if (target === 0) return;
      editor.revealLineInCenter(target);
      editor.setPosition({ lineNumber: target, column: 1 });
    },
    [],
  );
  const syncValue = useCallback(() => {
    const editor = editorRef.current,
      model = editor?.getModel();
    if (!editor || !model) return;
    const next = valueRef.current,
      current = model.getValue();
    if (!echoes.receive(next) && current !== next) {
      applying.current = true;
      applyEdit(editor, model, current, next);
      applying.current = false;
    }
    // A line asked for before this text arrived exists now.
    revealAt(editor, pendingReveal.take(model.getLineCount()));
  }, [echoes, pendingReveal, revealAt]);
  useEffect(syncValue, [syncValue, value]);
  // After syncing the value: a line added by the same update (a resource
  // created from the diagram) must exist before it is revealed. If it does
  // not exist yet, the next sync reveals it.
  useEffect(() => {
    const editor = editorRef.current,
      model = editor?.getModel();
    if (editor && model)
      revealAt(editor, pendingReveal.request(line, model.getLineCount()));
  }, [line, path, revealKey, pendingReveal, revealAt]);
  return (
    <Editor
      path={path}
      language="terradock-hcl"
      theme={`terradock-${theme}`}
      defaultValue={value}
      onChange={(v = "") => {
        if (!applying.current) echoes.send(v);
        onChange(v);
      }}
      loading={<div className="editor-loading">Abriendo editor local…</div>}
      onMount={(editor) => {
        editorRef.current = editor;
        syncValue();
        updateMarkers();
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () =>
          onSaveRef.current(),
        );
        editor.onDidChangeCursorPosition((event) => {
          if (event.source === "api" || event.source === "modelChange") return;
          onCursorRef.current?.(event.position.lineNumber);
        });
        decorations.current = editor.createDecorationsCollection();
        applyHighlight();
        // The first layout happens after mount; scroll once it has a size.
        // Only scroll: moving the caret here could drop a user selection.
        const once = editor.onDidLayoutChange(() => {
          once.dispose();
          if (lineRef.current > 0 && !editor.hasTextFocus())
            editor.revealLineInCenter(lineRef.current);
        });
        if (line > 0) editor.revealLineInCenter(line);
      }}
      options={{
        automaticLayout: true,
        minimap: { enabled: false },
        fontFamily: "Geist Mono, monospace",
        fontSize: 13,
        lineHeight: 22,
        padding: { top: 14, bottom: 14 },
        scrollBeyondLastLine: false,
        wordWrap: "on",
        tabSize: 2,
        renderLineHighlight: "line",
        smoothScrolling: true,
        ariaLabel: `Código Terraform ${path.split("/").pop()}`,
        fixedOverflowWidgets: true,
        // Types and sizes are written inside quotes.
        quickSuggestions: { other: true, strings: true, comments: false },
        wordBasedSuggestions: "off",
        acceptSuggestionOnEnter: "smart",
        suggest: {
          showStatusBar: false,
          preview: true,
          snippetsPreventQuickSuggestions: false,
        },
        readOnly,
      }}
    />
  );
}
