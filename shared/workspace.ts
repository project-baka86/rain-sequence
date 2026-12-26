export type Workspace = {
  favorites: number[];
  dashboard: string;
  accent: string;
  theme: string;
};
export function workspace(input: unknown): Workspace | undefined {
  if (!input || typeof input !== "object") return;
  const { favorites, dashboard, accent, theme } = input as Workspace;
  if (
    !Array.isArray(favorites) ||
    favorites.length > 3000 ||
    favorites.some(
      (id) => !Number.isSafeInteger(id) || id <= 0 || id > 9999999,
    ) ||
    typeof dashboard !== "string" ||
    !/^[01]{5}$/.test(dashboard) ||
    !["blue", "rose", "teal", "violet", "auto", "dragon"].includes(accent) ||
    !["system", "light", "dark"].includes(theme)
  )
    return;
  return { favorites: [...new Set(favorites)], dashboard, accent, theme };
}
