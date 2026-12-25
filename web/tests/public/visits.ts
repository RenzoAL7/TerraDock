/** The visit counter that Cloudflare adds to the published site, and only there. */
export const isVisitCounter = (url: string) =>
  url.startsWith("https://static.cloudflareinsights.com/beacon.min.js/") ||
  new URL(url).pathname === "/cdn-cgi/rum";
