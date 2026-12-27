import { usePrefs } from "./preferences";
import { useMemo, useState } from "react";
import { ChartNoAxesColumn, RotateCw } from "lucide-react";
import "./analysis.css";
import "./pattern-heat.css";
import type { Analysis } from "./raincore";
type Axis = Analysis["radarAxes"][number];
type Pattern = Analysis["patterns"][number];
const pct = (n: number) => Math.max(0, Math.min(n, 100));
export function Radar({ axes }: { axes: Axis[] }) {
  const point = (i: number, r: number) => {
    const angle = (2 * Math.PI * i) / axes.length;
    return [150 + Math.sin(angle) * r, 109 - Math.cos(angle) * r];
  };
  const points = (r: number) =>
    axes.map((_, i) => point(i, r).join(",")).join(" ");
  return (
    <>
      <svg
        viewBox="0 0 300 218"
        className="skillPlot"
        role="img"
        aria-label="技巧分布雷达图"
      >
        {[82, 61.5, 41, 20.5].map((r) => (
          <polygon
            key={r}
            points={points(r)}
            fill="var(--soft)"
            stroke="var(--grid)"
          />
        ))}
        {axes.map((a, i) => {
          const [x, y] = point(i, 82),
            [u, v] = point(i, 96);
          return (
            <g key={a.label}>
              <line x1={150} y1={109} x2={x} y2={y} stroke="var(--grid)" />
              <text
                x={u}
                y={v}
                textAnchor={u > 158 ? "start" : u < 142 ? "end" : "middle"}
                dominantBaseline="middle"
              >
                {a.label}
              </text>
            </g>
          );
        })}
        <polygon
          points={axes
            .map((a, i) => point(i, (82 * pct(a.score)) / 100).join(","))
            .join(" ")}
          stroke="var(--accent)"
          strokeWidth={2}
          fill="var(--accent)"
          fillOpacity={0.23}
        />
        {axes.map((a, i) => {
          const [cx, cy] = point(i, (82 * pct(a.score)) / 100);
          return (
            <circle key={i} cx={cx} cy={cy} r={2.7} fill="var(--accent)">
              <title>
                {a.label} {a.score}
              </title>
            </circle>
          );
        })}
      </svg>
      <div className="axisValues">
        {axes.map((a) => (
          <span key={a.label}>
            {a.label}
            <b>{a.score}</b>
          </span>
        ))}
      </div>
    </>
  );
}
function Patterns({
  items,
  jump,
}: {
  items: Pattern[];
  jump?: (beat: number) => void;
}) {
  const [type, choose] = useState(""),
    [chronological, sort] = useState(false);
  const [focus, select] = useState<number | null>(null);
  const filtered = items.filter((p) => !type || p.label === type);
  const last = items.reduce(
    (max, p) =>
      Number.isSafeInteger(p.measure) ? Math.max(max, p.measure) : max,
    0,
  );
  // The analysis feed has no song length. End the map at its final marked measure.
  const first = items.some((p) => p.measure === 0) ? 0 : 1;
  const span = last - first + 1;
  const step = Math.max(1, Math.ceil(span / 32));
  const groups = Array.from({ length: Math.ceil(span / step) }, (_, i) => ({
    from: i * step + first,
    to: Math.min(last, (i + 1) * step + first - 1),
    count: 0,
  }));
  for (const p of filtered) {
    const group = groups[Math.floor((p.measure - first) / step)];
    if (group) group.count++;
  }
  const peak = Math.max(1, ...groups.map((g) => g.count));
  const occupied = groups.flatMap((g, i) => (g.count ? [i] : []));
  const position = focus === null ? -1 : occupied.indexOf(focus);
  const current = focus !== null ? groups[focus] : null;
  const rows = filtered.filter(
    (p) => !current || (p.measure >= current.from && p.measure <= current.to),
  );
  if (chronological)
    rows.sort(
      (a, b) =>
        a.measure - b.measure ||
        (Number.isFinite(a.beat) ? a.beat : Infinity) -
          (Number.isFinite(b.beat) ? b.beat : Infinity),
    );
  const labels = new Map<string, number>();
  for (const p of items) labels.set(p.label, (labels.get(p.label) || 0) + 1);
  const tags = [...labels].sort((a, b) => b[1] - a[1]);
  function filter(value: string) {
    choose(value);
    select(null);
  }
  const range = (from: number, to: number) =>
    from === to ? String(from) : from + "–" + to;
  return (
    <>
      <div className="patternTags" aria-label="常见配置">
        {tags.slice(0, 5).map(([name, count]) => (
          <button
            key={name}
            aria-pressed={type === name}
            onClick={() => filter(type === name ? "" : name)}
          >
            {name} × {count}
          </button>
        ))}
      </div>
      {!!groups.length && (
        <div className="patternHeat">
          <div>
            <strong>难点热力图</strong>
            <span>
              {step} 小节 / 格 · 峰值 {peak} 处
            </span>
          </div>
          <div className="heatCells" aria-label="按小节筛选难点">
            {groups.map(({ from, to, count }, i) => {
              const label =
                "第 " + range(from, to) + " 小节 · " + count + " 处难点";
              return (
                <button
                  key={i}
                  title={label}
                  aria-label={label}
                  aria-pressed={focus === i}
                  disabled={!count}
                  style={{
                    background: count
                      ? "color-mix(in srgb, var(--accent) " +
                        (20 + (80 * count) / peak) +
                        "%, var(--card))"
                      : "var(--line)",
                    color: count / peak > 0.6 ? "var(--card)" : "var(--ink)",
                  }}
                  onClick={() => select(focus === i ? null : i)}
                >
                  {count || "·"}
                </button>
              );
            })}
          </div>
          <div className="heatNav" role="group" aria-label="难点区间导航">
            <button
              disabled={position <= 0}
              onClick={() => select(occupied[position - 1])}
            >
              上一区间
            </button>
            <button
              onClick={() => select(groups.findIndex((g) => g.count === peak))}
            >
              定位峰值
            </button>
            <button
              disabled={position >= occupied.length - 1}
              onClick={() => select(occupied[position + 1])}
            >
              {focus === null ? "首个区间" : "下一区间"}
            </button>
          </div>
          <div aria-live="polite">
            {current ? (
              <>
                <span>
                  第 {range(current.from, current.to)} 小节 · {rows.length} 处
                </span>
                <button onClick={() => select(null)}>清除区间</button>
              </>
            ) : (
              <span>
                第 {first}–{last} 小节 · 按标记次数着色，点击格子筛选
              </span>
            )}
          </div>
        </div>
      )}
      <div className="patternOptions">
        <select
          aria-label="难点类型"
          value={type}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">全部难点 · {items.length}</option>
          {Array.from(labels, ([l, count]) => (
            <option key={l} value={l}>
              {l} · {count}
            </option>
          ))}
        </select>
        <button
          aria-pressed={chronological}
          onClick={() => sort(!chronological)}
        >
          {chronological ? "按小节 ↑" : "原始顺序"}
        </button>
      </div>
      <div
        className="patternRows"
        key={type + chronological + focus}
        tabIndex={0}
      >
        {rows.map((p, i) => (
          <article key={p.id || i}>
            <b>{p.label}</b> <span>第 {p.measure} 小节</span>
            <p>{p.details}</p>
            {jump && Number.isFinite(p.beat) && (
              <button className="textButton" onClick={() => jump(p.beat)}>
                定位练习 ›
              </button>
            )}
          </article>
        ))}
      </div>
    </>
  );
}
export function Report({
  a,
  jump,
}: {
  a: Analysis;
  jump?: (beat: number) => void;
}) {
  const pref = usePrefs();
  const values = [
    a.tapCount,
    a.holdCount,
    a.slideCount,
    a.touchCount,
    a.breakCount,
  ];
  const tag = a.difficultyTag;
  const axes = a.radarAxes,
    traits = a.evaluationAxes,
    patterns = a.patterns;
  const tabs = [
    "物量",
    axes.length >= 3 ? "技巧雷达" : "",
    traits.length || tag ? "谱面评价" : "",
    patterns.length ? "难点" : "",
  ];
  const [tab, pick] = useState(tabs[pref.report] ? pref.report : 0);
  return (
    <div className="breakdown report">
      <div className="between">
        <b>
          <ChartNoAxesColumn size={17} />
          谱面分析
        </b>
        <span>{a.totalNotes} Notes</span>
      </div>
      <div className="reportTabs">
        {tabs.map(
          (label, i) =>
            label && (
              <button key={i} aria-pressed={tab === i} onClick={() => pick(i)}>
                {label}
              </button>
            ),
        )}
      </div>
      <div key={tab} className="reportBody">
        {tab === 0 && (
          <>
            <div className="noteBar">
              {values.map((v, i) => (
                <i key={i} className={"note" + i} style={{ flex: v || 0 }} />
              ))}
            </div>
            <div className="noteStats">
              {["Tap", "Hold", "Slide", "Touch", "Break"].map((l, i) => (
                <span key={l}>
                  <i className={"note" + i} />
                  {l}
                  <strong>{values[i] ?? "—"}</strong>
                </span>
              ))}
            </div>
            <div className="metricGrid">
              {[
                ["可玩音符", a.playableNotes],
                ["EX 音符", a.exCount],
                [
                  "BPM",
                  a.minBpm == null
                    ? a.maxBpm
                    : a.maxBpm == null || a.minBpm === a.maxBpm
                      ? a.minBpm
                      : a.minBpm + "–" + a.maxBpm,
                ],
                ["分拍变化", a.divisorChanges],
              ].map(
                ([k, v]) =>
                  v != null && (
                    <span key={k}>
                      {k}
                      <b>{v}</b>
                    </span>
                  ),
              )}
            </div>
            {a.peakMeasure != null && a.peakMeasureNotes != null && (
              <div className="peak">
                物量峰值 · 第 {a.peakMeasure} 小节{" "}
                <b>{a.peakMeasureNotes} 个音符</b>
              </div>
            )}
          </>
        )}
        {tab === 1 && <Radar axes={axes} />}
        {tab === 2 && (
          <>
            {tag && (
              <div className="estimate">
                <b>
                  估算 {tag.estimatedLevel.toFixed(1)}
                  {tag.label && " · " + tag.label}
                </b>
                {tag.actualLevel != null && (
                  <span>
                    分析基准 {tag.actualLevel}
                    {tag.deviation != null && (
                      <>
                        　偏差 {tag.deviation > 0 ? "+" : ""}
                        {tag.deviation.toFixed(1)}
                      </>
                    )}
                  </span>
                )}
              </div>
            )}
            {traits.map((t) => (
              <div className="trait" key={t.label}>
                {t.label}
                <div>
                  <i style={{ width: pct(t.score) + "%" }} />
                </div>
                <b>{t.score}</b>
              </div>
            ))}
            <div className="axisValues">
              {tag?.topFeatures?.map((f) => (
                <span key={f.name}>
                  {f.label}
                  <b>
                    {f.name.endsWith("Ratio")
                      ? (100 * f.value).toFixed(1) + "%"
                      : f.value.toFixed(2)}
                  </b>
                </span>
              ))}
            </div>
            <small>RainCore 模型估算，实际定数以曲库为准。</small>
          </>
        )}
        {tab === 3 && <Patterns jump={jump} items={patterns} />}
      </div>
      <small>AWMC · RainCore 谱面分析</small>
    </div>
  );
}
export function NoAnalysis({ retry }: { retry: () => void }) {
  return (
    <div className="reportStatus">
      暂未获取到 RainCore 谱面分析
      <button onClick={retry}>
        <RotateCw size={14} />
        重试
      </button>
    </div>
  );
}

