import { useState } from "react";
import type { Recap } from "../shared/recap";
function summary({ rows }: Recap) {
  return (
    "已练 " +
    rows.filter((r) => r.practiced).length +
    "/" +
    rows.length +
    " · 提升 " +
    rows.filter((r) => (r.delta ?? 0) > 0).length +
    " · 达标 " +
    rows.filter((r) => r.reached).length
  );
}
function Breakdown({ entry }: { entry: Recap }) {
  return (
    <div className="reviewRows">
      <p>
        档案 Rating 变化 {entry.change > 0 ? "+" : ""}
        {entry.change}，含曲单外的成绩变化。
      </p>
      {entry.rows.map((r) => (
        <div key={r.key}>
          <b>{r.title}</b>
          <span>
            {r.delta === null
              ? "无记录"
              : r.delta === 0
                ? "最佳未变"
                : (r.delta > 0 ? "+" : "") + r.delta.toFixed(4) + "%"}
          </span>
          <strong>
            {r.reached
              ? "达标"
              : r.remaining === null
                ? "—"
                : "差 " + r.remaining.toFixed(4) + "%"}
          </strong>
        </div>
      ))}
    </div>
  );
}
export function Review({
  id,
  entry,
  finish,
  upload,
}: {
  id: string;
  entry?: Recap;
  finish: () => void;
  upload: () => void;
}) {
  const key = id + ".recaps";
  const [history, set] = useState<Recap[]>(() => {
    try {
      if (id !== "memory") {
        const data = JSON.parse(localStorage.getItem(key) || "[]");
        return data
          .filter(
            (d: Recap) => typeof d?.at === "string" && Array.isArray(d.rows),
          )
          .slice(0, 7);
      }
    } catch {}
    return [];
  });
  const [error, fail] = useState("");
  function store(next: Recap[]) {
    try {
      if (id === "memory") throw Error();
      if (next.length) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
      set(next);
      fail("");
      return true;
    } catch {
      fail("本机存储不可用，未结束训练。");
      return false;
    }
  }
  return (
    <>
      {entry && (
        <section className="coachReview">
          <div
            className="coachSummary"
            tabIndex={-1}
            role="group"
            aria-label="训练复盘"
          >
            <b>{entry.startedOn ? "跨日复盘" : "今日复盘"}</b>
            <span role="status">{summary(entry)}</span>
          </div>
          <Breakdown entry={entry} />
          <div className="reviewButtons">
            <button onClick={upload}>更新成绩</button>
            <button
              onClick={() => {
                if (
                  confirm(
                    "保存本次复盘并结束训练？本机最多保留最近七次复盘。",
                  ) &&
                  store(
                    [
                      { ...entry, at: new Date().toLocaleString() },
                      ...history,
                    ].slice(0, 7),
                  )
                )
                  finish();
              }}
            >
              保存复盘并结束
            </button>
          </div>
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      {history.length > 0 && (
        <details className="reviewArchive">
          <summary>训练记录 · 最近 {history.length} 次</summary>
          {history.map((d, i) => (
            <details key={d.at + i}>
              <summary>
                {d.at} · {d.tag}　{summary(d)}
              </summary>
              {d.startedOn && <p>开始训练于 {d.startedOn}</p>}
              <Breakdown entry={d} />
            </details>
          ))}
          <button
            onClick={() => {
              if (confirm("清空该档案在此浏览器中的全部训练复盘？")) store([]);
            }}
          >
            清空复盘记录
          </button>
        </details>
      )}
    </>
  );
}
