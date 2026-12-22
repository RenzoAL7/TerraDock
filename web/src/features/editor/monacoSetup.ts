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
    { token: "keyword", foreground: "B7AAFF" },
    { token: "string", foreground: "8FE3BC" },
    { token: "comment", foreground: "7880AC" },
    { token: "number", foreground: "FFC48A" },
    { token: "constant", foreground: "7FD1FF" },
    { token: "type", foreground: "7FD1FF" },
  ],
  colors: {
    "editor.background": "#0C0E22",
    "editor.foreground": "#DFE2F7",
    "editorLineNumber.foreground": "#5C6390",
    "editorLineNumber.activeForeground": "#A9AFD3",
    "editor.selectionBackground": "#3A2F8A",
    "editor.lineHighlightBackground": "#12152F",
    "editor.lineHighlightBorder": "#00000000",
    "editorCursor.foreground": "#B7AAFF",
    "editorIndentGuide.background1": "#1E2144",
    "editorWidget.background": "#151838",
    "editorWidget.border": "#2C3060",
    "scrollbarSlider.background": "#8188B333",
    "scrollbarSlider.hoverBackground": "#8188B355",
  },
});
monaco.editor.defineTheme("terradock-light", {
  base: "vs",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "5538D6" },
    { token: "string", foreground: "0B6B45" },
    { token: "comment", foreground: "666C92" },
    { token: "number", foreground: "9A4A00" },
    { token: "constant", foreground: "0A5F9E" },
    { token: "type", foreground: "0A5F9E" },
  ],
  colors: {
    "editor.background": "#FFFFFF",
    "editor.foreground": "#1D2040",
    "editorLineNumber.foreground": "#8A8FB0",
    "editorLineNumber.activeForeground": "#4D5275",
    "editor.selectionBackground": "#D9D2FF",
    "editor.lineHighlightBackground": "#F4F5FB",
    "editor.lineHighlightBorder": "#00000000",
    "editorCursor.foreground": "#5538D6",
  },
});

export { monaco };
