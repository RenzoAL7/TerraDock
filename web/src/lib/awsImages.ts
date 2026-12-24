/**
 * The official AWS icons by name, as addresses for `<img>`. The app gets the
 * small ones inline; the public site, whose policy only allows images of its
 * own, gets files. Apart from the map of types because only Vite can load
 * them.
 */
const files = import.meta.glob<string>("../assets/aws/*.svg", {
  eager: true,
  query: "?url",
  import: "default",
});

export const awsImages: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [
    path.replace(/^.*\/|\.svg$/g, ""),
    url,
  ]),
);
