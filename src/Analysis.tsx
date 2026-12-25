import { usePrefs } from "./preferences";
import { useState } from "react";
import { ChartNoAxesColumn, RotateCw } from "lucide-react";
import "./analysis.css";
type Axis = { label: string; score: number };
type Pattern = {
  label: string;
  measure: number;
  beat: number;
  details: string;
  id: string;
};
export type Analysis = {
  totalNotes: number;
  playableNotes?: number;
  tapCount?: number;
  holdCount?: number;
  slideCount?: number;
  touchCount?: number;
  breakCount?: number;
  exCount?: number;
  peakMeasure?: number;
  peakMeasureNotes?: number;
  minBpm?: number;
  maxBpm?: number;
  divisorChanges?: number;
  bpmChanges?: number;
  radarAxes?: Axis[];
  evaluationAxes?: Axis[];
  patterns?: Pattern[];
  difficultyTag?: {
    label: string;
    estimatedLevel: number;
    actualLevel: number;
    deviation: number;
    topFeatures?: { label: string; value: number; name: string }[];
  };
};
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
  const rows = items.filter((p) => !type || p.label === type);
  if (chronological) rows.sort((a, b) => a.beat - b.beat);
  return (
    <>
      {jump && rows.length > 0 && (
        <div className="beatRail" aria-label="难点时间轴">
          {rows.map((p, i) => (
            <button
              key={i}
              title={p.label + " · " + p.beat}
              aria-label={p.label + " 第 " + p.beat + " 拍"}
              style={{
                left:
                  (96 * p.beat) / Math.max(1, ...items.map((x) => x.beat)) +
                  "%",
              }}
              onClick={() => jump(p.beat)}
            />
          ))}
        </div>
      )}
      <div className="patternOptions">
        <select
          aria-label="难点类型"
          value={type}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">全部难点 · {items.length}</option>
          {[...new Set(items.map((p) => p.label))].map((l) => (
            <option key={l} value={l}>
              {l} · {items.filter((p) => p.label === l).length}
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
      <div className="patternRows" key={type + chronological} tabIndex={0}>
        {rows.map((p, i) => (
          <article key={p.id || i}>
            <b>{p.label}</b> <span>第 {p.measure} 小节</span>
            <p>{p.details}</p>
            {jump && (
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
  const axes = a.radarAxes || [],
    traits = a.evaluationAxes || [],
    patterns = a.patterns || [];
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
                  a.minBpm === a.maxBpm ? a.minBpm : a.minBpm + "–" + a.maxBpm,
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
            {a.peakMeasureNotes != null && (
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
            {tag && Number.isFinite(tag.estimatedLevel) && (
              <div className="estimate">
                <b>
                  估算 {tag.estimatedLevel.toFixed(1)} · {tag.label}
                </b>
                <span>
                  分析基准 {tag.actualLevel}　偏差{" "}
                  {tag.deviation > 0 ? "+" : ""}
                  {tag.deviation.toFixed(1)}
                </span>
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
