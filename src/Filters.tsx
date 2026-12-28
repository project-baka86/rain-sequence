import { matchesStamp, stampLabels } from "../shared/scoreTime";
import { useState, useMemo, useId } from "react";
import { SlidersHorizontal, RotateCcw, ChevronDown, X } from "lucide-react";
import { motion } from "motion/react";
import { difficulties, displayCombo } from "../shared/model";
import type { Song, Score } from "../shared/model";
import "./filters.css";
const genres: Record<string, string> = {
  maimai: "舞萌",
  東方Project: "东方Project",
  "POPS＆アニメ": "流行&动漫",
  "オンゲキ＆CHUNITHM": "音击&中二节奏",
  "ゲーム＆バラエティ": "其他游戏",
  宴会場: "宴会场",
};
const genre = (s: Song) =>
  /^niconico/i.test(s.genre)
    ? "niconico & VOCALOID"
    : genres[s.genre] || s.genre;
const blank = {
  stamp: "",
  from: "",
  to: "",
  genre: "",
  jp: "",
  minDs: "",
  maxDs: "",
  minBpm: "",
  maxBpm: "",
  difficulty: "",
  kind: "",
  level: "",
  fc: "",
  fs: "",
  era: "",
  minPlays: "",
  maxPlays: "",
  minRa: "",
  maxRa: "",
  minAch: "",
  maxAch: "",
  saved: "",
  preview: "",
  sort: "",
};
type Values = typeof blank;
type Field = keyof Values;
type Option = [string, string];
const range = (x: number | undefined, min: string, max: string) =>
  (!min && !max) ||
  (x !== undefined && (!min || x >= +min) && (!max || x <= +max));
const award = (key: string, code: string) =>
  !key || (key === "none" ? !code : key === "any" ? !!code : key === code);
