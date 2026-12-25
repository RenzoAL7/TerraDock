/**
 * Where a position of a Terraform file is: enough to know what can be written
 * there, also in a file with errors, which is how a file is while typing.
 */
export interface HclContext {
  /** Block around the position: "aws_instance.root_block_device", "" outside. */
  path: string;
  /** The argument whose value is being written, if any. */
  attribute?: string;
  /** Directly in a block (or outside all): where its arguments go. */
  inBody: boolean;
  /** Inside the brackets of a list. */
  inList: boolean;
  /** Start of the text inside the quotes, when the position is in a string. */
  string?: number;
  /** What the statement says before the position (or before its quotes). */
  statement: string;
  /** Offset where the innermost block starts, for what it already declares. */
  body: number;
}

type Frame = {
  kind: "body" | "object" | "list" | "group" | "string" | "template";
  /** Start of the statement being read inside this frame. */
  start: number;
  /** Where the frame itself starts: `start` moves on with each statement. */
  opened: number;
  path: string;
  /** Block that a `dynamic` one repeats: its `content` is that block. */
  repeats?: string;
};

const BLOCK = /^\s*([\w-]+)((?:\s+(?:"[^"\n]*"|[\w-]+))*)\s*$/;
const HEREDOC = /<<-?([\w-]+)[^\n]*\n/y;

function blockFrame(parent: Frame, statement: string, start: number) {
  const match = BLOCK.exec(statement);
  if (!match || statement.includes("=")) return undefined;
  const [, name, rest] = match;
  const labels = [...rest.matchAll(/"([^"]*)"|([\w-]+)/g)].map(
    (label) => label[1] ?? label[2],
  );
  let path = parent.path ? `${parent.path}.${name}` : name;
  let repeats: string | undefined;
  if (!parent.path) {
    if (name === "resource") path = labels[0] ?? "";
    else if (name === "data" || name === "provider")
      path = `${name}.${labels[0] ?? ""}`;
  } else if (parent.repeats && name === "content") path = parent.repeats;
  else if (name === "dynamic") repeats = `${parent.path}.${labels[0] ?? ""}`;
  return {
    kind: "body",
    start,
    opened: start,
    path,
    repeats,
  } satisfies Frame;
}

/** Undefined inside a comment or a heredoc, where nothing is suggested. */
export function contextAt(
  text: string,
  offset: number,
): HclContext | undefined {
  const frames: Frame[] = [{ kind: "body", start: 0, opened: 0, path: "" }];
  const top = () => frames[frames.length - 1];
  const push = (kind: Frame["kind"], start: number) =>
    frames.push({ kind, start, opened: start, path: top().path });
  const close = (...kinds: Frame["kind"][]) => {
    if (frames.length > 1 && kinds.includes(top().kind)) frames.pop();
  };
  let at = 0;
  while (at < offset) {
    const char = text[at],
      frame = top();
    if (frame.kind === "string") {
      if (char === "\\") at += 2;
      else if (char === '"' || char === "\n") {
        // One left open ends at the line break, which the block has to see.
        frames.pop();
        if (char === '"') at++;
      } else if (/^(\$\$|%%)\{/.test(text.slice(at, at + 3))) at += 3;
      else if (/^[$%]\{/.test(text.slice(at, at + 2))) {
        at += 2;
        push("template", at);
      } else at++;
      continue;
    }
    if (char === "#" || (char === "/" && text[at + 1] === "/")) {
      const end = text.indexOf("\n", at);
      if (end < 0 || end >= offset) return undefined;
      at = end;
      continue;
    }
    if (char === "/" && text[at + 1] === "*") {
      const end = text.indexOf("*/", at + 2);
      if (end < 0 || end + 2 > offset) return undefined;
      at = end + 2;
      continue;
    }
    if (char === "<" && text[at + 1] === "<") {
      HEREDOC.lastIndex = at;
      const match = HEREDOC.exec(text);
      if (match) {
        const from = at + match[0].length;
        const end = new RegExp(`^[ \\t]*${match[1]}[ \\t]*$`, "m").exec(
          text.slice(from),
        );
        if (!end || from + end.index + end[0].length > offset) return undefined;
        at = from + end.index + end[0].length;
        continue;
      }
    }
    at++;
    switch (char) {
      case '"':
        push("string", at);
        break;
      case "{": {
        const statement = text.slice(frame.start, at - 1);
        const block = frame.kind === "body" && blockFrame(frame, statement, at);
        if (block) frames.push(block);
        else push("object", at);
        break;
      }
      case "[":
        push("list", at);
        break;
      case "(":
        push("group", at);
        break;
      case "}": {
        const wasBody = frame.kind === "body";
        close("body", "object", "template");
        if (wasBody) top().start = at;
        break;
      }
      case "]":
        close("list");
        break;
      case ")":
        close("group");
        break;
      case ",":
        if (frame.kind === "object") frame.start = at;
        break;
      case "\n":
        // An interpolation left open ends with its string, at the line break.
        if (frame.kind === "template") frames.length -= 2;
        if (/^(body|object)$/.test(top().kind)) top().start = at;
        break;
    }
  }

  const inner = top();
  const string = inner.kind === "string" ? inner.start : undefined;
  const container = string === undefined ? inner : frames[frames.length - 2];
  const end = string === undefined ? offset : string - 1;
  // Out of lists and functions, the statement that holds them.
  let level = frames.indexOf(container);
  while (level > 0 && !/^(body|object)$/.test(frames[level].kind)) level--;
  const holder = frames[level];
  const body = [...frames].reverse().find((frame) => frame.kind === "body")!;
  return {
    path: holder.kind === "body" ? holder.path : "",
    attribute: /^\s*"?([\w-]+)"?\s*[=:]/.exec(
      text.slice(holder.start, end),
    )?.[1],
    inBody: container.kind === "body",
    inList: container.kind === "list",
    string,
    statement: text.slice(holder.start, end),
    body: body.opened,
  };
}
