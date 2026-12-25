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
  const [usage, stats] = useState(""),
    [rows, set] = useState<Summary[]>(),
    [error, fail] = useState(""),
    [active, pick] = useState<Summary>(),
    [items, load] = useState<Batch["items"]>(),
    [source, filter] = useState(""),
    [date, day] = useState(""),
    [q, search] = useState(""),
    [limit, more] = useState(40),
    [end, finish] = useState(false);
  async function list(before?: number) {
    try {
      if (!showcase && !before) {
        const { batches, bytes, max } = await request<{
          batches: number;
          bytes: number;
          max: number;
        }>("usage");
        stats(
          batches +
            (max ? "/" + max : "") +
            " 批 · " +
            (bytes / 1048576).toFixed(2) +
            " MB",
        );
      }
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
            {usage}
            　按上传时间倒序显示。每批同谱保留最高成绩，远端仅记录已确认接收的提交。
          </p>
          <div className="plus">
            <select
              aria-label="上传来源"
              value={source}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">全部来源</option>
              {Object.entries(sources)
                .filter(([k]) => k !== "demo")
                .map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
            </select>
            <input
              aria-label="上传日期"
              type="date"
              value={date}
              onChange={(e) => day(e.target.value)}
            />
            <small>筛选已加载批次 · {rows?.length || 0} 批</small>
          </div>
          {rows
            ?.filter(
              (b) =>
                (!source || b.source === source) &&
                (!date || new Date(b.at).toLocaleDateString("sv-SE") === date),
            )
            .map((b) => (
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
                  {b.delta != null && (
                    <b>
                      {" "}
                      · Rating {b.delta >= 0 ? "+" : ""}
                      {b.delta}
                    </b>
                  )}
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
          <div className="plus">
            <button
              disabled={!items}
              onClick={() => {
                const a = document.createElement("a");
                a.href = URL.createObjectURL(
                  new Blob([JSON.stringify({ ...active, items })], {
                    type: "application/json",
                  }),
                );
                a.download = "maiPulse-" + active.id + ".json";
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 1000);
              }}
            >
              导出 JSON
            </button>
            <button
              className="danger"
              onClick={async () => {
                if (!confirm("仅删除这批上传记录，保留档案最佳成绩？")) return;
                try {
                  if (showcase)
                    (await import("./preview")).removeUpload(
                      active.source,
                      active.at,
                    );
                  else
                    await request(
                      "uploads/" + active.id,
                      undefined,
                      undefined,
                      true,
                    );
                  pick(undefined);
                  await list();
                } catch (e) {
                  fail((e as Error).message);
                }
              }}
            >
              删除记录
            </button>
          </div>
          <input
            className="batchSearch"
            value={q}
            onChange={(e) => search(e.target.value)}
            placeholder="搜索本批曲名或 ID"
          />
          {results?.slice(0, limit).map((s) => (
            <div className="batchRow" key={scoreKey(s)}>
              <strong>
                {active.added != null &&
                  s.previous != null &&
                  s.achievement > s.previous && <em>↑ 提升 </em>}
                {s.title}
              </strong>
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
