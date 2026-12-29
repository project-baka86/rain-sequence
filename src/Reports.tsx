import { attendance, localDay } from "../shared/career";
import { period } from "../shared/lab";
import { useState, useEffect } from "react";
import { Modal, request, showcase } from "./ui";
import { scoreKey, sources, type Profile, type Score } from "../shared/model";
import { scoreTimestamp, stamp } from "../shared/uploads";

import { suggestions } from "../shared/insights";
import type { Song } from "../shared/model";
export const viewed = new Map<string, Profile>();
async function download(c: HTMLCanvasElement, file: string) {
  const blob = await new Promise<Blob | null>((resolve) =>
    c.toBlob(resolve, "image/png"),
  );
  if (!blob) throw Error("PNG encoding failed");
  const a = document.createElement("a");
  a.download = file + ".png";
  const url = URL.createObjectURL(blob);
  a.href = url;
  try {
    a.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}
function canvas(w: number, h: number, night: boolean) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, night ? "#101932" : "#ecf5ff");
  g.addColorStop(1, night ? "#323253" : "#cdc9ef");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  return { c, ctx };
}
function pen(ctx: CanvasRenderingContext2D, night: boolean) {
  return (
    t: string,
    x: number,
    y: number,
    size: number,
    max: number,
    color?: string,
  ) => {
    ctx.fillStyle = color || (night ? "#f1f5ff" : "#182a49");
    ctx.font = "bold " + size + "px sans-serif";
    ctx.fillText(t, x, y, max);
  };
}
export { BestStudio as ExportBest } from "./BestStudio";
type Point = {
  source: keyof typeof sources;
  at: string;
  achievement: number;
  time?: string;
  timeSource?: Score["timeSource"];
};
export function SongLog({
  chart,
}: {
  chart: Pick<Score, "id" | "index" | "type">;
}) {
  const [rows, set] = useState<Point[]>(),
    [error, fail] = useState(""),
    [filter, pick] = useState("");
  const key = scoreKey(chart);
  const [opened, activate] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!opened) return;
    let live = true;
    async function get() {
      try {
        const data = showcase
          ? (await import("./preview"))
              .uploads()
              .filter((b) => !filter || b.source === filter)
              .slice(0, 100)
              .flatMap((b) =>
                b.items
                  .filter((s) => scoreKey(s) === key)
                  .map((s) => ({ ...s, at: b.at, source: b.source })),
              )
          : await request<Point[]>(
              "track/" +
                key +
                (filter ? "?source=" + encodeURIComponent(filter) : ""),
            );
        if (live) set(filter ? data.filter((r) => r.source === filter) : data);
      } catch (e) {
        if (live) fail((e as Error).message);
      }
    }
    void get();
    return () => {
      live = false;
    };
  }, [key, filter, opened, attempt]);
  const records = rows ?? [];
  const values = records.map((x) => x.achievement),
    max = Math.max(...values),
    min = Math.min(...values);
  return (
    <div className="plus">
      <details
        onToggle={(e) => {
          if (e.currentTarget.open) activate(true);
        }}
      >
        <summary>单曲历史与跨服对比</summary>
        <p>本次浏览查询过的各服档案</p>
        {[...viewed.values()].map((p) => {
          const s = p.scores.find((s) => scoreKey(s) === key);
          return s && p.source !== "empty" ? (
            <p key={p.source}>
              {sources[p.source]} · {p.name} · {s.achievement.toFixed(4)}%
            </p>
          ) : null;
        })}
        <select
          value={filter}
          aria-label="历史来源"
          onChange={(e) => {
            set(undefined);
            fail("");
            pick(e.target.value);
          }}
        >
          <option value="">全部上传来源</option>
          {Object.entries(sources).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        {records.length ? (
          <>
            <p>
              {filter ? "该来源" : "全部来源"}最近 100 批中的最佳{" "}
              {max.toFixed(4)}% · 共 {records.length} 次
            </p>
            {values.length > 1 && (
              <svg viewBox="0 0 310 84" aria-label="上传达成率趋势">
                <polyline
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="2"
                  points={values
                    .slice()
                    .reverse()
                    .map((v, i) =>
                      [
                        5 + (300 * i) / (values.length - 1),
                        max === min ? 42 : 78 - ((v - min) * 72) / (max - min),
                      ].join(","),
                    )
                    .join(" ")}
                />
              </svg>
            )}
            {records.map((r, i) => (
              <p key={i}>
                {sources[r.source]} · {r.achievement.toFixed(4)}%<br />
                本站上传 {stamp(r.at)}
                {r.time && " · " + scoreTimestamp(r)}
              </p>
            ))}
          </>
        ) : error ? (
          <div role="alert">
            {error}
            <button
              className="textButton"
              onClick={() => {
                fail("");
                retry((v) => v + 1);
              }}
            >
              重试
            </button>
          </div>
        ) : (
          <p role="status">{rows ? "最近 100 批中暂无对应记录" : "读取中…"}</p>
        )}
      </details>
    </div>
  );
}
type ReportProps = { p: Profile; catalog: Song[]; initial?: string };
const modes = ["今日出勤", "周报", "月报", "年度报告"];
export function Reports(props: ReportProps) {
  return <ReportPicker key={props.initial} {...props} />;
}
function ReportPicker({ p, catalog, initial = "" }: ReportProps) {
  const [mode, show] = useState(modes.includes(initial) ? initial : "");
  return (
    <div className="plus">
      {(initial ? modes : ["今日出勤", "年度报告"]).map((m) => (
        <button key={m} onClick={() => show(m)}>
          {m}
        </button>
      ))}
      {mode && (
        <Modal title={mode} onClose={() => show("")}>
          <div className="plus">
            <div role="group" aria-label="报告周期">
              {modes.map((m) => (
                <button
                  key={m}
                  aria-pressed={mode === m}
                  onClick={() => show(m)}
                >
                  {m}
                </button>
              ))}
            </div>
            <ReportBody key={mode} p={p} catalog={catalog} mode={mode} />
          </div>
        </Modal>
      )}
    </div>
  );
}
function ReportBody({ p, catalog, mode }: ReportProps & { mode: string }) {
  const today = new Date();
  const [year, pick] = useState(today.getFullYear());
  const [from, to] = period(mode, year, today);
  const start = from.toISOString(),
    end = to.toISOString();
  const [change, update] = useState("");
  const [waiting, wait] = useState(p.source === "adx" || p.source === "local");
  useEffect(() => {
    let live = true;
    update("");
    if (!["local", "adx"].includes(p.source)) {
      wait(false);
      return;
    }
    wait(true);
    async function read() {
      if (showcase) {
        const rows = (await import("./preview"))
          .uploads()
          .filter(
            (b) =>
              b.source === p.source &&
              b.at >= start &&
              b.at < end &&
              b.delta != null,
          );
        return {
          gain: rows.reduce((sum, b) => sum + (b.delta || 0), 0),
          improved: rows.reduce((sum, b) => sum + (b.improved || 0), 0),
          batches: rows.length,
        };
      }
      return request<{ gain: number; improved: number; batches: number }>(
        "changes/" +
          p.source +
          "?" +
          new URLSearchParams({
            from: start,
            to: end,
          }),
      );
    }
    read()
      .then((x) => {
        if (live && x.batches)
          update(
            "上传 " +
              x.batches +
              " 批 · 刷新纪录 " +
              x.improved +
              " 次 · Rating " +
              (x.gain >= 0 ? "+" : "") +
              x.gain,
          );
      })
      .catch(() => {
        if (live) update("无法读取上传统计");
      })
      .finally(() => {
        if (live) wait(false);
      });
    return () => {
      live = false;
    };
  }, [p.source, start, end]);
  const { ordered } = attendance(p, [], today);
  const rows = ordered.filter((x) => {
    const t = new Date(x.time!);
    return t >= from && t < to;
  });
  const freq = new Map<string, number>();
  let mins = 0;
  rows.forEach((s, i) => {
    freq.set(s.title, (freq.get(s.title) || 0) + 1);
    if (i) {
      const gap = (Date.parse(s.time!) - Date.parse(rows[i - 1].time!)) / 60000;
      if (gap <= 30) mins += gap;
    }
  });
  const popular = [...freq].sort((a, b) => b[1] - a[1])[0];
  const dateOf = (d: string) =>
    new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? d + "T00:00:00" : d);
  const validTrend = p.trend.filter(
    (x) => dateOf(x.date) <= today && Number.isFinite(x.total) && x.total >= 0,
  );
  const trend = validTrend
    .filter((x) => {
      const t = dateOf(x.date);
      return t >= from && t < to;
    })
    .sort((a, b) => +dateOf(a.date) - +dateOf(b.date));
  const label = (d: Date) => d.toLocaleDateString("zh-CN");
  const range =
    mode === "今日出勤"
      ? label(from)
      : label(from) + " – " + label(new Date(+to - 1));

  const sessions = new Set(rows.map((x) => localDay(new Date(x.time!)))).size;
  const ap = rows.filter((s) => s.fc.startsWith("ap")).length;
  const summary = [
    mode === "年度报告"
      ? year +
        " · " +
        (!rows.length
          ? "暂无游玩记录"
          : ap / rows.length > 0.1
            ? "精度派"
            : sessions > 30
              ? "常驻玩家"
              : "探索派")
      : range,
    sessions + " 天 · " + rows.length + " 条游玩记录",
    "FC 以上 " + rows.filter((s) => !!s.fc).length + "  /  AP 以上 " + ap,
    "连续游玩时长约 " + Math.round(mins) + " 分钟",
    "高频曲目 · " + (popular ? popular[0] + " × " + popular[1] : "暂无"),
  ];
  if (trend.length >= 2)
    summary.push("Rating " + trend[0].total + " → " + trend.at(-1)!.total);
  if (change) summary.push(change);
  const [exporting, setExporting] = useState(false);
  const [failed, setFailed] = useState(false);
  async function save() {
    if (exporting || waiting) return;
    setExporting(true);
    setFailed(false);
    try {
      const { c, ctx } = canvas(1200, 1400, true),
        text = pen(ctx, true);
      text("Quartz  /  " + mode, 90, 155, 62, 990);
      text(p.name, 90, 320, 86, 990);
      summary.forEach((x, i) => text(x, 90, 510 + i * 118, 49, 1010));
      text("基于当前档案可见记录", 90, 1320, 34, 960);
      await download(c, "Quartz-" + mode + "-" + localDay(from));
    } catch {
      setFailed(true);
    } finally {
      setExporting(false);
    }
  }
  return (
    <>
      {mode === "年度报告" && (
        <select
          aria-label="报告年份"
          value={year}
          onChange={(e) => pick(+e.target.value)}
        >
          {[
            ...new Set([
              today.getFullYear(),
              ...validTrend
                .map((x) => dateOf(x.date).getFullYear())
                .filter(Number.isFinite),
              ...ordered.map((x) => new Date(x.time!).getFullYear()),
            ]),
          ]
            .sort((a, b) => b - a)
            .map((y) => (
              <option key={y}>{y}</option>
            ))}
        </select>
      )}
      <section key={year}>
        {summary.map((t) => (
          <h3 key={t}>{t}</h3>
        ))}
      </section>
      <p>
        上传增量按保留批次的上传日期统计，首次建档从 0
        起算。游玩统计仅使用当前档案带时间的成绩与近期记录，排除上传时间与未来记录，同谱同一时刻去重。来源未标明的旧记录可能含同步时间。超过
        30 分钟的间隔不计入时长，缺少完整记录时仅供参考。
      </p>
      {waiting && <p role="status">正在汇总本期上传记录…</p>}
      {failed && <p role="alert">报告导出失败，请重试。</p>}
      <button disabled={waiting || exporting} onClick={save}>
        {exporting ? "正在生成报告…" : "导出报告 PNG"}
      </button>
      <h3>今日推荐练习</h3>
      {suggestions(p, catalog)
        .slice(0, 3)
        .map((x) => (
          <p key={scoreKey(x.s)}>
            {x.s.title} · {x.target}% · +{x.gain} RA
          </p>
        ))}
      {rows
        .slice()
        .reverse()
        .map((s, i) => (
          <p key={i}>
            {scoreTimestamp(s)} · {s.title} · {s.achievement.toFixed(4)}%
          </p>
        ))}
    </>
  );
}