export function useFilters(
  catalog: Song[],
  go: (n: number) => void,
  scores?: Score[],
) {
  const [v, set] = useState(blank);
  const options = useMemo(() => {
    const charts = catalog.flatMap((s) => [
      ...s.difficulties.dx,
      ...s.difficulties.standard,
    ]);
    return {
      genres: [...new Set(catalog.map(genre))].sort(),
      levels: [
        ...new Set([
          ...charts.map((d) => d.level),
          ...(scores?.map((s) => s.level).filter(Boolean) ?? []),
        ]),
      ].sort((a, b) => parseInt(b) - parseInt(a) || b.length - a.length),
      versions: [
        ...new Set(
          charts
            .sort((a, b) => b.version - a.version)
            .flatMap((d) => (d.jp ? [d.jp] : [])),
        ),
      ],
      songs: new Map(catalog.map((s) => [s.id, s])),
    };
  }, [catalog, scores]);
  return useMemo(() => {
    function song(s?: Song) {
      return (
        (!v.genre || (!!s && genre(s) === v.genre)) &&
        range(s?.bpm, v.minBpm, v.maxBpm)
      );
    }
    function chart(ds: number, jp?: string) {
      return (!v.jp || v.jp === jp) && range(ds, v.minDs, v.maxDs);
    }
    function score(s: Score) {
      const item = options.songs.get(s.id);
      return (
        matchesStamp(s, v.stamp, v.from, v.to) &&
        song(item) &&
        chart(
          s.ds,
          item?.difficulties[s.type].find((d) => d.difficulty === s.index)?.jp,
        ) &&
        (!v.kind || v.kind === (s.id >= 100000 ? "utage" : s.type)) &&
        (!v.level || v.level === s.level) &&
        (!v.era || s.isNew === (v.era === "新曲")) &&
        award(v.fc, s.fc) &&
        award(v.fs, s.fs) &&
        range(s.playCount, v.minPlays, v.maxPlays) &&
        range(s.ra, v.minRa, v.maxRa) &&
        range(s.achievement, v.minAch, v.maxAch)
      );
    }
    return {
      v,
      options,
      song,
      chart,
      score,
      reset: () => set(blank),
      change: (k: Field, value: string) => {
        set({ ...v, [k]: value });
        go(0);
      },
    };
  }, [v, options, go]);
}
type Filter = ReturnType<typeof useFilters>;
export function More({
  f,
  scores = false,
  clear,
  active,
}: {
  f: Filter;
  scores?: boolean;
  clear: () => void;
  active: boolean;
}) {
  const [open, toggle] = useState(false),
    id = useId();
  const { v, change, options } = f;
  const pairs = (items: string[]): Option[] => items.map((i) => [i, i]);
  const awards = (codes: string[]): Option[] => [
    ["none", "无标记"],
    ["any", "有标记"],
    ...codes.map((c): Option => [c, displayCombo(c)]),
  ];
  const fields: [Field, string, Option[]][] = [
    ...(scores
      ? ([
          [
            "kind",
            "谱面类型",
            [
              ["dx", "DX"],
              ["standard", "标准谱"],
              ["utage", "宴会场"],
            ],
          ],
          ["stamp", "时间来源", Object.entries(stampLabels)],
          ["level", "等级", pairs(options.levels)],
          ["era", "新旧曲", pairs(["新曲", "旧曲"])],
          ["fc", "连击标记", awards(["fc", "fcp", "ap", "app"])],
          ["fs", "同步标记", awards(["sync", "fs", "fsp", "fsd", "fsdp"])],
          ["saved", "收藏状态", pairs(["已收藏", "未收藏"])],
          ["preview", "谱面预览", pairs(["可预览", "不可预览"])],
        ] as [Field, string, Option[]][])
      : ([
          ["difficulty", "难度", difficulties.map((x, i) => [String(i), x])],
          [
            "sort",
            "曲目排序",
            pairs(["BPM 从高到低", "BPM 从低到高", "曲名 A–Z", "ID 从小到大"]),
          ],
        ] as [Field, string, Option[]][])),
    ["genre", "曲目分类", pairs(options.genres)],
    ["jp", "日版收录版本", pairs(options.versions)],
  ];
  const ranges: [Field, Field, string, number][] = [
    ["minDs", "maxDs", "定数", 0.1],
    ["minBpm", "maxBpm", "BPM", 1],
  ];
  if (scores)
    ranges.push(
      ["minAch", "maxAch", "达成率 %", 0.0001],
      ["minRa", "maxRa", "Rating", 1],
      ["minPlays", "maxPlays", "游玩次数", 1],
    );
  const labels = new Map<Field, string>();
  if (v.from) labels.set("from", "起始日 · " + v.from);
  if (v.to) labels.set("to", "截止日 · " + v.to);
  for (const [k, name, list] of fields)
    if (v[k])
      labels.set(k, name + " · " + list.find(([val]) => val === v[k])?.[1]);
  for (const [lo, hi, name] of ranges) {
    if (v[lo]) labels.set(lo, name + " ≥ " + v[lo]);
    if (v[hi]) labels.set(hi, name + " ≤ " + v[hi]);
  }
  return (
    <div className="refine">
      <div className="refineBar">
        <button
          className="moreToggle"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => toggle(!open)}
        >
          <SlidersHorizontal size={16} />
          更多筛选{labels.size > 0 && <b>{labels.size}</b>}
          <ChevronDown size={15} />
        </button>
        {!open &&
          Array.from(labels, ([key, text]) => (
            <button
              key={key}
              className="filterPill"
              onClick={() => change(key, "")}
              aria-label={"移除" + text}
            >
              {text}
              <X size={14} />
            </button>
          ))}
        {(active || labels.size > 0) && (
          <button className="clearAll" onClick={clear}>
            <RotateCcw size={14} />
            全部重置
          </button>
        )}
      </div>
      {open && (
        <motion.div
          id={id}
          className="refinePanel"
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
        >
          {fields.map(([k, name, list]) => (
            <label key={k}>
              {name}
              <select
                value={v[k]}
                onChange={(e) => change(k, e.target.value)}
                aria-label={name}
              >
                <option value="">{k === "sort" ? "默认排序" : "全部"}</option>
                {list.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {scores &&
            (["from", "to"] as const).map((k) => (
              <label key={k}>
                {k === "from" ? "起始日期" : "截止日期"}（本地）
                <input
                  type="date"
                  value={v[k]}
                  onChange={(e) => change(k, e.target.value)}
                />
                {k === "to" && v.from && v.to && v.from > v.to && (
                  <small role="alert">截止日期不能早于起始日期</small>
                )}
              </label>
            ))}
          {ranges.map(([lo, hi, name, step]) => (
            <div key={lo}>
              {name}
              <div className="interval">
                {[lo, hi].map((k, i) => (
                  <input
                    key={k}
                    aria-label={name + (i ? "上限" : "下限")}
                    type="number"
                    min="0"
                    step={step}
                    inputMode={step < 1 ? "decimal" : "numeric"}
                    value={v[k]}
                    placeholder={i ? "最高" : "最低"}
                    onChange={(e) => change(k, e.target.value)}
                  />
                ))}
              </div>
              {v[lo] && v[hi] && +v[lo] > +v[hi] && (
                <small role="alert">下限不能高于上限</small>
              )}
            </div>
          ))}
        </motion.div>
      )}
    </div>
  );
}