import { profileSegments, type DensitySource } from "../shared/research";
import "./rhythm.css";
import { HandNotes } from "./HandNotes";
export function Research({
  chartKey,
  source,
  jump,
}: {
  chartKey: string;
  source: DensitySource;
  jump: (from: number, to: number) => void;
}) {
  const [step, change] = useState<2 | 5 | 10>(5);
  const rows = useMemo(() => profileSegments(source, step), [source, step]);
  const highest = rows.reduce(
    (best, row, i) => (row.rate > rows[best].rate ? i : best),
    0,
  );
  // Keep original timestamps, so switching back to a finer grid restores both selections.
  const [left, setLeft] = useState(rows[highest]?.from ?? 0),
    [right, setRight] = useState(rows[highest === 0 ? 1 : 0]?.from ?? 0);
  if (!rows.length) return null;
  const at = (time: number) =>
    rows[Math.min(rows.length - 1, Math.floor(time / step))];
  const selected = [at(left), at(right)];
  const delta = selected[0].rate - selected[1].rate;
  return (
    <>
      <details className="breakdown report studyPanel">
        <summary>谱面研究室 · 分段对比</summary>
        <div className="reportTabs">
          {([2, 5, 10] as const).map((n) => (
            <button key={n} aria-pressed={n === step} onClick={() => change(n)}>
              {n} 秒
            </button>
          ))}
        </div>
        <div className="studyCompare">
          <span role="status">
            {rows.length === 1
              ? "当前仅有一个区间"
              : selected[0] === selected[1]
                ? "A、B 位于同一区间"
                : Math.abs(delta) < 0.005
                  ? "A、B 密度相同"
                  : (delta > 0 ? "A 比 B" : "B 比 A") +
                    " 每秒多 " +
                    Math.abs(delta).toFixed(2) +
                    " 个"}
          </span>
          {rows.length > 1 && (
            <button onClick={() => setLeft(rows[highest].from)}>
              A 选峰值
            </button>
          )}
        </div>
        <div className="studyRows">
          {selected.slice(0, rows.length).map((r, i) => (
            <div key={i}>
              <label>
                区间 {i ? "B" : "A"}
                <select
                  aria-label={i ? "对比区间 B" : "对比区间 A"}
                  value={r.from}
                  onChange={(e) => (i ? setRight : setLeft)(+e.target.value)}
                >
                  {rows.map((item, j) => (
                    <option key={j} value={item.from}>
                      {item.from}–{+item.to.toFixed(2)}s{" "}
                      {j === highest ? "峰值" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <strong>{r.rate.toFixed(2)} 个/秒</strong>
              <progress max={rows[highest].rate || 1} value={r.rate} />
              {(["tap", "hold", "slide", "touch"] as const).map((type) => (
                <span key={type}>
                  {type.toUpperCase()} <b>{r[type]}</b>
                </span>
              ))}
              <button onClick={() => jump(r.from, r.to)}>
                循环练习 {i ? "B" : "A"}
              </button>
            </div>
          ))}
        </div>
        <small>
          按原速统计谱面事件起点。长押尾不计，滑条按组计，触摸长押归入
          TOUCH。末段不足 1 秒时并入前段。
        </small>
      </details>
      <HandNotes chartKey={chartKey} source={source} jump={jump} />
    </>
  );
}
