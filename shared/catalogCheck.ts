// Standalone so the build can embed this same check in the offline worker.
export function validCatalog(data: unknown): boolean {
  return (
    Array.isArray(data) &&
    data.length > 0 &&
    data.every(
      (s) =>
        Number.isSafeInteger(s?.id) &&
        typeof s.title === "string" &&
        typeof s.artist === "string" &&
        Array.isArray(s.difficulties?.dx) &&
        Array.isArray(s.difficulties?.standard),
    )
  );
}

// Only a public demo profile may enter the shared offline cache.
export function validDemo(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const data = value as Record<string, unknown>;
  return (
    data.source === "demo" &&
    typeof data.name === "string" &&
    typeof data.code === "string" &&
    typeof data.updated === "string" &&
    Number.isFinite(Date.parse(data.updated)) &&
    [data.rating, data.oldTotal, data.newTotal].every(Number.isFinite) &&
    Array.isArray(data.trend) &&
    data.trend.every(
      (p) =>
        typeof p?.date === "string" &&
        Number.isFinite(Date.parse(p.date)) &&
        Number.isFinite(p.total),
    ) &&
    Array.isArray(data.scores) &&
    data.scores.length > 0 &&
    [data.scores, data.recent, data.old, data.fresh].every(
      (rows) =>
        Array.isArray(rows) &&
        rows.every(
          (s) =>
            Number.isSafeInteger(s?.id) &&
            typeof s.title === "string" &&
            (s.type === "dx" || s.type === "standard") &&
            Number.isInteger(s.index) &&
            Number.isFinite(s.ds) &&
            Number.isFinite(s.achievement) &&
            Number.isFinite(s.ra),
        ),
    )
  );
}
