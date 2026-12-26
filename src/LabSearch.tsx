import { GoalGrid } from "./GoalGrid";
import { useMemo, useState } from "react";
import {
  normalize,
  scoreKey,
  difficulties,
  type Song,
  type Profile,
  type Chart,
  type ChartType,
} from "../shared/model";
import { Cover, type Inspect } from "./ui";
import "./lab-search.css";

type Props = {
  p: Profile;
  catalog: Song[];
  inspect: Inspect;
  initial?: string;
};
type Entry = {
  song: Song;
  chart: Chart;
  id: number;
  type: ChartType;
  index: number;
};
const fields = {
  q: "",
  artist: "",
  charter: "",
  level: "",
  genre: "",
  type: "",
  diff: "",
  low: "",
  high: "",
  minBpm: "",
  maxBpm: "",
  progress: "",
};
function parse(value: string) {
  const v = value
    .normalize("NFKC")
    .trim()
    .replace(/^(?:查歌|搜歌)\s*/, "")
    .replace(/是什么歌[?？]?$/, "")
    .trim();
  const f = { ...fields };
  const color = v.match(/^([绿黄红紫白])(\d{1,2}\+?)$/);
  if (color)
    return {
      ...f,
      diff: String("绿黄红紫白".indexOf(color[1])),
      level: color[2],
    };
  const level = normalize(v).match(
    /^(dx|sd|标准)?([绿黄红紫白])?(\d{1,2}\+?)?(定数表)?$/,
  );
  if (level && (level[1] || level[2] || level[4] || level[3]?.endsWith("+")))
    return {
      ...f,
      level: level[3] || "",
      diff: level[2] ? String("绿黄红紫白".indexOf(level[2])) : "",
      type: level[1] ? (level[1] === "dx" ? "dx" : "standard") : "",
    };
  const name = v.match(/^(曲师|谱师|分类)[:\s]*(.+)$/);
  if (name)
    return {
      ...f,
      [name[1] === "曲师"
        ? "artist"
        : name[1] === "谱师"
          ? "charter"
          : "genre"]: name[2],
    };
  const interval = v.match(
    /^(定数|bpm)[:\s]*(\d+(?:\.\d+)?)(?:(?:\s*[-~至–]\s*|\s+)(\d+(?:\.\d+)?))?$/i,
  );
  if (interval) {
    const [, key, min, max = min] = interval;
    return key === "定数"
      ? { ...f, low: min, high: max }
      : { ...f, minBpm: min, maxBpm: max };
  }
  return { ...f, q: v.replace(/^(?:id|#)[:\s]*(\d+)$/i, "$1") };
}
const formats = ["standard", "dx"] as const;
function distance(a: Entry, b: Entry) {
  const gap = Math.abs(a.chart.level_value - b.chart.level_value);
  const bpm =
    a.song.bpm && b.song.bpm ? Math.abs(a.song.bpm - b.song.bpm) / 40 : 1;
  return (
    gap * 3 +
    bpm +
    Number(a.song.genre !== b.song.genre) +
    Number(a.type !== b.type) * 0.3 -
    (a.chart.charter &&
    a.chart.charter !== "-" &&
    a.chart.charter === b.chart.charter
      ? 0.7
      : 0) -
    (a.song.artist && a.song.artist === b.song.artist ? 0.9 : 0)
  );
}
export function LabSearch(props: Props) {
  return <SearchPanel key={props.initial} {...props} />;
}
function SearchPanel({ p, catalog, inspect, initial = "" }: Props) {
  const [f, update] = useState(() => parse(initial)),
    [limit, more] = useState(30),
    [grid, showGrid] = useState(/定数表$/.test(initial)),
    [seed, similar] = useState<Entry>();
  const records = useMemo(
    () => new Map(p.scores.map((s) => [scoreKey(s), s])),
    [p],
  );
  const { entries, levels, genres } = useMemo(() => {
    const entries: Entry[] = [];
    const genres = new Set<string>(),
      levels = new Set<string>();
    for (const song of catalog) {
      if (song.genre) genres.add(song.genre);
      for (const type of formats)
        for (const chart of song.difficulties[type]) {
          entries.push({
            song,
            id: song.id,
            type,
            chart,
            index: chart.difficulty,
          });
          levels.add(chart.level.replace(/\?$/, ""));
        }
    }
    entries.sort(
      (a, b) =>
        b.chart.level_value - a.chart.level_value ||
        a.id - b.id ||
        b.index - a.index,
    );
    return {
      entries,
      genres: [...genres],
      levels: [...levels].sort(
        (a, b) => parseInt(b) - parseInt(a) || b.length - a.length,
      ),
    };
  }, [catalog]);
  function change(next: typeof f) {
    update(next);
    more(30);
    similar(undefined);
  }
  function edit(key: keyof typeof f, value: string) {
    change({ ...f, [key]: value });
  }
  const invalid =
    (f.low && f.high && +f.low > +f.high) ||
    (f.minBpm && f.maxBpm && +f.minBpm > +f.maxBpm);
  const rows = useMemo(() => {
    if (seed) {
      const seen = new Set([seed.id]);
      return entries
        .filter((x) => x.chart.level_value > 0 && x.song.id < 100000)
        .map((x) => ({ x, d: distance(x, seed) }))
        .sort((a, b) => a.d - b.d)
        .flatMap(({ x }) => {
          if (seen.has(x.id)) return [];
          seen.add(x.id);
          return [x];
        })
        .slice(0, 12);
    }
    const q = normalize(f.q),
      artist = normalize(f.artist),
      charter = normalize(f.charter);
    return entries.filter((x) => {
      const { song, chart, type, id, index } = x;
      if (f.level && chart.level.replace(/\?$/, "") !== f.level) return false;
      if ((f.type && type !== f.type) || (f.diff && index !== Number(f.diff)))
        return false;
      if (f.genre && song.genre !== f.genre) return false;
      if (
        (f.low && chart.level_value < Number(f.low)) ||
        (f.high && chart.level_value > Number(f.high))
      )
        return false;
      if (
        (f.minBpm && song.bpm < Number(f.minBpm)) ||
        (f.maxBpm && song.bpm > Number(f.maxBpm))
      )
        return false;
      if (
        ((f.minBpm || f.maxBpm) && !song.bpm) ||
        ((f.low || f.high) && !chart.level_value)
      )
        return false;
      if (
        (artist && !normalize(song.artist).includes(artist)) ||
        (charter && !normalize(chart.charter || "").includes(charter))
      )
        return false;
      const s = records.get(scoreKey(x));
      if (
        (f.progress === "absent" && s) ||
        (f.progress === "played" && !s) ||
        (f.progress === "sss" && (!s || s.achievement >= 100))
      )
        return false;
      if (!q) return true;
      if (/^\d+$/.test(q))
        return (
          id === Number(q) ||
          (type === "dx" && id < 10000 && id + 10000 === Number(q)) ||
          normalize(song.title) === q
        );
      return [song.title, ...(song.aliases || [])].some((t) =>
        normalize(t).includes(q),
      );
    });
  }, [entries, records, seed, f]);
  function input(key: keyof typeof f, label: string, step?: number) {
    return (
      <label>
        {label}
        <input
          aria-label={label}
          type={step ? "number" : "search"}
          min={step ? 0 : undefined}
          step={step}
          value={f[key]}
          onChange={(e) => edit(key, e.target.value)}
        />
      </label>
    );
  }
  function select(
    key: keyof typeof f,
    label: string,
    options: string[],
    labels = options,
  ) {
    return (
      <label>
        {label}
        <select
          aria-label={label}
          value={f[key]}
          onChange={(e) => edit(key, e.target.value)}
        >
          <option value="">全部</option>
          {options.map((v, i) => (
            <option key={v} value={v}>
              {labels[i]}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const advanced = !!(
    f.artist ||
    f.charter ||
    f.genre ||
    f.low ||
    f.high ||
    f.minBpm ||
    f.maxBpm ||
    f.type ||
    f.progress ||
    f.diff
  );
  return (
    <div className="labFind">
      <div className="plus">
        {seed ? (
          <>
            <h3>与《{seed.song.title}》相似的曲目</h3>
            <p>
              按定数、BPM、分类、谱面类型和创作者综合排序，每曲保留最接近的一张谱面。
            </p>
            <button onClick={() => similar(undefined)}>返回检索结果</button>
          </>
        ) : (
          <>
            {input("q", "曲名、别名或 ID")}
            <div className="labFields">
              {select("level", "等级定数表", levels)}
              {select(
                "diff",
                "难度",
                difficulties.map((_, i) => String(i)),
                difficulties,
              )}
            </div>
            <details open={advanced || undefined}>
              <summary>组合筛选 · 谱师、曲师、定数与 BPM</summary>
              <div className="labFields">
                {input("charter", "谱师")}
                {input("artist", "曲师")}
                {input("low", "最低定数", 0.1)}
                {input("high", "最高定数", 0.1)}
                {input("minBpm", "最低 BPM", 1)}
                {input("maxBpm", "最高 BPM", 1)}
                {select("genre", "分类", genres)}
                {select("type", "谱面类型", ["standard", "dx"], ["SD", "DX"])}
                {select(
                  "progress",
                  "个人成绩",
                  ["played", "absent", "sss"],
                  ["有成绩", "暂无成绩", "已有成绩未达 SSS"],
                )}
              </div>
            </details>
            <button onClick={() => change({ ...fields })}>重置检索</button>
            <button
              disabled={!rows.length}
              onClick={() => {
                const chart = rows[Math.floor(Math.random() * rows.length)];
                inspect({ song: chart.song, chart });
              }}
            >
              随机一谱
            </button>
            {invalid ? (
              <p role="alert">下限不能大于上限。</p>
            ) : (
              <p role="status">
                {new Set(rows.map((x) => x.id)).size} 首 · {rows.length} 张谱面
                · 有成绩 {rows.filter((x) => records.has(scoreKey(x))).length}{" "}
                张
              </p>
            )}
            {!rows.length && !invalid && (
              <p>没有匹配结果。谱师与 BPM 筛选会排除缺失对应资料的谱面。</p>
            )}
          </>
        )}
      </div>
      {!seed && !!rows.length && (
        <div className="goalTabs">
          <button aria-pressed={!grid} onClick={() => showGrid(false)}>
            检索列表
          </button>
          <button aria-pressed={grid} onClick={() => showGrid(true)}>
            定数染色表
          </button>
        </div>
      )}
      {!seed && grid && !!rows.length && (
        <GoalGrid
          key={JSON.stringify(f)}
          items={rows.map((x) => ({ ...x, s: records.get(scoreKey(x)) }))}
          inspect={inspect}
        />
      )}
      {(!grid || seed) &&
        rows.slice(0, limit).map((x, i) => {
          const { song, chart, id, index, type } = x;
          const score = records.get(scoreKey(x));
          return (
            <div key={scoreKey(x)}>
              {!seed &&
                (!i || rows[i - 1].chart.level_value !== chart.level_value) && (
                  <h3 className="labConstant">
                    {chart.level_value?.toFixed(1) || "未知定数"}
                  </h3>
                )}
              <div className="labItem">
                <button
                  className="labOpen"
                  onClick={() => inspect({ song, chart: x })}
                >
                  <Cover id={id} title={song.title} />
                  <span>
                    <strong>{song.title}</strong>
                    <small>
                      #{id} · {type === "dx" ? "DX" : "SD"}{" "}
                      {difficulties[index]} {chart.level} ·{" "}
                      {chart.level_value?.toFixed(1)}
                      {score ? " · " + score.achievement.toFixed(4) + "%" : ""}
                    </small>
                    <small>
                      {song.bpm || "?"} BPM · {song.artist}
                      {chart.charter && chart.charter !== "-"
                        ? " · 谱师 " + chart.charter
                        : ""}
                    </small>
                  </span>
                </button>
                {!seed && (
                  <button
                    className="labSimilar"
                    aria-label={"相似曲目 " + song.title}
                    onClick={(e) => {
                      similar(x);
                      e.currentTarget
                        .closest(".labFind")
                        ?.scrollIntoView({ block: "start" });
                    }}
                  >
                    相似
                  </button>
                )}
              </div>
            </div>
          );
        })}
      {(!grid || seed) && rows.length > limit && (
        <button className="textButton" onClick={() => more(limit + 30)}>
          显示更多谱面
        </button>
      )}
    </div>
  );
}
