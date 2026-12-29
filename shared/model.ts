export type Source = "lxns" | "df" | "adx" | "local";
export type ChartType = "standard" | "dx";
export type Chart = {
  difficulty: number;
  level: string;
  level_value: number;
  version: number;
  native?: number;
  charter?: string;
  notes?: number[];
  editions?: (number | null)[];
  history?: [string, number][];
  after?: number;
  jp?: string;
  origin?: string;
};
export type Song = {
  id: number;
  title: string;
  artist: string;
  genre: string;
  bpm: number;
  aliases?: string[];
  difficulties: Record<ChartType, Chart[]>;
};
export type Score = {
  id: number;
  title: string;
  type: ChartType;
  index: number;
  level: string;
  ds: number;
  achievement: number;
  dx: number;
  fc: string;
  fs: string;
  ra: number;
  timeSource?: "play" | "last" | "upload";
  time?: string;
  playCount?: number;
  isNew: boolean;
};
export type Point = { date: string; total: number };
export type Profile = {
  source: Source | "empty";
  name: string;
  code: string;
  updated: string;
  rank?: string;
  icon?: number;
  plate?: number;
  className?: string;
  rating: number;
  oldTotal: number;
  newTotal: number;
  scores: Score[];
  recent: Score[];
  old: Score[];
  fresh: Score[];
  trend: Point[];
  notice?: string;
};
export type Preview = {
  timeCounts?: Record<
    "play" | "last" | "upload" | "unknown" | "missing",
    number
  >;
  count: number;
  duplicates?: number;
  skipped: number;
  failures: string[];
  skipReasons?: { reason: string; count: number }[];
  format: string;
  items: Score[];
  adx: boolean;
};
export const courseNames = [
  "",
  "初段",
  "二段",
  "三段",
  "四段",
  "五段",
  "六段",
  "七段",
  "八段",
  "九段",
  "十段",
  "皆传",
  "真初段",
  "真二段",
  "真三段",
  "真四段",
  "真五段",
  "真六段",
  "真七段",
  "真八段",
  "真九段",
  "真十段",
  "真皆传",
  "里皆传",
];
export const divisionNames = [
  ...["B", "A", "S", "SS", "SSS"].flatMap((n) =>
    [5, 4, 3, 2, 1].map((i) => n + i),
  ),
  "LEGEND",
];
export const sources = {
  lxns: "落雪查分器",
  df: "水鱼查分器",
  adx: "AstroDX",
  local: "本地档案",
} as const;
export const difficulties = [
  "Basic",
  "Advanced",
  "Expert",
  "Master",
  "Re:Master",
];
export const scoreKey = (s: Pick<Score, "id" | "type" | "index">) =>
  [s.id, s.type, s.index].join("/");
export const gradeTable = [
  [100.5, "SSS+", 22.4],
  [100, "SSS", 21.6],
  [99.5, "SS+", 21.1],
  [99, "SS", 20.8],
  [98, "S+", 20.3],
  [97, "S", 20],
  [94, "AAA", 16.8],
  [90, "AA", 15.2],
  [80, "A", 13.6],
  [75, "BBB", 12],
  [70, "BB", 11.2],
  [60, "B", 9.6],
  [50, "C", 8],
  [0, "D", 7],
] as const;
const threshold = (value: number) =>
  gradeTable.find(([lower]) => value >= lower) ?? gradeTable[13];
export const grade = (value: number) => threshold(value)[1];
export const rating = (ds: number, value: number) =>
  Math.floor((ds * Math.min(100.5, value) * threshold(value)[2]) / 100 + 1e-8);
export const byRating = (a: Score, b: Score) =>
  b.ra - a.ra || b.achievement - a.achievement;
export const timeOf = (s: Score) => (s.time ? Date.parse(s.time) : 0);
export const displayCombo = (code: string) =>
  code
    .toUpperCase()
    .replace(/^(FC|AP|FS|FSD)P$/, "$1+")
    .replace("FSD", "FDX");
export const normalize = (s: string) =>
  s.normalize("NFKC").toLowerCase().replace(/\s/g, "");
