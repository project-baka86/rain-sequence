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
