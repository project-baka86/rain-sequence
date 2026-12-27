import { useMemo, useState } from "react";
import { Repeat2 } from "lucide-react";
import type { DensitySource } from "../shared/research";
import "./hand-notes.css";

type Hand = "左" | "右";
type Marks = Record<string, Hand>;
const timeLabel = (t: number) =>
  Math.floor(t / 60) + ":" + (t % 60).toFixed(3).padStart(6, "0");
function noteName(type: string) {
  if (type.includes("hold"))
    return type.startsWith("touch") ? "触摸长押" : "长押";
  if (type.includes("slide")) return "滑条";
  if (type.startsWith("touch")) return "触摸";
  return type.includes("break") ? "绝赞" : "单点";
}
function notesOf(source: DensitySource) {
  const ordinals = new Map<string, number>();
  return source.events
    .flatMap(({ time, type, ...rest }) => {
      if (
        !Number.isFinite(time) ||
        time < 0 ||
        time >= source.duration ||
        type.includes("hold-end")
      )
        return [];
      const { lane } = rest as { lane?: string | number };
      const base = [time.toFixed(3), type, lane].join("/");
      const count = (ordinals.get(base) ?? 0) + 1;
      ordinals.set(base, count);
      return [
        {
          key: base + "/" + count,
          time,
          label:
            noteName(type) +
            (lane != null ? " · " + lane : "") +
            (count > 1 ? " #" + count : ""),
        },
      ];
    })
    .sort((a, b) => a.time - b.time);
}
export function HandNotes({
  chartKey,
  source,
  jump,
}: {
  chartKey: string;
  source: DensitySource;
  jump: (a: number, b: number) => void;
}) {
  const storageKey = "maiPulse.hands.v1:" + chartKey;
  const notes = useMemo(() => notesOf(source), [source]);
  const [saved, save] = useState(() => {
    try {
      const data = JSON.parse(localStorage.getItem(storageKey) || "{}");
      const marks: Marks = {};
      for (const n of notes)
        if (data?.[n.key] === "左" || data?.[n.key] === "右")
          marks[n.key] = data[n.key];
      return { marks, error: false };
    } catch {
      return { marks: {} as Marks, error: true };
    }
  });
  const [only, filter] = useState(false),
    [page, setPage] = useState(0);
  const { marks, error } = saved;
  function assign(key: string, hand: Hand) {
    const next = { ...marks };
    if (next[key] === hand) delete next[key];
    else next[key] = hand;
    try {
      if (Object.keys(next).length)
        localStorage.setItem(storageKey, JSON.stringify(next));
      else localStorage.removeItem(storageKey);
      save({ marks: next, error: false });
    } catch {
      save({ marks: next, error: true });
    }
  }
  const visible = only ? notes.filter((n) => marks[n.key]) : notes;
  const pages = Math.ceil(visible.length / 10);
  const current = Math.max(0, Math.min(page, pages - 1));
  if (!notes.length) return null;
  return (
    <details className="breakdown report handNotes">
      <summary>
        手序标注 · {Object.keys(marks).length} / {notes.length}
      </summary>
      <small>
        按原谱键位标注，重复点选可取消。点时间循环练习前后各 2 秒，再按播放。
      </small>
      <div className="reportTabs">
        <button
          aria-pressed={!only}
          onClick={() => {
            filter(false);
            setPage(0);
          }}
        >
          全部音符
        </button>
        <button
          aria-pressed={only}
          onClick={() => {
            filter(true);
            setPage(0);
          }}
        >
          只看已标
        </button>
      </div>
      {pages > 1 && (
        <div className="handPager">
          <button disabled={!current} onClick={() => setPage(current - 1)}>
            上一页
          </button>
          <select
            value={current}
            aria-label="手序时间段"
            onChange={(e) => setPage(+e.target.value)}
          >
            {Array.from({ length: pages }, (_, i) => (
              <option key={i} value={i}>
                {i + 1} · {timeLabel(visible[i * 10].time)}
              </option>
            ))}
          </select>
          <button
            disabled={current + 1 === pages}
            onClick={() => setPage(current + 1)}
          >
            下一页
          </button>
        </div>
      )}
      {!visible.length && <p>还没有标注，切回全部音符开始记录。</p>}
      {visible
        .slice(current * 10, current * 10 + 10)
        .map(({ key, time, label }, i) => {
          const name =
            "第 " +
            (current * 10 + i + 1) +
            " 项 " +
            timeLabel(time) +
            " " +
            label;
          return (
            <div className="handNote" key={key}>
              <button
                aria-label={"循环练习 " + name}
                onClick={() =>
                  jump(
                    Math.max(0, time - 2),
                    Math.min(source.duration, time + 2),
                  )
                }
              >
                <Repeat2 size={15} />
                <span>
                  {timeLabel(time)}
                  <b>{label}</b>
                </span>
              </button>
              {(["左", "右"] as const).map((h) => (
                <button
                  key={h}
                  aria-label={name + " " + h + "手"}
                  aria-pressed={marks[key] === h}
                  onClick={() => assign(key, h)}
                >
                  {h}
                </button>
              ))}
            </div>
          );
        })}
      <small role="status">
        {error
          ? "无法读取或保存本机标注，当前修改仅在本页有效。"
          : "自动保存至本机浏览器，按曲目、谱面类型与难度区分。"}
      </small>
    </details>
  );
}
