import { useMemo, useState, useRef, useEffect, useId } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Milestone,
  ArrowUpRight,
} from "lucide-react";
import { career, calendarDays, localDay } from "../shared/career";
import {
  difficulties,
  scoreKey,
  type Profile,
  type Score,
  type Point,
} from "../shared/model";
import type { Summary } from "../shared/uploads";
import type { ToolProps } from "./LabTools";
import { Cover, request, showcase } from "./ui";
import "./career.css";

const fmt = (n: number) => n.toLocaleString("zh-CN");
async function supplement(p: Profile, active: () => boolean) {
  const source = p.source;
  if (source !== "local" && source !== "adx") return { rows: [], batches: 0 };
  const rows: Score[] = [];
  let batches = 0;
  if (!showcase && !(await request<{ name: string | null }>("account")).name)
    throw Error("登录后可补充账号档案的上传明细。");
  if (!active()) return { rows, batches };
  const list = showcase
    ? (await import("./preview")).uploads().filter((b) => b.source === source)
    : await request<Summary[]>("uploads?source=" + source);
  if (list.length && list[0].at > p.updated)
    throw Error("档案已更新，请先刷新成绩。");
  for (const batch of list.slice(0, 5)) {
    if (!active() || batch.count + rows.length > 6000) break;
    const scores =
      "items" in batch
        ? batch.items
        : await request<Score[]>("uploads/" + batch.id);
    rows.push(...scores);
    batches++;
  }
  return { rows, batches };
}

function RatingPath({ points }: { points: Point[] }) {
  const [selected, pick] = useState(points.length - 1);
  const id = useId();
  if (!points.length) return <p>此档案没有可用的 Rating 轨迹。</p>;
  const index = Math.min(points.length - 1, selected);
  const current = points[index],
    gain = current.total - points[0].total;
  const values = points.map((x) => x.total);
  const min = Math.min(...values),
    max = Math.max(...values);
  const first = Date.parse(points[0].date),
    last = Date.parse(points.at(-1)!.date);
  const coords = points.map((t) => ({
    x:
      last === first
        ? 200
        : 10 + (380 * (Date.parse(t.date) - first)) / (last - first),
    y: min === max ? 75 : 135 - (120 * (t.total - min)) / (max - min),
  }));
  const { x, y } = coords[index];
  const path = "M" + coords.map((c) => c.x + "," + c.y).join(" L");
  return (
    <>
      <div className="careerValue">
        <strong>{fmt(current.total)}</strong>
        <b>
          {gain < 0 ? "" : "+"}
          {fmt(gain)} 较首日
        </b>
        <time>{current.date}</time>
      </div>
      <svg
        viewBox="0 0 400 150"
        className="careerChart"
        role="img"
        aria-label={"Rating 轨迹 · " + points.length + " 日"}
        onClick={(e) => {
          const target =
            ((e.clientX - e.currentTarget.getBoundingClientRect().left) /
              e.currentTarget.getBoundingClientRect().width) *
            400;
          pick(
            coords.reduce(
              (i, c, k) =>
                Math.abs(c.x - target) < Math.abs(coords[i].x - target) ? k : i,
              0,
            ),
          );
        }}
      >
        <defs>
          <linearGradient id={id} x1="0%" x2="0%" y1="0%" y2="100%">
            <stop stopColor="currentColor" stopOpacity=".3" />
            <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
          </linearGradient>
        </defs>
        {[15, 55, 95, 135].map((n) => (
          <line
            key={n}
            x1="10"
            x2="390"
            y1={n}
            y2={n}
            stroke="var(--grid)"
            strokeDasharray="4 5"
          />
        ))}
        {points.length > 1 && (
          <>
            <path d={path + " L390,146 L10,146 Z"} fill={"url(#" + id + ")"} />
            <path
              d={path}
              stroke="currentColor"
              strokeWidth="3"
              strokeLinejoin="round"
              fill="none"
            />
          </>
        )}
        <line
          x1={x}
          x2={x}
          y1={y}
          y2="146"
          stroke="currentColor"
          strokeDasharray="4 4"
        />
        <circle
          cx={x}
          cy={y}
          r="6"
          fill="currentColor"
          stroke="var(--card)"
          strokeWidth="3"
        />
      </svg>
      {points.length > 1 ? (
        <>
          <input
            type="range"
            aria-label="查看 Rating 日期"
            min={0}
            max={points.length - 1}
            value={index}
            aria-valuetext={current.date + " Rating " + current.total}
            onChange={(e) => pick(+e.target.value)}
          />
          <div className="careerEnds">
            <time>{points[0].date}</time>
            <time>{points.at(-1)!.date}</time>
          </div>
        </>
      ) : (
        <p>目前仅有一个数据点。</p>
      )}
    </>
  );
}

