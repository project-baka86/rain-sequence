import { useRef, useState } from "react";
import { Heart, MessagesSquare, Reply, Trash2 } from "lucide-react";
import { scoreKey, type Score } from "../shared/model";
import { stamp } from "../shared/uploads";
import { request, showcase } from "./ui";
import "./impressions.css";

type Post = {
  id: number;
  parent: number | null;
  name: string;
  text: string;
  likes: number;
  liked: boolean;
  canDelete: boolean;
  at: string;
};
type Feed = { logged: boolean; rows: Post[] };
type Action =
  | { action: "write"; text: string; parent?: number }
  | { action: "like" | "delete"; id: number };
export function Impressions({
  chart,
}: {
  chart: Pick<Score, "id" | "type" | "index">;
}) {
  if (showcase) return null;
  const key = scoreKey(chart);
  return <Discussion key={key} path={"impressions/" + key} />;
}
function Discussion({ path }: { path: string }) {
  const [feed, set] = useState<Feed>();
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [draft, edit] = useState(""),
    [reply, target] = useState<Post>();
  const box = useRef<HTMLTextAreaElement>(null);
  const lock = useRef(false);
  async function refresh(action?: Action) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    let saved = false;
    try {
      if (action) {
        await request<{ ok: true }>(path, action);
        saved = true;
        if (action.action === "write") {
          edit("");
          target(undefined);
        }
        if (action.action === "delete" && action.id === reply?.id)
          target(undefined);
      }
      const next = await request<Feed>(path);
      set(next);
      if (!next.logged) target(undefined);
    } catch (e) {
      fail(saved ? "已保存，重新读取失败。请刷新列表。" : (e as Error).message);
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  const roots = feed?.rows.filter((r) => !r.parent) || [];
  const children = new Map<number, Post[]>();
  for (const row of feed?.rows || [])
    if (row.parent) {
      const list = children.get(row.parent) || [];
      list.push(row);
      children.set(row.parent, list);
    }
  function post(r: Post) {
    return (
      <article className={r.parent ? "isReply" : ""} key={r.id}>
        <div className="postMeta">
          <strong>{r.name}</strong>
          <time dateTime={r.at}>{stamp(r.at)}</time>
        </div>
        <p>{r.text}</p>
        <div className="postActions">
          <button
            disabled={busy || !feed?.logged}
            aria-label={"点赞 " + r.name + " 的印象"}
            aria-pressed={r.liked}
            onClick={() => refresh({ action: "like", id: r.id })}
          >
            <Heart size={15} fill={r.liked ? "currentColor" : "none"} />
            {r.likes}
          </button>
          {feed?.logged && !r.parent && (
            <button
              disabled={busy}
              onClick={() => {
                target(r);
                box.current?.focus();
              }}
            >
              <Reply size={15} />
              回复
            </button>
          )}
          {r.canDelete && (
            <button
              className="postDelete"
              disabled={busy}
              onClick={() => {
                if (
                  confirm(
                    children.has(r.id)
                      ? "删除此条印象和全部回复（含未显示的回复）？"
                      : "确定删除此条内容？",
                  )
                )
                  refresh({ action: "delete", id: r.id });
              }}
            >
              <Trash2 size={14} />
              删除
            </button>
          )}
        </div>
        {children.get(r.id)?.map(post)}
      </article>
    );
  }
  return (
    <div className="plus impressions">
      <details
        onToggle={(e) => {
          if (e.currentTarget.open) refresh();
        }}
      >
        <summary>
          <MessagesSquare size={17} />
          谱面印象{feed && " · 已显示 " + feed.rows.length + " 条"}
        </summary>
        <p>
          仅讨论这张谱面。用户名和内容公开可见，请勿填写个人联系方式或查分密钥。
          最近 30 条印象各显示最新 5 条回复。
        </p>
        {feed?.logged ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (draft.trim())
                refresh({
                  action: "write",
                  text: draft.trim(),
                  parent: reply?.id,
                });
            }}
          >
            {reply && (
              <div>
                回复 {reply.name}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => target(undefined)}
                >
                  取消回复
                </button>
              </div>
            )}
            <textarea
              ref={box}
              value={draft}
              onChange={(e) => edit(e.target.value)}
              maxLength={200}
              rows={3}
              disabled={busy}
              aria-label="谱面印象正文"
              placeholder="分享难点、手法或练习心得"
            />
            <div className="postMeta">
              <small>{draft.length} / 200</small>
              <button disabled={busy || !draft.trim()} type="submit">
                {reply ? "发布回复" : "发布印象"}
              </button>
            </div>
          </form>
        ) : (
          feed && <a href="#login">登录后发布、回复或点赞</a>
        )}
        {busy && <p role="status">正在更新…</p>}
        {error && (
          <div role="alert">
            {error}
            <button disabled={busy} onClick={() => refresh()}>
              刷新列表
            </button>
          </div>
        )}
        {feed && !busy && !feed.rows.length && (
          <p>暂无印象，欢迎分享你的练习心得。</p>
        )}
        {roots.map(post)}
      </details>
    </div>
  );
}
