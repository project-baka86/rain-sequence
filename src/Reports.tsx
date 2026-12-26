import { period } from "../shared/lab";
import { useState, useEffect } from "react";
import { Modal, request, showcase, coverPath, inlineImage } from "./ui";
import {
  scoreKey,
  difficulties,
  grade,
  displayCombo,
  sources,
  type Profile,
  type Score,
} from "../shared/model";
import { stamp } from "../shared/uploads";
import { usePrefs } from "./preferences";
import { suggestions } from "../shared/insights";
import type { Song } from "../shared/model";
export const viewed = new Map<string, Profile>();
function download(c: HTMLCanvasElement, file: string) {
  const a = document.createElement("a");
  a.download = file + ".png";
  a.href = c.toDataURL("image/png");
  a.click();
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
export function ExportBest({ p }: { p: Profile }) {
  const v = usePrefs(),
    [busy, set] = useState(false),
    [night, theme] = useState(false),
    [hide, mask] = useState(false);
  async function render() {
    set(true);
    try {
      const { c, ctx } = canvas(2240, 2370, night),
        text = pen(ctx, night);
      text("maiPulse   /   BEST 50", 56, 93, 51, 850);
      text(hide ? "PLAYER" : v.name || p.name, 980, 93, 49, 670);
      text("DX Rating   " + p.rating, 1690, 93, 50, 480);
      const image = async (s: Score) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.referrerPolicy = "no-referrer";
        img.src = inlineImage(s.id) || coverPath(s.id);
        try {
          await Promise.race([
            img.decode(),
            new Promise((_, reject) => setTimeout(reject, 4500)),
          ]);
          return img;
        } catch {
          return null;
        }
      };
      for (const fresh of [false, true]) {
        const list = fresh ? p.fresh : p.old,
          top = fresh ? 1680 : 190;
        text(
          fresh ? "B15    /    " + p.newTotal : "B35    /    " + p.oldTotal,
          56,
          top,
          40,
          900,
        );
        await Promise.all(
          list.map(async (s, i) => {
            const img = await image(s),
              x = 50 + (i % 5) * 430,
              y = top + 28 + Math.floor(i / 5) * 198;
            ctx.fillStyle = night ? "#192342" : "#ffffffeb";
            ctx.beginPath();
            ctx.roundRect(x, y, 414, 182, 20);
            ctx.fill();
            if (img) ctx.drawImage(img, x + 14, y + 18, 105, 105);
            else text("#" + s.id, x + 18, y + 76, 24, 94);
            text(s.title, x + 132, y + 43, 25, 265);
            text(s.achievement.toFixed(4) + "%", x + 132, y + 88, 37, 265);
            text(
              grade(s.achievement) +
                "   " +
                s.ra +
                " RA   " +
                displayCombo(s.fc) +
                " " +
                displayCombo(s.fs),
              x + 132,
              y + 122,
              23,
              265,
              night ? "#91ccff" : "#3857c5",
            );
            text(
              "#" +
                (i + 1) +
                "    " +
                s.type.toUpperCase() +
                "   " +
                difficulties[s.index] +
                " " +
                s.ds.toFixed(1) +
                "    DX " +
                s.dx,
              x + 16,
              y + 162,
              21,
              380,
            );
          }),
        );
      }
      download(c, "maiPulse-B50");
    } finally {
      set(false);
    }
  }
  return (
    <div className="plus">
      <button aria-pressed={night} onClick={() => theme(!night)}>
        深色底图
      </button>
      <button aria-pressed={hide} onClick={() => mask(!hide)}>
        匿名分享
      </button>
      <button disabled={busy} onClick={render}>
        {busy ? "正在绘制…" : "导出高清 PNG"}
      </button>
      <p>2240 × 2370 · 不含好友码。曲绘不可用时显示 ID。</p>
    </div>
  );
}
type Point = {
  source: keyof typeof sources;
  at: string;
  achievement: number;
  time?: string;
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
  async function get() {
    try {
      set(
        showcase
          ? (await import("./preview"))
              .uploads()
              .flatMap((b) =>
                b.items
                  .filter((s) => scoreKey(s) === key)
                  .map((s) => ({ ...s, at: b.at, source: b.source })),
              )
          : await request<Point[]>("track/" + key),
      );
    } catch (e) {
      fail((e as Error).message);
    }
  }
  const records = (rows || []).filter((r) => !filter || r.source === filter);
  const values = records.map((x) => x.achievement),
    max = Math.max(...values),
    min = Math.min(...values);
  return (
    <div className="plus">
      <details
        onToggle={(e) => {
          if (e.currentTarget.open && !rows) get();
        }}
      >
        <summary>单曲历史与跨服对比</summary>
        <p>本次浏览查询过的各服档案</p>
        {[...viewed.values()].map((p) => {
          const s = p.scores.find((s) => scoreKey(s) === key);
          return s && p.source !== "demo" ? (
            <p key={p.source}>
              {sources[p.source]} · {p.name} · {s.achievement.toFixed(4)}%
            </p>
          ) : null;
        })}
        <select
          value={filter}
          aria-label="历史来源"
          onChange={(e) => pick(e.target.value)}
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
              最近 100 批中的最佳 {max.toFixed(4)}% · 共 {records.length} 次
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
                上传 {stamp(r.at)}
                {r.time && " · 游玩 " + stamp(r.time)}
              </p>
            ))}
          </>
        ) : (
          <p>{error || (rows ? "暂无对应上传记录" : "读取中…")}</p>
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
  const day = (x: Score) => new Date(x.time!).toLocaleDateString();
  const times = new Map<string, Score>();
  for (const s of [...p.recent, ...p.scores])
    if (s.time && Number.isFinite(Date.parse(s.time)))
      times.set(scoreKey(s) + s.time, s);
  const rows = [...times.values()]
    .filter((x) => {
      const t = new Date(x.time!);
      return t >= from && t < to;
    })
    .sort((a, b) => Date.parse(a.time!) - Date.parse(b.time!));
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
  const trend = p.trend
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

  const sessions = new Set(rows.map(day)).size;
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
  function save() {
    const { c, ctx } = canvas(1200, 1400, true),
      text = pen(ctx, true);
    text("maiPulse  /  " + mode, 90, 155, 62, 990);
    text(p.name, 90, 320, 86, 990);
    summary.forEach((x, i) => text(x, 90, 510 + i * 118, 49, 1010));
    text("基于当前档案可见记录", 90, 1320, 34, 960);
    download(c, mode);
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
              ...p.trend
                .map((x) => dateOf(x.date).getFullYear())
                .filter(Number.isFinite),
              ...[...times.values()].map((x) =>
                new Date(x.time!).getFullYear(),
              ),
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
        起算。游玩统计仅使用当前档案带时间的成绩与近期记录，同谱同时间去重。超过
        30 分钟的间隔不计入时长，缺少完整记录时仅供参考。
      </p>
      {waiting && <p role="status">正在汇总本期上传记录…</p>}
      <button disabled={waiting} onClick={save}>
        导出报告 PNG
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
            {stamp(s.time!)} · {s.title} · {s.achievement.toFixed(4)}%
          </p>
        ))}
    </>
  );
}
