import { useState } from "react";
import { motion } from "motion/react";
import {
  TrendingUp,
  ChartPie,
  ArrowUpRight,
  ChartSpline,
  ChevronRight,
} from "lucide-react";
import type { Profile, Point } from "../shared/model";
import { fmt, Menu, reduced } from "./ui";
const day = (str: string) => str.substring(5, 10).replace("-", "/");
export function Trend({ profile }: { profile: Profile }) {
  const [range, set] = useState("30"),
    [hover, inspect] = useState(-1);
  const last = profile.trend.at(-1);
  const data = profile.trend.filter(
    (p) =>
      last &&
      Date.parse(last.date) - Date.parse(p.date) < Number(range) * 86400000,
  );
  const current = data[hover] || last;
  const diff = current && data.length ? current.total - data[0].total : 0;
  return (
    <section className="card trend">
      <div className="cardTitle">
        <h2>
          <TrendingUp />
          Rating 趋势
        </h2>
        <Menu
          value={range}
          label={"近 " + range + " 天"}
          cls="period"
          items={["7", "30", "90"].map((k) => [k, "近 " + k + " 天"])}
          onPick={(v) => {
            inspect(-1);
            set(v);
          }}
        />
      </div>
      {data.length < 2 ? (
        <div className="empty">
          <ChartSpline />
          <span>
            {last ? "当前时段还没有足够的记录" : "该数据源没有返回历史记录"}
          </span>
        </div>
      ) : (
        <>
          <div className="trendStats">
            <strong>{fmt(current!.total)}</strong>
            <span className={"change " + (diff < 0 ? "negative" : "")}>
              <ArrowUpRight size={16} />
              {diff > 0 ? "+" : ""}
              {diff}
            </span>
            <span className="trendDate">
              {day(current!.date)}
              {hover < 0 && " 更新"}
            </span>
          </div>
          <Graph data={data} hover={hover} inspect={inspect} key={range} />
        </>
      )}
    </section>
  );
}
function Graph({
  data,
  hover,
  inspect,
}: {
  data: Point[];
  hover: number;
  inspect: (n: number) => void;
}) {
  const values = data.map((p) => p.total),
    min = Math.min(...values),
    max = Math.max(...values),
    dates = data.map((p) => Date.parse(p.date));
  const step =
    [
      5, 10, 20, 25, 50, 100, 150, 200, 250, 500, 1000, 2000, 3000, 5000, 10000,
    ].find((s) => Math.floor(min / s) * s + s * 4 >= max) || 10000;
  const low = Math.floor(min / step) * step,
    days = dates.at(-1)! - dates[0];
  const pts = data.map((p, i) => ({
    x: 300 * (days ? (dates[i] - dates[0]) / days : i / (data.length - 1)),
    y: 124 - (120 * (p.total - low)) / (4 * step),
  }));
  // Use the actual time intervals between observations. Flat sections stay flat.
  const path = pts
    .map(({ x, y }, i) => {
      if (!i) return "M0 " + y;
      const prev = pts[i - 1],
        mid = (x + prev.x) / 2;
      return "C" + mid + " " + prev.y + " " + mid + " " + y + " " + x + " " + y;
    })
    .join(" ");
  const active = pts[hover] ? hover : data.length - 1,
    p = pts[active];
  function scrub(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect(),
      x = ((e.clientX - rect.left) / rect.width) * 300;
    inspect(
      pts.reduce(
        (best, q, i) =>
          Math.abs(q.x - x) < Math.abs(pts[best].x - x) ? i : best,
        0,
      ),
    );
  }
  const ticks = Math.min(4, data.length - 1);
  return (
    <div className="chartWrap">
      <div className="yLabels">
        {[4, 3, 2, 1, 0].map((n) => (
          <span key={n}>{fmt(low + n * step)}</span>
        ))}
      </div>
      <div
        className="graph"
        role="slider"
        aria-label="按日期查看 Rating"
        aria-valuemin={1}
        aria-valuemax={data.length}
        aria-valuenow={active + 1}
        aria-valuetext={data[active].date + " · " + values[active]}
        tabIndex={0}
        onPointerMove={scrub}
        onPointerDown={scrub}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") inspect(-1);
        }}
        onBlur={() => inspect(-1)}
        onKeyDown={(e) => {
          const move: Record<string, number> = {
            ArrowLeft: active - 1,
            ArrowRight: active + 1,
            Home: 0,
            End: data.length - 1,
          };
          if (e.key === "Escape") inspect(-1);
          if (Object.hasOwn(move, e.key)) {
            e.preventDefault();
            inspect(Math.min(data.length - 1, Math.max(0, move[e.key])));
          }
        }}
      >
        <svg viewBox="0 0 300 128" preserveAspectRatio="none">
          <defs>
            <linearGradient x1="0" y1="0" x2="0" y2="1" id="mint">
              <stop offset="0%" stopColor="#4984ff" stopOpacity=".34" />
              <stop offset="100%" stopColor="#6287ff" stopOpacity=".015" />
            </linearGradient>
          </defs>
          {[4, 34, 64, 94, 124].map((y) => (
            <path
              key={y}
              d={"M0 " + y + "H300"}
              stroke="var(--grid)"
              strokeDasharray="3 4"
            />
          ))}
          <motion.path
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: reduced() ? 0 : 0.8 }}
            d={path + "V125H0Z"}
            fill="url(#mint)"
          />
          <motion.path
            d={path}
            fill="none"
            stroke="var(--chart)"
            strokeLinecap="round"
            strokeWidth="3"
            vectorEffect="non-scaling-stroke"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{
              duration: reduced() ? 0 : 0.85,
              ease: [0.2, 0.75, 0.25, 1],
            }}
          />
        </svg>
        {hover >= 0 && (
          <div className="guide" style={{ left: p.x / 3 + "%" }} />
        )}
        <div
          className="graphPoint"
          style={{ left: p.x / 3 + "%", top: p.y / 1.28 + "%" }}
        />
        <div className="xLabels">
          {Array.from({ length: ticks + 1 }, (_, n) => (
            <span key={n}>
              {day(new Date(dates[0] + (days * n) / ticks).toISOString())}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
const colors = ["#355dff", "#43c3e9", "#9d81f7", "#ffbc3b", "#fb738d"],
  labels = ["SSS+", "SSS", "SS+", "SS", "其他"];
export function Distribution({
  profile,
  onGrade,
}: {
  profile: Profile;
  onGrade: (grade: string) => void;
}) {
  const [hover, set] = useState(-1);
  const counts = [0, 0, 0, 0, 0];
  profile.scores.forEach(
    ({ achievement: a }) =>
      counts[a >= 100.5 ? 0 : a >= 100 ? 1 : a >= 99.5 ? 2 : a >= 99 ? 3 : 4]++,
  );
  const total = profile.scores.length;
  let offset = 0;
  return (
    <section className="card distribution">
      <div className="cardTitle">
        <h2>
          <ChartPie />
          评级分布
        </h2>
        <span className="muted">最佳成绩</span>
      </div>
      {total ? (
        <div className="donutBody">
          <div className="donut" onPointerLeave={() => set(-1)}>
            <svg viewBox="0 0 120 120" aria-hidden="true">
              {counts.map((n, i) => {
                const part = (n / total) * 100;
                const gap = Math.min(part * 0.2, part === 100 ? 0 : 0.7);
                const item =
                  n > 0 ? (
                    <circle
                      cx="60"
                      cy="60"
                      r="50"
                      key={i}
                      pathLength="100"
                      stroke={colors[i]}
                      strokeDasharray={part - gap + " 100"}
                      strokeDashoffset={-offset}
                      fill="none"
                      strokeWidth={hover === i ? 17 : 13}
                      opacity={hover < 0 || hover === i ? 1 : 0.55}
                      onPointerEnter={() => set(i)}
                      onClick={() => onGrade(labels[i])}
                    />
                  ) : null;
                offset += part;
                return item;
              })}
            </svg>
            <div>
              <strong>
                {hover < 0
                  ? fmt(total)
                  : ((counts[hover] * 100) / total).toFixed(1) + "%"}
              </strong>
              {hover < 0 ? "张谱面" : labels[hover]}
            </div>
          </div>
          <div className="legend" onPointerLeave={() => set(-1)}>
            {labels.map((v, i) => (
              <button
                key={v}
                disabled={!counts[i]}
                onFocus={() => set(i)}
                onBlur={() => set(-1)}
                onPointerEnter={() => set(i)}
                className={i === hover ? "highlight" : ""}
                onClick={() => onGrade(v)}
              >
                <i style={{ background: colors[i] }} />
                {v}
                <strong>{fmt(counts[i])}</strong>
                <ChevronRight size={14} />
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="empty">暂无成绩</div>
      )}
    </section>
  );
}
