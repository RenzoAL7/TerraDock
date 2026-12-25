/**
 * The official icons of the four clouds by name, as addresses for `<img>`. The app
 * gets the small ones inline; the public site, whose policy only allows images
 * of its own, gets files. Apart from the maps of types because only Vite can
 * load them.
 */
const files = import.meta.glob<string>(
  "../assets/{aws,oci,azure,google}/*.svg",
  {
    eager: true,
    query: "?url",
    import: "default",
  },
);

export const iconImages: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [
    path.replace(/^.*\/|\.svg$/g, ""),
    url,
  ]),
);