export function Career(props: ToolProps) {
  return (
    <Journey
      key={[props.p.source, props.p.updated, props.initial].join(":")}
      {...props}
    />
  );
}
function Journey({ p, inspect, initial }: ToolProps) {
  const [history, fill] = useState<Score[]>([]),
    [status, report] = useState(""),
    [busy, wait] = useState(false),
    [loaded, done] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const data = useMemo(() => career(p, history), [p, history]);
  const { ordered, days, streak, trend, milestones, peak } = data;
  const now = localDay(new Date());
  const latest = [...days.keys()].at(-1) || now;
  const initDay = initial.match(/\d{4}-\d\d-\d\d/)?.[0];
  const [date, select] = useState(
    initDay && days.has(initDay) ? initDay : latest,
  );
  const [limit, more] = useState(8);
  const month = date.slice(0, 7);
  const months = [
    ...new Set([
      now.slice(0, 7),
      ...[...days.keys()].map((d) => d.slice(0, 7)),
    ]),
  ].sort();
  const pos = months.indexOf(month);
  const cells = calendarDays(month);
  const dates = cells.filter((d) => days.has(d));
  const rows = days.get(date) || [];
  function choose(day: string) {
    select(day);
    more(8);
  }
  function switchMonth(m: string) {
    choose([...days.keys()].filter((d) => d.startsWith(m)).at(-1) || now);
  }
  async function extend() {
    wait(true);
    report("正在读取本档案上传记录…");
    try {
      const result = await supplement(p, () => alive.current);
      if (!alive.current) return;
      fill(result.rows);
      const merged = career(p, result.rows);
      if (!days.size && merged.days.size)
        choose([...merged.days.keys()].at(-1)!);
      report(
        result.batches
          ? "已合并 " +
              result.batches +
              " 批，新增 " +
              (merged.ordered.length - ordered.length) +
              " 条有时间记录。"
          : "没有符合范围的上传记录。",
      );
      done(true);
    } catch (e) {
      report((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="career">
      <div className="careerHeader">
        <div>
          <span>记录天数</span>
          <strong>{fmt(days.size)}</strong>
        </div>
        <div>
          <span>最长连续</span>
          <strong>
            {streak}
            <small> 天</small>
          </strong>
        </div>
        <div>
          <span>历史最高 Rating</span>
          <strong>{trend.length ? fmt(peak) : "—"}</strong>
        </div>
      </div>
      <div className="careerScope">
        <p>
          {p.source === "demo" ? "示例档案 · " : ""}
          {fmt(ordered.length)} 条有效记录 ·{" "}
          {ordered.length
            ? localDay(new Date(ordered[0].time!)) + " 至 " + latest
            : "暂无游玩时间"}
        </p>
        <details>
          <summary>统计范围与时间来源</summary>
          <p>
            按设备本地日期统计当前档案的可见成绩与近期记录，同谱同一时刻去重。包含最后游玩日，排除明确标记的上传时间、无效日期和未来记录。旧档可能混有同步时间。未标记的日期表示缺少记录，不代表当天没有出勤。
          </p>
          <p>
            里程碑为可见样本中的首次记录，排除仅有最后游玩时间的标记。部分最佳成绩合并过不同时间的连击标记，无法确认实际首次达成日。Rating
            按档案趋势的每日末值展示，缺失日期间仅连线。
            {(p.source === "adx" || p.source === "local") &&
              "本地档案与 AstroDX 的 Rating 来自上传日期。"}
          </p>
        </details>
        {(p.source === "local" || p.source === "adx") && (
          <div>
            {!loaded && (
              <button className="careerAdd" onClick={extend} disabled={busy}>
                补充本档案最近上传记录
              </button>
            )}
            <small role="status">
              {status ||
                "按需读取最近 5 批，合计最多 6,000 条。仅用于本次查看。"}
            </small>
          </div>
        )}
      </div>
      <div className="careerGrid">
        <div className="careerBox">
          <h3>
            <CalendarDays />
            出勤日历
          </h3>
          <div className="careerMonths">
            <button
              disabled={pos <= 0}
              aria-label="上一个有记录的月份"
              onClick={() => switchMonth(months[pos - 1])}
            >
              <ChevronLeft />
            </button>
            <select
              aria-label="出勤月份"
              value={month}
              onChange={(e) => switchMonth(e.target.value)}
            >
              {months.map((m) => (
                <option key={m} value={m}>
                  {m.replace("-", " 年 ")} 月
                </option>
              ))}
            </select>
            <button
              disabled={pos >= months.length - 1}
              aria-label="下一个月份"
              onClick={() => switchMonth(months[pos + 1])}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="careerCalendar">
            {[..."一二三四五六日"].map((v) => (
              <span key={v}>{v}</span>
            ))}
            {cells.map((d, i) => {
              if (!d) return <span key={i} />;
              const n = days.get(d)?.length || 0;
              return (
                <button
                  key={d}
                  data-heat={n >= 10 ? 3 : n >= 4 ? 2 : n ? 1 : 0}
                  aria-pressed={date === d}
                  aria-label={d + " · " + n + " 条记录"}
                  onClick={() => choose(d)}
                >
                  {+d.slice(-2)}
                </button>
              );
            })}
          </div>
          <div className="careerScale">
            <span>本月 {dates.length} 天</span>
            <i />
            1–3
            <i />
            4–9
            <i />
            10+
          </div>
          <div className="careerLog">
            <h4>
              {date} · {rows.length} 条
            </h4>
            {!rows.length && <p>当天暂无可见游玩记录。</p>}
            {rows.slice(0, limit).map((s) => (
              <button
                key={scoreKey(s) + s.time}
                onClick={() => inspect({ score: s })}
              >
                <Cover id={s.id} title={s.title} />
                <span>
                  <strong>{s.title}</strong>
                  <small>
                    {new Date(s.time!).toLocaleTimeString("zh-CN", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    · {s.type === "dx" ? "DX" : "SD"} {difficulties[s.index]}{" "}
                    {s.level}
                  </small>
                </span>
                <b>{s.achievement.toFixed(4)}%</b>
              </button>
            ))}
            {rows.length > limit && (
              <button className="textButton" onClick={() => more(limit + 12)}>
                更多记录
              </button>
            )}
          </div>
        </div>
        <div className="careerAside">
          <div className="careerBox">
            <h3>
              <TrendingUp />
              Rating 轨迹
            </h3>
            <RatingPath points={trend} />
          </div>
          <div className="careerBox">
            <h3>
              <Milestone />
              可见里程碑
            </h3>
            {!milestones.length && <p>还没有足够的带时间记录。</p>}
            <ol className="careerLine">
              {milestones.map(({ label, date, score, total }) => (
                <li key={label}>
                  <time>{date}</time>
                  <strong>{label}</strong>
                  {score ? (
                    <button onClick={() => inspect({ score })}>
                      <span>
                        {score.title} · {score.achievement.toFixed(4)}%
                      </span>
                      <ArrowUpRight size={15} />
                    </button>
                  ) : (
                    <small>当日 Rating {total}</small>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
