/** Resolve a public/ asset against Vite's configured deployment base (including GitHub Pages subpaths). */
export function withBase(base: string, path: string) {
  return `${base.endsWith("/") ? base : `${base}/`}${path.replace(/^\/+/, "")}`;
}
export const publicAsset = (path: string) => withBase(import.meta.env?.BASE_URL ?? "/", path);
