import { useState, useMemo } from "react";
import { Shuffle, Play, ChevronRight } from "lucide-react";
import { type Row, redraw, noteStats, sheets } from "../shared/lab";
import {
  normalize,
  rating,
  gradeTable,
  scoreKey,
  difficulties,
  type Profile,
  type Song,
  type Chart,
} from "../shared/model";
import { Cover, type Inspect } from "./ui";
import { canPlay, chartLink } from "./ChartPlayer";
export type ToolProps = {
  p: Profile;
  catalog: Song[];
  inspect: Inspect;
  initial: string;
};
export function ChartFacts({ chart }: { chart: Chart }) {
  const n = noteStats(chart.notes);
  if (!n && !chart.history && !chart.charter) return null;
  return (
    <details className="sheetFacts">
      <summary>谱师、物量与历代定数</summary>
      <p>
        谱师　
        {chart.charter && chart.charter !== "-" ? chart.charter : "暂无记录"}
      </p>
      {n && (
        <>
          <div className="labNotes">
            {["TAP", "HOLD", "SLIDE", "TOUCH", "BREAK"].map((l, i) => (
              <span key={l}>
                {l}
                <strong>{[n.tap, n.hold, n.slide, n.touch, n.br][i]}</strong>
              </span>
            ))}
          </div>
          <p>
            总物量 {n.dx / 3}　满 DX 分 {n.dx}　TAP GREAT −{n.great.toFixed(4)}%
          </p>
        </>
      )}
      {chart.history ? (
        <>
          <p>日版定数变化 · 仅列有记录的变化节点</p>
          <ol>
            {chart.history.map(([v, x]) => (
              <li key={v}>
                {v} <b>{x.toFixed(1)}</b>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p>暂无历代定数变动记录</p>
      )}
    </details>
  );
}
export function SongRow({
  row,
  inspect,
  note,
}: {
  row: Row;
  inspect: Inspect;
  note?: string;
}) {
  return (
    <div className="labSong">
      <button onClick={() => inspect({ song: row.song, chart: row })}>
        <Cover id={row.id} title={row.song.title} />
        <span>
          <b>{row.song.title}</b>
          <small>
            {row.type === "dx" ? "DX" : "SD"} · {difficulties[row.index]}{" "}
            {row.chart.level}　{note || row.chart.level_value.toFixed(1)}
          </small>
        </span>
        <ChevronRight size={17} />
      </button>
      {canPlay(row) && (
        <a href={chartLink(row)} aria-label={"练习 " + row.song.title}>
          <Play size={17} />
        </a>
      )}
    </div>
  );
}
export function Roulette({ p, catalog, inspect, initial }: ToolProps) {
  const pool = useMemo(() => sheets(catalog), [catalog]);
  const levels = useMemo(
    () =>
      [...new Set(pool.map((r) => r.chart.level))].sort(
        (a, b) => parseInt(b) - parseInt(a) || b.length - a.length,
      ),
    [pool],
  );
  const command = normalize(initial);
  const color = command.match(/[绿黄红紫白]/)?.[0];
  const [level, l] = useState(command.match(/\d+\+?$/)?.[0] || ""),
    [kind, k] = useState(
      command.includes("dx") ? "dx" : /sd|标准/.test(command) ? "standard" : "",
    ),
    [diff, d] = useState(color ? String("绿黄红紫白".indexOf(color)) : ""),
    [mode, m] = useState(""),
    [size, count] = useState(command.includes("挑战") ? 4 : 1),
    [seed, roll] = useState(() => Math.random()),
    [previous, remember] = useState(() => new Set<number>());
  const scores = useMemo(
    () => new Map(p.scores.map((s) => [scoreKey(s), s])),
    [p.scores],
  );
  const choices = useMemo(
    () =>
      pool.filter(
        (r) =>
          (!level || r.chart.level === level) &&
          (!kind || kind === r.type) &&
          (!diff || +diff === r.index) &&
          (!mode ||
            (mode === "unplayed"
              ? !scores.has(scoreKey(r))
              : mode === "preview"
                ? canPlay(r)
                : scores.has(scoreKey(r)) &&
                  scores.get(scoreKey(r))!.achievement < 100)),
      ),
    [pool, scores, level, kind, diff, mode],
  );
  const songCount = useMemo(
    () => new Set(choices.map((r) => r.id)).size,
    [choices],
  );
  const results = useMemo(() => {
    let state = Math.floor(seed * 2147483646) + 1;
    return redraw(
      choices,
      size,
      previous,
      () => (state = (state * 16807) % 2147483647) / 2147483647,
    );
  }, [seed, choices, size, previous]);
  return (
    <div className="plus">
      <div className="labFields" onChange={() => remember(new Set())}>
        <select
          aria-label="选曲等级"
          value={level}
          onChange={(e) => l(e.target.value)}
        >
          <option value="">全部等级</option>
          {level && !levels.includes(level) && (
            <option value={level}>无此等级（{level}）</option>
          )}
          {levels.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <select
          aria-label="选曲类型"
          value={kind}
          onChange={(e) => k(e.target.value)}
        >
          <option value="">全部类型</option>
          <option value="dx">DX</option>
          <option value="standard">SD</option>
        </select>
        <select
          aria-label="选曲难度"
          value={diff}
          onChange={(e) => d(e.target.value)}
        >
          <option value="">全部谱色</option>
          {difficulties.map((x, i) => (
            <option key={x} value={i}>
              {x}
            </option>
          ))}
        </select>
        <select
          aria-label="选曲条件"
          value={mode}
          onChange={(e) => m(e.target.value)}
        >
          <option value="">不限成绩</option>
          <option value="unplayed">档案未收录</option>
          <option value="preview">可预览</option>
          <option value="below">未达 SSS</option>
        </select>
      </div>
      {[1, 3, 4].map((n) => (
        <button
          key={n}
          aria-pressed={size === n}
          onClick={() => {
            if (size !== n) {
              count(n);
              remember(new Set());
            }
          }}
        >
          {n === 4 ? "四曲挑战" : n + " 首"}
        </button>
      ))}
      {(level || kind || diff || mode) && (
        <button
          onClick={() => {
            remember(new Set());
            l("");
            k("");
            d("");
            m("");
          }}
        >
          清空条件
        </button>
      )}
      <button
        disabled={!choices.length}
        onClick={() => {
          remember(new Set(results.map((r) => r.id)));
          roll(Math.random());
        }}
      >
        <Shuffle size={16} />
        　重新抽取
      </button>
      <p role="status">
        符合条件的曲目 {songCount} 首 · 谱面 {choices.length} 张 · 同曲不重复
        {previous.size > 0 &&
          results.length === size &&
          results.some((r) => previous.has(r.id)) &&
          " · 新曲目不足，已用上组曲目补齐"}
        {results.length < size && " · 可选曲目不足，请放宽条件"}
      </p>
      {results.map((r) => (
        <SongRow
          key={scoreKey(r)}
          row={r}
          inspect={inspect}
          note={scores.get(scoreKey(r))?.achievement.toFixed(4).concat("%")}
        />
      ))}
      {size === 4 && results.length === 4 && (
        <p>
          四曲平均定数{" "}
          {(
            results.reduce((sum, r) => sum + r.chart.level_value, 0) / 4
          ).toFixed(2)}{" "}
          · 自选练习，不计官方段位
        </p>
      )}
    </div>
  );
}
function TapEstimate({ n }: { n: NonNullable<ReturnType<typeof noteStats>> }) {
  const [hits, set] = useState([0, 0, 0]);
  const loss = n.great * (hits[0] + 2.5 * hits[1] + 5 * hits[2]);
  return (
    <details>
      <summary>TAP 理论达成率</summary>
      <p>只计算普通 TAP，其余音符按满分计。共 {n.tap} 个 TAP。</p>
      <div className="courseFields">
        {["GREAT", "GOOD", "MISS"].map((j, i) => (
          <label key={j}>
            {j}
            <input
              type="number"
              min="0"
              max={n.tap}
              value={hits[i] || ""}
              placeholder="0"
              onChange={(e) =>
                set(
                  hits.map((v, k) =>
                    i === k ? Math.max(0, Math.floor(+e.target.value)) : v,
                  ),
                )
              }
            />
          </label>
        ))}
      </div>
      <strong>
        {hits.reduce((a, b) => a + b, 0) > n.tap
          ? "判定数量超过 TAP 总数"
          : (n.ceiling - loss).toFixed(4) + "%"}
      </strong>
    </details>
  );
}
export function Calculator({ catalog, inspect, initial }: ToolProps) {
  const [ds, set] = useState(initial.match(/\d+(?:\.\d+)?/)?.[0] || "14.5"),
    [q, search] = useState(""),
    [key, select] = useState(""),
    [target, goal] = useState(100.5);
  const rows = useMemo(
    () => sheets(catalog).filter((r) => noteStats(r.chart.notes)),
    [catalog],
  );
  const matches = rows
    .filter((r) =>
      [String(r.id), r.song.title, ...(r.song.aliases || [])].some((x) =>
        normalize(x).includes(normalize(q)),
      ),
    )
    .slice(0, 35);
  const active = matches.find((r) => scoreKey(r) === key) || matches[0],
    n = noteStats(active?.chart.notes);
  return (
    <div className="plus">
      <label>
        谱面定数
        <input
          type="number"
          min="1"
          max="15.9"
          step=".1"
          value={ds}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {+ds >= 1 && +ds <= 15.9 ? (
        <div className="labNotes">
          {gradeTable
            .slice(0, 6)
            .reverse()
            .map(([a, label]) => (
              <span key={a}>
                {label}
                <strong>{rating(+ds, a)}</strong>
                {a}%
              </span>
            ))}
        </div>
      ) : (
        <p>请输入 1 至 15.9 之间的定数</p>
      )}
      <h3>单曲容错与 DX 星数</h3>
      <input
        aria-label="计算谱面"
        placeholder="搜索曲名、别名或 ID"
        value={q}
        onChange={(e) => {
          search(e.target.value);
          select("");
        }}
      />
      {active && n ? (
        <>
          <select
            aria-label="选择计算谱面"
            value={scoreKey(active)}
            onChange={(e) => select(e.target.value)}
          >
            {matches.map((r) => (
              <option key={scoreKey(r)} value={scoreKey(r)}>
                {r.song.title} · {r.type === "dx" ? "DX" : "SD"}{" "}
                {difficulties[r.index]} {r.chart.level}
              </option>
            ))}
          </select>
          <SongRow row={active} inspect={inspect} />
          <button onClick={() => set(active.chart.level_value.toFixed(1))}>
            使用此谱定数 {active.chart.level_value.toFixed(1)}
          </button>
          <label>
            目标达成率
            <select value={target} onChange={(e) => goal(+e.target.value)}>
              {gradeTable.slice(0, 6).map(([a, label]) => (
                <option key={a} value={a}>
                  {label} · {a}%
                </option>
              ))}
            </select>
          </label>
          <p>
            {n.ceiling < target
              ? "理论上限低于目标"
              : "若其余全部完美，最多可损失相当于 " +
                Math.floor((n.ceiling - target) / n.great + 1e-8) +
                " 个 TAP GREAT"}{" "}
            · 每个损失 {n.great.toFixed(4)}%
          </p>
          <div className="labNotes">
            {[85, 90, 93, 95, 97].map((v, i) => (
              <span key={v}>
                ★ {i + 1}
                <strong>{Math.ceil((n.dx * v) / 100)}</strong>
                {v}%
              </span>
            ))}
          </div>
          <TapEstimate key={scoreKey(active)} n={n} />
          <ChartFacts chart={active.chart} />
        </>
      ) : (
        <p>没有匹配的物量数据</p>
      )}
    </div>
  );
}
export function HistoryChart({ catalog, inspect, initial }: ToolProps) {
  const [q, search] = useState(
    initial.replace(/^(历代定数|定数变化图|多版本定数图)/, "").trim(),
  );
  const [key, choose] = useState("");
  const hits = useMemo(
    () =>
      sheets(catalog)
        .filter(
          (r) =>
            r.chart.history?.length &&
            [String(r.id), r.song.title, ...(r.song.aliases || [])].some((v) =>
              normalize(v).includes(normalize(q)),
            ),
        )
        .sort(
          (a, b) =>
            +!!q * (Number(b.id === Number(q)) - Number(a.id === Number(q))) ||
            b.chart.history!.length - a.chart.history!.length,
        ),
    [catalog, q],
  );
  const rows = hits.slice(0, 60);
  const r = rows.find((r) => scoreKey(r) === key) || rows[0];
  const history = r?.chart.history || [];
  const values = history.map((x) => x[1]),
    lo = Math.min(...values),
    hi = Math.max(...values);
  const x = (i: number) => 30 + (320 * i) / Math.max(1, history.length - 1);
  const y = (v: number) => 125 - (88 * (v - lo)) / Math.max(0.1, hi - lo);
  return (
    <div className="plus">
      <input
        placeholder="按曲名、别名或 ID 查历代定数"
        aria-label="历代定数检索"
        value={q}
        onChange={(e) => {
          search(e.target.value);
          choose("");
        }}
      />
      <p>
        {hits.length} 张有历史变化的谱面 · 最多列出 60
        张，优先展示变化次数较多的谱面。
      </p>
      {r && (
        <>
          <select
            aria-label="历史谱面"
            value={scoreKey(r)}
            onChange={(e) => choose(e.target.value)}
          >
            {rows.map((t) => (
              <option key={scoreKey(t)} value={scoreKey(t)}>
                {t.song.title} · {t.type === "dx" ? "DX" : "SD"}{" "}
                {difficulties[t.index]}
              </option>
            ))}
          </select>
          <SongRow row={r} inspect={inspect} />
          <svg
            style={{
              width: "100%",
              display: "block",
              maxWidth: 650,
              margin: "auto",
            }}
            viewBox="0 0 380 160"
            role="img"
            aria-label="定数轨迹"
          >
            <path
              d="M30 37H350M30 81H350M30 125H350"
              stroke="var(--line)"
              fill="none"
              strokeDasharray="4 4"
            />
            <polyline
              points={history.map(([, v], i) => x(i) + "," + y(v)).join(" ")}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            {history.map(([label, v], i) => (
              <g key={label}>
                <circle cx={x(i)} cy={y(v)} r="4" fill="var(--accent)" />
                <text
                  x={x(i)}
                  y={y(v) - 12}
                  textAnchor="middle"
                  fontSize="11"
                  fill="var(--ink)"
                >
                  {v.toFixed(1)}
                </text>
                <title>
                  {label} · {v}
                </title>
              </g>
            ))}
          </svg>
          <p>日版定数 · 横轴为变化顺序，数据来自 Miruku。</p>
          {history.map(([label, v], i) => (
            <p key={label}>
              {label}　<b>{v.toFixed(1)}</b>　
              {i > 0 &&
                (v > values[i - 1] ? "↑" : "↓") +
                  Math.abs(v - values[i - 1]).toFixed(1)}
            </p>
          ))}
        </>
      )}
    </div>
  );
}
