const checks = new Map();
for (const path of files) {
  if (path === "/api/songs" || path === "/api/songs.json")
    checks.set(path, validCatalog);
  if (path === "/api/demo" || path === "/api/demo.json")
    checks.set(path, validDemo);
}
async function usable(path, response) {
  return (
    response &&
    !response.redirected &&
    checks.get(path)(await response.json().catch(() => null))
  );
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
      for (const path of checks.keys()) {
        if (!(await usable(path, await c.match(path)))) {
          await caches.delete(version);
          throw Error("Invalid offline data: " + path);
        }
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
        if (checks.has(path) && !(await usable(path, res.clone()))) {
          return hit || Response.error();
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
