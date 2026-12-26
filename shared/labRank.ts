import {
  byRating,
  gradeTable,
  rating,
  scoreKey,
  type Profile,
  type Song,
  normalize,
} from "./model.ts";
import { fitRows } from "./insights.ts";

export type LabMode =
  | "fit"
  | "ideal"
  | "charter"
  | "actual"
  | "near"
  | "edge"
  | "ap"
  | "fc"
  | "coop";
export type LabQuery = {
  mode: LabMode;
  all: boolean;
  charter: string;
  version: string;
  level: string;
  difficulty: string;
  threshold?: number;
  spread?: number;
};

export const labThresholds = gradeTable.filter(([value]) => value > 0);
export function rankCommand(text: string) {
  const raw = normalize(text).replaceAll("%", "");
  const [_, prefix, kind, value] =
    raw.match(
      /^(拟合|理想|谱师|寸止|锁血|合作|ap|fc)?(ab50|a50|b50|50)(.*)$/,
    ) || [];
  const command: Record<string, LabMode> = {
    拟合: "fit",
    理想: "ideal",
    谱师: "charter",
    寸止: "near",
    锁血: "edge",
    合作: "coop",
    ap: "ap",
    fc: "fc",
  };
  const threshold = labThresholds.find(
    ([v, name]) => value === String(v) || value === name.toLowerCase(),
  )?.[0];
  return {
    mode: command[prefix] ?? (kind ? "actual" : "fit"),
    all: kind === "a50" || kind === "ab50",
    threshold: threshold ?? 0,
  };
}

export function rankCandidates(
  p: Profile,
  catalog: Song[],
  values: Record<string, (number | null)[]>,
  partner?: Profile,
) {
  const songs = new Map(catalog.map((s) => [s.id, s]));
  const fits = new Map(
    fitRows(p.scores, values).map((x) => [scoreKey(x.s), x.fit]),
  );
  const seen = new Set<string>();
  const second = new Set(partner?.scores);
  return [...p.scores, ...second]
    .filter((s) => s.id < 100000 && s.ds > 0)
    .sort(byRating)
    .flatMap((s) => {
      const key = scoreKey(s);
      if (seen.has(key)) return [];
      seen.add(key);
      const c = songs
        .get(s.id)
        ?.difficulties[s.type].find((d) => d.difficulty === s.index);
      const charter = c?.charter?.trim();
      return [
        {
          s,
          key,
          fit: fits.get(key),
          partner: second.has(s),
          charter: charter && charter !== "-" ? charter : "",
          version: c?.jp || "",
          fresh: p.source === "adx" ? c?.jp === "MAGiCAL" : s.isNew,
        },
      ];
    });
}

export function variantRank(
  candidates: ReturnType<typeof rankCandidates>,
  q: LabQuery,
) {
  // Compare integer units of 0.0001% so an exact grade belongs only to the upper side.
  const span = Math.round((q.spread ?? 0.1) * 10000);
  const boundary = (score: number) =>
    labThresholds.find(([v]) => {
      const gap = Math.round(score * 10000) - Math.round(v * 10000);
      return (
        (!q.threshold || v === q.threshold) &&
        (q.mode === "near" ? gap >= -span && gap < 0 : gap >= 0 && gap < span)
      );
    })?.[0];
  const rows = candidates
    .filter(
      ({ s, version, charter }) =>
        (q.mode !== "ap" || s.fc === "ap" || s.fc === "app") &&
        (q.mode !== "fc" || ["fc", "fcp", "ap", "app"].includes(s.fc)) &&
        (!(q.mode === "near" || q.mode === "edge") ||
          boundary(s.achievement) !== undefined) &&
        (q.mode !== "charter" || (!!charter && charter === q.charter)) &&
        (!q.version || q.version === version) &&
        (!q.level ||
          (q.level.includes(".")
            ? s.ds === Number(q.level)
            : q.level === s.level)) &&
        (!q.difficulty || q.difficulty === String(s.index)),
    )
    .map((r) => {
      const { s, fit } = r;
      const ds = q.mode === "fit" && fit ? fit : s.ds;
      const achievement =
        q.mode === "ideal"
          ? (gradeTable.findLast(([v]) => v > s.achievement)?.[0] ??
            s.achievement)
          : s.achievement;
      const ra =
        ds === s.ds && achievement === s.achievement
          ? s.ra
          : rating(ds, achievement);
      return {
        ...r,
        ds,
        achievement,
        ra,
        line:
          q.mode === "near" || q.mode === "edge"
            ? boundary(s.achievement)
            : undefined,
      };
    });
  const groups = (
    q.all
      ? [{ label: "A50", pool: rows, size: 50 }]
      : [
          { label: "旧曲 B35", pool: rows.filter((r) => !r.fresh), size: 35 },
          { label: "新曲 B15", pool: rows.filter((r) => r.fresh), size: 15 },
        ]
  ).map(({ label, pool, size }) => {
    // The baseline is sorted by the original Rating, before reranking the same candidates.
    const baseline = pool.slice(0, size);
    const ranks = new Map(baseline.map((r, i) => [r.key, i + 1]));
    const best = pool
      .sort((a, b) => b.ra - a.ra || b.achievement - a.achievement)
      .slice(0, size);
    return {
      label,
      baseline: baseline.reduce((n, r) => n + r.s.ra, 0),
      sum: best.reduce((n, r) => n + r.ra, 0),
      best: best.map((r) => ({ ...r, prior: ranks.get(r.key) })),
    };
  });
  return {
    count: rows.length,
    fitCount: rows.filter((r) => r.fit).length,
    groups,
    total: groups.reduce((n, g) => n + g.sum, 0),
    baseline: groups.reduce((n, g) => n + g.baseline, 0),
  };
}

export function filterCommand(input: string) {
  const v = normalize(input);
  const m =
    v.match(/^(?:难度)?([绿黄红紫白])?(\d{1,2}(?:\+|\.\d)?)(ab50|a50|b50)$/) ||
    v.match(/^难度()(ab50|a50|b50)(\d{1,2}(?:\+|\.\d)?)$/);
  if (!m) return;
  const level = m[2].includes("50") ? m[3] : m[2];
  const kind = m[2].includes("50") ? m[2] : m[3];
  return {
    level,
    all: kind !== "b50",
    difficulty: m[1] ? String("绿黄红紫白".indexOf(m[1])) : "",
  };
}
