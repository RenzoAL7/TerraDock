// Local Monaco setup shared by the code editor and the conflict diff: the
// bundled copy (no CDN), its worker, the HCL tokenizer and the theme.
import { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor/editor/editor.api.js";
// editor.api brings no editing features: these are the ones offered here.
// Without them ⌘/Ctrl + F would do nothing and the search text would be typed
// into the file.
import "monaco-editor/features/codicon/register.js";
import "monaco-editor/features/find/register.js";
import "monaco-editor/features/comment/register.js";
import "monaco-editor/features/bracketMatching/register.js";
import "monaco-editor/features/linesOperations/register.js";
import "monaco-editor/features/multicursor/register.js";
import "monaco-editor/features/wordOperations/register.js";
import "monaco-editor/features/cursorUndo/register.js";
import "monaco-editor/features/snippet/register.js";
// Not features/suggest: that one only has the inline suggestions.
import "monaco-editor/editor/contrib/suggest/browser/suggestController.js";
// The chosen suggestion, faded after the caret (`suggest.preview`).
import "monaco-editor/features/inlineCompletions/register.js";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco });
monaco.languages.register({ id: "terradock-hcl" });
monaco.languages.setLanguageConfiguration("terradock-hcl", {
  comments: { lineComment: "#", blockComment: ["/*", "*/"] },
  brackets: [
    ["{", "}"],
    ["[", "]"],
    ["(", ")"],
  ],
  autoClosingPairs: [],
});
monaco.languages.setMonarchTokensProvider("terradock-hcl", {
  tokenizer: {
    root: [
      [/#.*$/, "comment"],
      [/\/\/.*$/, "comment"],
      [/\/\*/, "comment", "@comment"],
      [/"([^"\\]|\\.)*"/, "string"],
      [
        /\b(resource|data|variable|output|locals|module|terraform|provider)\b/,
        "keyword",
      ],
      [/\b(true|false|null)\b/, "constant"],
      [/\b\d+(\.\d+)?\b/, "number"],
      [/\b(var|local|each|count)\b/, "type"],
      [/[{}[\]()]/, "delimiter.bracket"],
      [/=/, "operator"],
    ],
    comment: [
      [/[^/*]+/, "comment"],
      [/\*\//, "comment", "@pop"],
      [/[/*]/, "comment"],
    ],
  },
});
monaco.editor.defineTheme("terradock-dark", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "92B9E2" },
    { token: "string", foreground: "8FCFAE" },
    { token: "comment", foreground: "858C99" },
    { token: "number", foreground: "E0A878" },
    { token: "constant", foreground: "8CC8D8" },
    { token: "type", foreground: "8CC8D8" },
  ],
  colors: {
    "editor.background": "#181B20",
    "editor.foreground": "#DDE1E7",
    "editorLineNumber.foreground": "#666D79",
    "editorLineNumber.activeForeground": "#B2B8C2",
    "editor.selectionBackground": "#2F4660",
    "editor.lineHighlightBackground": "#1F2329",
    "editor.lineHighlightBorder": "#00000000",
    "editorCursor.foreground": "#ECEEF1",
    "editorIndentGuide.background1": "#2A2E36",
    "editorWidget.background": "#1F2329",
    "editorWidget.border": "#30353E",
    "editorSuggestWidget.background": "#1F2329",
    "editorSuggestWidget.border": "#30353E",
    "editorSuggestWidget.foreground": "#DDE1E7",
    "editorSuggestWidget.selectedBackground": "#2F4660",
    "editorSuggestWidget.selectedForeground": "#ECEEF1",
    "editorSuggestWidget.highlightForeground": "#92B9E2",
    "editorSuggestWidget.focusHighlightForeground": "#A9CBEE",
    "scrollbarSlider.background": "#8E95A133",
    "scrollbarSlider.hoverBackground": "#8E95A155",
    "editorBracketHighlight.foreground1": "#B2B8C2",
    "editorBracketHighlight.foreground2": "#92B9E2",
    "editorBracketHighlight.foreground3": "#8CC8D8",
  },
});
monaco.editor.defineTheme("terradock-light", {
  base: "vs",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "2B629C" },
    { token: "string", foreground: "19704A" },
    { token: "comment", foreground: "69717F" },
    { token: "number", foreground: "9A5210" },
    { token: "constant", foreground: "0F6B7A" },
    { token: "type", foreground: "0F6B7A" },
  ],
  colors: {
    "editor.background": "#FFFFFF",
    "editor.foreground": "#16191F",
    "editorLineNumber.foreground": "#8A919E",
    "editorLineNumber.activeForeground": "#4B5361",
    "editor.selectionBackground": "#CFE0F1",
    "editor.lineHighlightBackground": "#F5F6F8",
    "editor.lineHighlightBorder": "#00000000",
    "editorCursor.foreground": "#16191F",
    "editorSuggestWidget.background": "#FFFFFF",
    "editorSuggestWidget.border": "#D9DDE3",
    "editorSuggestWidget.foreground": "#16191F",
    "editorSuggestWidget.selectedBackground": "#CFE0F1",
    "editorSuggestWidget.selectedForeground": "#16191F",
    "editorSuggestWidget.highlightForeground": "#2B629C",
    "editorSuggestWidget.focusHighlightForeground": "#1F4F82",
    "editorBracketHighlight.foreground1": "#4B5361",
    "editorBracketHighlight.foreground2": "#2B629C",
    "editorBracketHighlight.foreground3": "#0F6B7A",
  },
});

export { monaco };
