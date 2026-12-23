import { useState, useEffect } from "react";
import { History as Clock } from "lucide-react";
import { sources, difficulties, displayCombo, scoreKey } from "../shared/model";
import { stamp, type Summary, type Batch } from "../shared/uploads";
import { Modal, request, showcase } from "./ui";
export function UploadLog() {
  const [open, show] = useState(false);
  return (
    <>
      <button className="textButton" onClick={() => show(true)}>
        <Clock size={16} />
        上传记录
      </button>
      {open && <Log close={() => show(false)} />}
    </>
  );
}
function Log({ close }: { close: () => void }) {
  const [rows, set] = useState<Summary[]>(),
    [error, fail] = useState(""),
    [active, pick] = useState<Summary>(),
    [items, load] = useState<Batch["items"]>(),
    [q, search] = useState(""),
    [limit, more] = useState(40),
    [end, finish] = useState(false);
  async function list(before?: number) {
    try {
      const data = showcase
        ? (await import("./preview")).uploads().map((b, i) => ({ ...b, id: i }))
        : await request<Summary[]>(
            "uploads" + (before ? "?before=" + before : ""),
          );
      finish(showcase || data.length < 25);
      set((old) => (before ? [...(old || []), ...data] : data));
    } catch (e) {
      fail((e as Error).message);
    }
  }
  useEffect(() => {
    list();
  }, []);
  useEffect(() => {
    if (!active) return;
    let live = true;
    async function get(b: Summary) {
      try {
        const result = showcase
          ? (b as Summary & Batch).items
          : await request<Batch["items"]>("uploads/" + b.id);
        if (live) load(result);
      } catch (e) {
        if (live) fail((e as Error).message);
      }
    }
    get(active);
    return () => {
      live = false;
    };
  }, [active]);
  const results = items?.filter(
    (s) =>
      s.title.toLowerCase().includes(q.toLowerCase()) || String(s.id) === q,
  );
  return (
    <Modal title="上传记录" onClose={close}>
      {error && <p role="alert">{error}</p>}
      {!active ? (
        <>
          <p>
            按上传时间倒序显示。每批同谱保留最高成绩，远端仅记录已确认接收的提交。
          </p>
          {rows?.map((b) => (
            <button
              className="batchRow"
              key={b.id}
              onClick={() => {
                pick(b);
                load(undefined);
                search("");
                more(40);
              }}
            >
              <strong>
                {sources[b.source]} · {b.count} 条
              </strong>
              <time>{stamp(b.at)}</time>
              <small>
                {b.added == null
                  ? "已提交"
                  : "新增 " + b.added + " · 达成率提升 " + b.improved}
                　查看明细 ›
              </small>
            </button>
          ))}
          {!rows && !error && "正在读取…"}
          {rows?.length === 0 && "暂无上传记录"}
          {rows?.length && !end ? (
            <button
              className="textButton"
              onClick={() => list(rows.at(-1)?.id)}
            >
              更早记录
            </button>
          ) : null}
        </>
      ) : (
        <>
          <button
            className="textButton"
            onClick={() => {
              pick(undefined);
              fail("");
            }}
          >
            ‹ 返回批次
          </button>
          <p>
            {sources[active.source]} · 上传于 {stamp(active.at)} ·{" "}
            {active.count} 条
          </p>
          <input
            className="batchSearch"
            value={q}
            onChange={(e) => search(e.target.value)}
            placeholder="搜索本批曲名或 ID"
          />
          {results?.slice(0, limit).map((s) => (
            <div className="batchRow" key={scoreKey(s)}>
              <strong>{s.title}</strong>
              <b>{s.achievement.toFixed(4)}%</b>
              <small>
                {s.type === "dx" ? "DX" : "SD"} · {difficulties[s.index]}{" "}
                {s.level} · {s.ra} RA · DX {s.dx} {displayCombo(s.fc)}{" "}
                {displayCombo(s.fs)}
              </small>
              <small>
                {active.added !== null &&
                  (s.previous === undefined
                    ? "新增 · "
                    : "原最佳 " + s.previous.toFixed(4) + "% · ")}
                游玩时间 {s.time ? stamp(s.time) : "未提供"}
              </small>
            </div>
          ))}
          {results?.length === 0 && "无匹配成绩"}
          {results && results.length > limit && (
            <button className="textButton" onClick={() => more(limit + 40)}>
              查看更多
            </button>
          )}
        </>
      )}
    </Modal>
  );
}
