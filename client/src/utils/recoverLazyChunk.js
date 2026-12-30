// Old open tabs can reference hashed chunks removed by a new deployment.
// Reload on a verified new entry or a temporarily failed JavaScript asset that is now reachable.
export const isLazyChunkError = error =>
  /failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|loading chunk [\w-]+ failed|chunkloaderror|unable to preload css/i.test(
    `${error?.name || ""}: ${error?.message || ""}`
  );

export async function recoverLazyChunk(error) {
  if (!isLazyChunkError(error) || navigator.onLine === false) return false;
  // Never automatically refresh an active multiplayer screen.
  if (/^\/room(?:\/|$)/.test(location.pathname)) return false;
  const path = location.href;
  const current = document.querySelector('script[type="module"][src]')?.getAttribute('src');
  if (!current) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const response = await fetch("/", {cache:"no-store", credentials:"same-origin", redirect:"error", signal:controller.signal});
    if (!response.ok) return false;
    const html = new DOMParser().parseFromString(await response.text(), "text/html");
    const next = html.querySelector('script[type="module"][src]')?.getAttribute('src');
    if (!next || location.href !== path) return false;
    const currentEntry = new URL(current, location.origin);
    const nextEntry = new URL(next, location.origin);
    if (nextEntry.origin !== location.origin || !/^\/assets\/[^/]+\.js$/.test(nextEntry.pathname)) return false;
    if (currentEntry.pathname === nextEntry.pathname) {
      // A deployment can also have a brief transient asset failure even when
      // the entry is current. Retry once only if the failed JS now exists.
      const failed = String(error?.message || "").match(/https?:\/\/[^\s"'<>]+\.js(?:\?[^\s"'<>]*)?/i)?.[0];
      if (!failed) return false;
      const url = new URL(failed);
      if (url.origin !== location.origin || !/^\/assets\/[^/]+\.js$/.test(url.pathname)) return false;
      const asset = await fetch(url, {method:"HEAD",cache:"no-store",redirect:"error",signal:controller.signal});
      if (!asset.ok || !/(?:java|ecma)script/i.test(asset.headers.get("content-type") || "")) return false;
    }
    if (location.href !== path) return false;
    const key = "uq-chunk-recovery";
    // A single reload per old/new entry pair; a failed recovery stays on the manual screen.
    const pair = currentEntry.pathname + ">" + nextEntry.pathname;
    if (sessionStorage.getItem(key) === pair) return false;
    sessionStorage.setItem(key, pair);
    location.reload();
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
