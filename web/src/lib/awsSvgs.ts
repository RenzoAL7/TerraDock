/**
 * The SVG of each official AWS icon, as AWS publishes it: exported diagrams
 * carry it inside. Only exporting loads this module.
 */
const files = import.meta.glob<string>("../assets/aws/*.svg", {
  eager: true,
  query: "?raw",
  import: "default",
});

export const awsSvgs: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, svg]) => [
    path.replace(/^.*\/|\.svg$/g, ""),
    svg,
  ]),
);
