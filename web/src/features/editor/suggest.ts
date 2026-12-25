// Shows the suggestions of completion.ts in Monaco, as VS Code does.
import type { Resource } from "../../lib/types";
import { complete, type Suggestion } from "./completion";
import { monaco } from "./monacoSetup";

let resources: readonly Resource[] = [];
/** What the open project declares, in all its files. */
export function suggestFrom(declared: readonly Resource[]) {
  resources = declared;
}

const { CompletionItemKind, CompletionItemInsertTextRule } = monaco.languages;
const KINDS: Record<Suggestion["kind"], monaco.languages.CompletionItemKind> = {
  value: CompletionItemKind.EnumMember,
  argument: CompletionItemKind.Property,
  block: CompletionItemKind.Module,
  reference: CompletionItemKind.Reference,
  type: CompletionItemKind.Class,
  function: CompletionItemKind.Function,
};

/** The text with the caret inside, in the syntax of Monaco's snippets. */
function snippet({ insert, caret }: Suggestion) {
  const literal = (text: string) => text.replace(/[\\$}]/g, "\\$&");
  return `${literal(insert.slice(0, caret))}$0${literal(insert.slice(caret))}`;
}

// After choosing one, the next: as if it had been typed, so nothing opens
// where there is nothing precise to offer.
const NEXT = "terradock.suggestNext";
let typed = false;
monaco.editor.registerCommand(NEXT, () => {
  typed = true;
  monaco.editor
    .getEditors()
    .find((editor) => editor.hasTextFocus())
    ?.trigger("terradock", "editor.action.triggerSuggest", { auto: true });
});

/** After the type of a new block, its name: ready to write another. */
const NAME = "terradock.nameBlock";
monaco.editor.registerCommand(NAME, () => {
  const editor = monaco.editor.getEditors().find((e) => e.hasTextFocus());
  const at = editor?.getPosition();
  const line = at && editor?.getModel()?.getLineContent(at.lineNumber);
  if (!line || !line.startsWith('" "nombre"', at.column - 1)) return;
  const from = at.column + 3;
  editor!.setSelection(
    new monaco.Range(at.lineNumber, from, at.lineNumber, from + 6),
  );
});

monaco.languages.registerCompletionItemProvider("terradock-hcl", {
  triggerCharacters: ['"', ".", "-", " ", "["],
  provideCompletionItems(model, position, context) {
    const explicit =
      !typed &&
      context.triggerKind === monaco.languages.CompletionTriggerKind.Invoke;
    typed = false;
    const found = complete(
      model.getValue(monaco.editor.EndOfLinePreference.TextDefined),
      model.getOffsetAt(position),
      resources,
      explicit,
    );
    if (!found) return { suggestions: [] };
    const range = monaco.Range.fromPositions(
      model.getPositionAt(found.from),
      model.getPositionAt(found.to),
    );
    return {
      suggestions: found.items.map((item, index) => ({
        label: { label: item.label, description: item.detail },
        kind: KINDS[item.kind],
        documentation: item.info,
        insertText: item.caret === undefined ? item.insert : snippet(item),
        insertTextRules:
          item.caret === undefined
            ? undefined
            : CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        sortText: String(index).padStart(5, "0"),
        command: item.more
          ? { id: NEXT, title: "" }
          : item.kind === "type"
            ? { id: NAME, title: "" }
            : undefined,
      })),
    };
  },
});
