/** Terraform code with the colors of the editor. */
export function Hcl({ code }: { code: string }) {
  return code.split(/("[^"]*"?|\bresource\b|#.*)/g).map((part, index) => (
    <span
      className={
        part.startsWith('"')
          ? "syntax-string"
          : part.startsWith("#")
            ? "syntax-comment"
            : part === "resource"
              ? "syntax-keyword"
              : undefined
      }
      key={index}
    >
      {part}
    </span>
  ));
}
