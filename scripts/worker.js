const catalogPath = files.find(
  (path) => path === "/api/songs" || path === "/api/songs.json",
);
async function usableCatalog(response) {
  return response && validCatalog(await response.json().catch(() => null));
}
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const c = await caches.open(version);
      await c.addAll(
        files.map(
          (f) =>
            new Request(f, { cache: "reload", credentials: "same-origin" }),
        ),
      );
      // Keep the current worker active if the replacement cannot start offline.
      if (!(await usableCatalog(await c.match(catalogPath)))) {
        await caches.delete(version);
        throw Error("Incomplete offline catalog");
      }
    })(),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith("maipulse-") && k !== version) await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const r = e.request,
    u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return;
  const path = u.pathname;
  if (!files.includes(path) && !artworkPath.test(path)) return;
  if (u.search && path !== "/") return;
  e.respondWith(
    (async () => {
      const c = await caches.open(version);
      const hit = await c.match(path);
      if (hit && path !== "/" && !path.startsWith("/api/")) return hit;
      try {
        const res = await fetch(r);
        if (!res.ok && hit) return hit;
        if (path === catalogPath && !(await usableCatalog(res.clone()))) {
          return hit || res;
        }
        if (res.ok && !res.redirected && !u.search && path !== "/")
          await c.put(path, res.clone()).catch(() => {});
        return res;
      } catch {
        return hit || Response.error();
      }
    })(),
  );
});
