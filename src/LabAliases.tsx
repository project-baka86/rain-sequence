import { useEffect, useMemo, useState } from "react";
import {
  ChevronRight,
  Check,
  ThumbsUp,
  Trash2,
  ArrowLeft,
  Plus,
} from "lucide-react";
import { normalize, type Song } from "../shared/model";
import { Cover, request, showcase } from "./ui";
import { SearchInput, searchSongs } from "./discovery";
import type { ToolProps } from "./LabTools";
import "./lab-aliases.css";

type Proposal = {
  id: number;
  songId: number;
  alias: string;
  votes: number;
  voted: boolean;
  accepted: boolean;
  canDelete: boolean;
};
type Board = { logged: boolean; rows: Proposal[] };
type Change =
  | { action: "propose"; songId: number; alias: string }
  | { action: "vote" | "delete"; id: number };

function parse(initial: string) {
  return initial
    .trim()
    .replace(
      /^(?:查别名|曲目别名|别名提案|别名投票|别名库|别名|添加别名|申请别名)[:：\s]*/,
      "",
    )
    .replace(/(?:有(?:什么|哪些)?别名|的别名)[?？]?$/, "")
    .trim();
}
export function LabAliases({ p, catalog, inspect, initial }: ToolProps) {
  const [query, search] = useState(() => parse(initial)),
    [selected, pick] = useState<number | null>(null);
  const [board, show] = useState<Board>(),
    [draft, write] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [message, say] = useState(""),
    [attempt, retry] = useState(0);
  const [limit, more] = useState(6),
    [cap, expand] = useState(10),
    [deleting, remove] = useState<number | null>(null);
  const byId = useMemo(() => new Map(catalog.map((s) => [s.id, s])), [catalog]);
  const song = selected === null ? undefined : byId.get(selected);
  const ready = catalog.length > 0;
  useEffect(() => {
    const value = parse(initial);
    search(value);
    const exact =
      value && ready
        ? searchSongs(catalog, value).filter(
            (s) =>
              String(s.id) === value ||
              [s.title, ...(s.aliases || [])].some(
                (a) => normalize(a) === normalize(value),
              ),
          )
        : [];
    choose(exact.length === 1 ? exact[0] : undefined);
  }, [initial, ready]);
  const results = useMemo(() => {
    if (query.trim()) return searchSongs(catalog, query);
    const recent = [...new Set([...p.recent, ...p.scores].map((s) => s.id))]
      .slice(0, 4)
      .flatMap((id) => byId.get(id) || []);
    return recent.length ? recent : catalog.slice(0, 4);
  }, [catalog, query, p, byId]);
  useEffect(() => {
    if (showcase) return;
    let live = true;
    fail("");
    request<Board>("aliases")
      .then((data) => {
        if (live) show(data);
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [attempt]);
  function choose(s?: Song) {
    pick(s?.id ?? null);
    write("");
    say("");
    remove(null);
    expand(10);
  }
  async function change(body: Change) {
    if (busy || showcase || !board?.logged) return;
    wait(true);
    say("");
    fail("");
    try {
      await request("aliases", body);
      window.dispatchEvent(new Event("aliases-changed"));
      if (body.action === "propose") write("");
      say(
        body.action === "propose"
          ? "提案已提交。"
          : body.action === "delete"
            ? "提案已删除。"
            : "投票已更新。",
      );
      remove(null);
      try {
        show(await request<Board>("aliases"));
      } catch {
        show(undefined);
        fail("更改已提交，暂时无法刷新列表。");
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const rows = (board?.rows || []).filter((x) => !song || x.songId === song.id);
  const aliases = [
    ...new Set([
      ...(song?.aliases || []),
      ...rows.filter((r) => r.accepted).map((r) => r.alias),
    ]),
  ];
  const invalid =
    Array.from(draft.trim()).length > 32 ||
    /[\p{Cc}\p{Cf}]/u.test(draft.trim());
  const known =
    !!song &&
    [song.title, ...aliases, ...rows.map((r) => r.alias)].some(
      (a) => normalize(a) === normalize(draft),
    );
  return (
    <div className="aliasPanel">
      {song ? (
        <>
          <div className="aliasHead">
            <button
              className="aliasPill"
              disabled={busy}
              onClick={() => choose()}
            >
              <ArrowLeft size={15} />
              重新选歌
            </button>
            <button className="aliasPill" onClick={() => inspect({ song })}>
              查看曲目
              <ChevronRight size={15} />
            </button>
          </div>
          <div className="aliasIdentity">
            <Cover id={song.id} title={song.title} />
            <span>
              <strong>{song.title}</strong>
              <small>
                #{song.id} · {song.artist}
              </small>
            </span>
          </div>
          <h3>现有别名 · {aliases.length}</h3>
          <div className="aliasTags">
            {aliases.length
              ? aliases.map((a) => <span key={a}>{a}</span>)
              : "尚未收录别名"}
          </div>
          {board?.logged && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (draft.trim() && !known && !invalid)
                  void change({
                    action: "propose",
                    songId: song.id,
                    alias: draft.trim(),
                  });
              }}
            >
              <input
                aria-label="新别名"
                placeholder="输入易记的曲目别名"
                value={draft}
                disabled={busy}
                onChange={(e) => write(e.target.value)}
              />
              <button
                className="aliasPill"
                disabled={busy || known || invalid || !draft.trim()}
              >
                <Plus size={15} />
                提案
              </button>
            </form>
          )}
          {invalid && <p>别名不能超过 32 个字符或包含控制字符。</p>}
          {known && draft.trim() && <p>该名称已收录或已有人提议。</p>}
        </>
      ) : (
        <>
          <SearchInput
            label="查找别名对应的曲目"
            placeholder="曲名、别名、曲师或 ID"
            value={query}
            change={(q) => {
              search(q);
              more(6);
            }}
          />
          <h3>
            {query.trim()
              ? "匹配曲目 · " + results.length
              : "选一首歌，查看别名"}
          </h3>
          {results.slice(0, limit).map((s) => (
            <button
              key={s.id}
              className="aliasPick"
              disabled={busy}
              onClick={() => choose(s)}
            >
              <Cover id={s.id} title={s.title} />
              <span>
                <b>{s.title}</b>
                <small>
                  #{s.id} · {s.artist}
                </small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
          {!results.length && <p>没有匹配曲目，试试曲目 ID。</p>}
          {results.length > limit && (
            <button className="aliasPill" onClick={() => more(limit + 12)}>
              更多曲目
            </button>
          )}
        </>
      )}
      {showcase ? (
        <p>静态预览只提供别名查询。</p>
      ) : (
        <>
          <h3>
            {song ? "本曲提案" : "全站提案"} · {rows.length}
          </h3>
          <p>
            提交提案会自动投一票，满 3
            票后别名可用于站内搜索。再次点击已投票可撤票。
          </p>
          {board && !board.logged && (
            <a className="aliasPill" href="#login">
              登录后提案和投票
              <ChevronRight size={15} />
            </a>
          )}
          {message && <p role="status">{message}</p>}
          {error && (
            <p role="alert">
              {error}{" "}
              <button className="aliasPill" onClick={() => retry(attempt + 1)}>
                刷新
              </button>
            </p>
          )}
          {!board && !error && <p>读取提案中…</p>}
          {board && !rows.length && <p>暂无提案。</p>}
          {rows.slice(0, cap).map((r) => {
            const target = byId.get(r.songId);
            return (
              <div className="aliasBallot" key={r.id}>
                <div>
                  {!song && target && (
                    <button
                      className="aliasRef"
                      onClick={() => choose(target)}
                      disabled={busy}
                    >
                      {target.title} ›
                    </button>
                  )}
                  <strong>{r.alias}</strong>
                  <small>
                    {r.accepted
                      ? "已生效"
                      : "还差 " + Math.max(0, 3 - r.votes) + " 票"}{" "}
                    · {r.votes} 票
                  </small>
                </div>
                <div className="aliasButtons">
                  {board?.logged && (
                    <button
                      className="aliasPill"
                      disabled={busy}
                      aria-pressed={r.voted}
                      aria-label={(r.voted ? "取消投票 " : "投票 ") + r.alias}
                      onClick={() => change({ action: "vote", id: r.id })}
                    >
                      {r.voted ? <Check size={15} /> : <ThumbsUp size={15} />}
                      {r.voted ? "已投票" : "投票"}
                    </button>
                  )}
                  {r.canDelete && (
                    <button
                      className="aliasPill"
                      disabled={busy}
                      aria-label={"删除提案 " + r.alias}
                      onClick={() => remove(r.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
                {deleting === r.id && (
                  <div className="aliasConfirm">
                    删除这条提案？
                    <button
                      className="aliasPill"
                      disabled={busy}
                      onClick={() => remove(null)}
                    >
                      取消
                    </button>
                    <button
                      className="aliasPill"
                      disabled={busy}
                      onClick={() => change({ action: "delete", id: r.id })}
                    >
                      确认删除
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          {rows.length > cap && (
            <button className="aliasPill" onClick={() => expand(cap + 10)}>
              更多提案
            </button>
          )}
        </>
      )}
    </div>
  );
}
