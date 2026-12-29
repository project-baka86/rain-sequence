import "./history.css";
import { useState, useEffect, useRef } from "react";
import { History as Clock } from "lucide-react";
import { sources, difficulties, displayCombo, scoreKey } from "../shared/model";
import {
  scoreTimestamp,
  stamp,
  type Summary,
  type Batch,
} from "../shared/uploads";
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
    [attempt, retry] = useState(0),
    [revision, refresh] = useState(0),
    [deleting, remove] = useState(false),
    [error, fail] = useState(""),
    [active, pick] = useState<Summary>(),
    [items, load] = useState<Batch["items"]>(),
    [source, filter] = useState(""),
    [date, day] = useState(""),
    [order, sortBy] = useState("original"),
    [change, setChange] = useState(""),
    [q, search] = useState(""),
    [limit, more] = useState(40);
  useEffect(() => {
    if (showcase) return;
    let live = true;
    request<{ batches: number; bytes: number; max: number }>("usage")
      .then(({ batches, bytes, max }) => {
        if (live)
          stats(
            batches +
              (max ? "/" + max : "") +
              " 批 · " +
              (bytes / 1048576).toFixed(2) +
              " MB",
          );
      })
      .catch(() => {
        if (live) stats("");
      });
    return () => {
      live = false;
    };
  }, [revision]);
  useEffect(() => {
    if (!active) return;
    let live = true;
    async function get(b: Summary) {
      try {
        const result = showcase
          ? (b as Summary & Batch).items
          : await request<Batch["items"]>("uploads/" + b.id);
        if (!live) return;
        if (
          !Array.isArray(result) ||
          result.length !== b.count ||
          result.some(
            (row) =>
              typeof row?.title !== "string" ||
              !Number.isFinite(row.achievement) ||
              (row.previous != null && !Number.isFinite(row.previous)),
          )
        )
          throw Error("批次明细不完整，请重新读取。");
        load(result);
      } catch (e) {
        if (live) fail((e as Error).message);
      }
    }
    get(active);
    return () => {
      live = false;
    };
  }, [active, attempt]);
  const term = q.trim().toLowerCase();
  const results = items?.filter((s) => {
    const category =
      s.previous == null
        ? "new"
        : s.achievement > s.previous
          ? "improved"
          : "other";
    return (
      (!change || category === change) &&
      (s.title.toLowerCase().includes(term) || String(s.id) === term)
    );
  });
  // filter() created a copy. Preserve the full original batch for JSON exports.
  if (order === "gain") {
    const gain = (s: Batch["items"][number]) =>
      s.previous == null
        ? -Infinity
        : Math.round((s.achievement - s.previous) * 10000);
    results?.sort((a, b) => gain(b) - gain(a));
  } else if (order === "ra") results?.sort((a, b) => b.ra - a.ra);
  else if (order === "achievement")
    results?.sort((a, b) => b.achievement - a.achievement);
  return (
    <Modal title="上传记录" onClose={close}>
      {error && <p role="alert">{error}</p>}
      <div hidden={!!active}>
        <p>
          {usage}
          　按上传时间倒序显示。每批同谱保留最高成绩，远端仅记录已确认接收的提交。
        </p>
        <div className="plus historyFilters">
          <select
            aria-label="上传来源"
            value={source}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">全部来源</option>
            {Object.entries(sources)
              .filter(([k]) => k !== "empty")
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
          </select>
          <input
            aria-label="上传日期"
            type="date"
            min="0001-01-01"
            max="9999-12-31"
            value={date}
            onChange={(e) => day(e.target.value)}
          />
          {(source || date) && (
            <button
              onClick={() => {
                filter("");
                day("");
              }}
            >
              清空筛选
            </button>
          )}
        </div>
        <HistoryList
          hidden={!!active}
          key={source + ":" + date + ":" + revision}
          date={date}
          source={source}
          select={(b) => {
            pick(b);
            load(undefined);
            setChange("");
            sortBy("original");
            search("");
            more(40);
            fail("");
          }}
        />
      </div>
      {active && (
        <>
          <button
            className="textButton"
            disabled={deleting}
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
                a.download = "Quartz-upload-" + active.id + ".json";
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 1000);
              }}
            >
              导出 JSON
            </button>
            <button
              className="danger"
              disabled={!items || deleting}
              onClick={async () => {
                if (!confirm("仅删除这批上传记录，保留档案最佳成绩？")) return;
                remove(true);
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
                  fail("");
                  refresh((n) => n + 1);
                } catch (e) {
                  fail((e as Error).message);
                } finally {
                  remove(false);
                }
              }}
            >
              删除记录
            </button>
          </div>
          <input
            className="batchSearch"
            aria-label="搜索本批曲名或 ID"
            value={q}
            onChange={(e) => {
              search(e.target.value);
              more(40);
            }}
            placeholder="搜索本批曲名或 ID"
          />
          {items && (
            <div className="plus historyFilters">
              {active.added != null && (
                <select
                  aria-label="达成率变化"
                  value={change}
                  onChange={(e) => {
                    setChange(e.target.value);
                    more(40);
                  }}
                >
                  <option value="">全部成绩</option>
                  <option value="new">新增谱面</option>
                  <option value="improved">达成率提升</option>
                  <option value="other">达成率未提升</option>
                </select>
              )}
              <select
                aria-label="批次排序"
                value={order}
                onChange={(e) => {
                  sortBy(e.target.value);
                  more(40);
                }}
              >
                <option value="original">原始顺序</option>
                {active.added != null && (
                  <option value="gain">提升幅度优先</option>
                )}
                <option value="achievement">达成率从高到低</option>
                <option value="ra">RA 从高到低</option>
              </select>
              <span className="historyCount" role="status">
                匹配 {results?.length} / {items.length} 条
              </span>
            </div>
          )}
          {!items &&
            (error ? (
              <button
                className="textButton"
                onClick={() => {
                  fail("");
                  retry((n) => n + 1);
                }}
              >
                重新读取明细
              </button>
            ) : (
              <p role="status">正在读取成绩…</p>
            ))}
          {results?.slice(0, limit).map((s) => (
            <div className="batchRow" key={scoreKey(s)}>
              <strong>
                {active.added != null &&
                  s.previous != null &&
                  s.achievement > s.previous && (
                    <em>↑ +{(s.achievement - s.previous).toFixed(4)}% </em>
                  )}
                {s.title}
              </strong>
              <b>{s.achievement.toFixed(4)}%</b>
              <small>
                {s.type === "dx" ? "DX" : "SD"} · {difficulties[s.index]}{" "}
                {s.level} · {s.ra} RA · DX {s.dx} {displayCombo(s.fc)}{" "}
                {displayCombo(s.fs)}
              </small>
              <small>
                {active.added != null &&
                  (s.previous == null
                    ? "新增 · "
                    : "原最佳 " + s.previous.toFixed(4) + "% · ")}
                {scoreTimestamp(s)}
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

type HistoryPage = { rows: Summary[]; more: boolean };
async function historyPage(
  source: string,
  date: string,
  before?: number,
): Promise<HistoryPage> {
  const params = new URLSearchParams({ paged: "1" });
  if (source) params.set("source", source);
  if (before) params.set("before", String(before));
  let from = "",
    to = "";
  if (date) {
    // Local midnight to local midnight, including 23- and 25-hour days.
    const start = new Date(date + "T00:00:00");
    const next = new Date(start);
    next.setDate(start.getDate() + 1);
    if (!Number.isFinite(+start) || !Number.isFinite(+next))
      throw Error("请选择有效的上传日期。");
    from = start.toISOString();
    to = next.toISOString();
    params.set("from", from);
    params.set("to", to);
  }
  if (!showcase) return request<HistoryPage>("uploads?" + params);
  const all = (await import("./preview")).uploads();
  const filtered = all
    .map((b, i) => ({ ...b, id: all.length - i }))
    .filter(
      (b) =>
        (!before || b.id < before) &&
        (!source || b.source === source) &&
        (!date || (b.at >= from && b.at < to)),
    );
  return { rows: filtered.slice(0, 25), more: filtered.length > 25 };
}
function HistoryList({
  hidden,
  source,
  date,
  select,
}: {
  source: string;
  date: string;
  select: (b: Summary) => void;
  hidden: boolean;
}) {
  const [rows, set] = useState<Summary[]>([]),
    [more, showMore] = useState(false),
    [error, fail] = useState(""),
    [busy, wait] = useState(true);
  const pending = useRef(false);
  const seq = useRef(0);
  async function list(before?: number) {
    if (pending.current) return;
    pending.current = true;
    const id = ++seq.current;
    wait(true);
    fail("");
    try {
      const page = await historyPage(source, date, before);
      if (id !== seq.current) return;
      set((prev) => (before ? [...prev, ...page.rows] : page.rows));
      showMore(page.more);
    } catch (e) {
      if (id === seq.current) fail((e as Error).message);
    } finally {
      if (id === seq.current) {
        pending.current = false;
        wait(false);
      }
    }
  }
  useEffect(() => {
    list();
    return () => {
      seq.current++;
      pending.current = false;
    };
  }, [source, date]);
  if (hidden) return null;
  return (
    <>
      <div role="status" className="historyCount">
        {busy
          ? "正在读取…"
          : rows.length
            ? (more ? "已显示 " : "共 ") + rows.length + " 批"
            : error
              ? ""
              : source || date
                ? "没有符合筛选条件的上传记录"
                : "暂无上传记录"}
      </div>
      {rows.map((b) => (
        <button className="batchRow" key={b.id} onClick={() => select(b)}>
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

      {error && <p role="alert">{error}</p>}
      {(more || error) && (
        <button
          className="textButton"
          disabled={busy}
          onClick={() => list(rows.at(-1)?.id)}
        >
          {error ? "重新加载" : "更早记录"}
        </button>
      )}
    </>
  );
}
