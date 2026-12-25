/**
 * The SVG of each official icon, as it is in `src/assets`: exported diagrams
 * carry it inside. Only exporting loads this module.
 */
const files = import.meta.glob<string>(
  "../assets/{aws,oci,azure,google}/*.svg",
  {
    eager: true,
    query: "?raw",
    import: "default",
  },
);

export const iconSvgs: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, svg]) => [
    path.replace(/^.*\/|\.svg$/g, ""),
    svg,
  ]),
);
