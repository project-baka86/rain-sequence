// Public images downloaded on demand. Exclude offline shell assets and bundled UI badges.
export const artworkPath =
  /^\/(?:assets\/[0-9]+-[\w-]+\.webp|(?:ratings|jackets)\/[\w.-]+\.(?:png|webp))$/;
