import { useState, useMemo } from "react";
import { type Score, scoreKey, normalize, difficulties } from "../shared/model";
import { Cover } from "./ui";
import type { ToolProps } from "./LabTools";
import "./lab-counts.css";

type Count = { s: Score; value: number };
function aggregate(best: Score[], recent: Score[]) {
  const totals = new Map<string, Count>(),
    samples = new Map<string, Count>();
  for (const s of [...best, ...recent]) {
    const key = scoreKey(s);
    if (
      s.id >= 100000 ||
      s.playCount == null ||
      s.playCount < 0 ||
      !Number.isSafeInteger(s.playCount)
    )
      continue;
    const last = totals.get(key);
    totals.set(key, {
      s: last?.s || s,
      value: Math.max(s.playCount, last?.value ?? 0),
    });
  }
  // Only actual recent entries are observations. A personal best is not a play log.
  const seen = new Set<string>();
  for (const s of recent) {
    if (s.id >= 100000) continue;
    const key = scoreKey(s);
    if (s.time) {
      const stamp = key + "/" + s.time;
      if (seen.has(stamp)) continue;
      seen.add(stamp);
    }
    const previous = samples.get(key);
    samples.set(key, {
      s: previous?.s || s,
      value: (previous?.value ?? 0) + 1,
    });
  }
  return { totals: [...totals.values()], samples: [...samples.values()] };
}
export function LabCounts(props: ToolProps) {
  return (
    <Counts key={props.initial + props.p.source + props.p.updated} {...props} />
  );
}
function Counts({ p, catalog, inspect, initial }: ToolProps) {
  const { totals, samples } = useMemo(() => aggregate(p.scores, p.recent), [p]);
  const [recent, sample] = useState(!totals.length),
    [view, select] = useState(normalize(initial) === "pca50" ? "all" : "split"),
    [q, search] = useState("");
  const byId = useMemo(() => new Map(catalog.map((s) => [s.id, s])), [catalog]);
  const needle = normalize(q);
  const rows = (recent ? samples : totals).filter(
    ({ s }) =>
      !needle ||
      String(s.id) === needle ||
      normalize(s.title).includes(needle) ||
      byId.get(s.id)?.aliases?.some((a) => normalize(a).includes(needle)),
  );
  const fresh = (s: Score) =>
    p.source === "adx"
      ? byId
          .get(s.id)
          ?.difficulties[s.type].find((c) => c.difficulty === s.index)?.jp ===
        "MAGiCAL"
      : s.isNew;
  function group(list: Count[], max: number) {
    const map = new Map<string, Count[]>();
    for (const row of list) {
      const key = view === "songs" ? String(row.s.id) : scoreKey(row.s);
      const items = map.get(key) || [];
      items.push(row);
      map.set(key, items);
    }
    return [...map]
      .map(([key, items]) => ({
        key,
        items: items.sort((a, b) => b.value - a.value),
        value: items.reduce((n, x) => n + x.value, 0),
      }))
      .sort((a, b) => b.value - a.value || a.items[0].s.id - b.items[0].s.id)
      .slice(0, max);
  }
  const groups =
    view === "split"
      ? [
          {
            label: "旧曲 · 前 35",
            items: group(
              rows.filter((x) => !fresh(x.s)),
              35,
            ),
          },
          {
            label: "新曲 · 前 15",
            items: group(
              rows.filter((x) => fresh(x.s)),
              15,
            ),
          },
        ]
      : [
          {
            label: view === "songs" ? "曲目 · 前 50" : "谱面 · 前 50",
            items: group(rows, 50),
          },
        ];
  const unit = recent ? "条" : "次";
  const chart = (s: Score) =>
    [s.type === "dx" ? "DX" : "SD", difficulties[s.index], s.level].join(" ");
  return (
    <div className="countBoard">
      <div className="plus">
        <button
          disabled={!totals.length}
          aria-pressed={!recent}
          onClick={() => sample(false)}
        >
          累计次数
        </button>
        <button
          disabled={!samples.length}
          aria-pressed={recent}
          onClick={() => sample(true)}
        >
          近期可见记录
        </button>
        <p>
          {recent
            ? samples.length
              ? "仅统计当前档案的近期可见记录，同谱同时间去重。条数不代表累计游玩次数。"
              : "当前档案没有游玩次数，也没有近期流水。无法从最佳成绩或上传批次推算次数。"
            : "只统计提供累计次数的谱面，同谱重复导入取最大值。按曲目汇总时仅合计已知谱面。"}{" "}
          排除宴谱。
        </p>
        {!totals.length && (
          <p>
            导入含 play_count、playCount 或 pc 的成绩 JSON，或含
            userMusicDetailList 的机台明细，可查看累计次数。
          </p>
        )}
        {rows.length > 0 && (
          <h3>
            {rows.length} 张谱面 · 共{" "}
            {rows.reduce((n, x) => n + x.value, 0).toLocaleString()} {unit}
          </h3>
        )}
        {(
          [
            ["split", "PC50 · 新旧分组"],
            ["all", "PCA50 · 全谱"],
            ["songs", "按曲目"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            aria-pressed={view === key}
            onClick={() => select(key)}
          >
            {label}
          </button>
        ))}
        <input
          type="search"
          aria-label="游玩榜曲目检索"
          placeholder="按曲名、别名或 ID 筛选后排行"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      {!rows.length && needle && <p role="status">暂无匹配的游玩记录</p>}
      {groups.map((g) =>
        !g.items.length ? null : (
          <section key={g.label}>
            <h3>{g.label}</h3>
            {g.items.map(({ key, items, value }, i) => {
              const top = items[0].s;
              return (
                <div className="countEntry" key={key}>
                  <button
                    className="countMain"
                    onClick={() => inspect({ score: top })}
                  >
                    <b>{i + 1}</b>
                    <Cover id={top.id} title={top.title} />
                    <span>
                      <strong>{top.title}</strong>
                      <small>
                        {view === "songs"
                          ? items.length + " 张谱面 · #" + top.id
                          : chart(top)}
                      </small>
                      <span className="countBar">
                        <i
                          style={{
                            width:
                              (value / Math.max(1, g.items[0].value)) * 100 +
                              "%",
                          }}
                        />
                      </span>
                    </span>
                    <b>
                      {value.toLocaleString()} {unit}
                    </b>
                  </button>
                  {view === "songs" && (
                    <details>
                      <summary>查看各谱面</summary>
                      {items.map(({ s, value }) => (
                        <button
                          key={scoreKey(s)}
                          onClick={() => inspect({ score: s })}
                        >
                          {chart(s)} · {value} {unit}
                        </button>
                      ))}
                    </details>
                  )}
                </div>
              );
            })}
          </section>
        ),
      )}
    </div>
  );
}
