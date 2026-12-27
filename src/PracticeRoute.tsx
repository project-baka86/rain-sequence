import { useState, useMemo, useEffect } from "react";
import {
  Target,
  PinOff,
  Play,
  Check,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";
import {
  scoreKey,
  difficulties,
  type Profile,
  type Song,
} from "../shared/model";
import { resolveRoute } from "../shared/lab";
import { suggestions } from "../shared/insights";
import type { Plan } from "../shared/planner";
import { Cover, request, showcase, type Inspect } from "./ui";
import { canPlay, chartLink } from "./ChartPlayer";
import "./practice-route.css";

type TargetEntry = { key: string; target: number; fresh: boolean };

export async function storageKey(p: Profile) {
  let id = "preview";
  if (!showcase) {
    const account = await request<{ name: string | null }>("account");
    id = account.name ? (await request<{ id: string }>("me")).id : "guest";
    if (!id) throw Error();
  }
  const sourceId = JSON.stringify([id, p.source, p.code || p.name]);
  const digest = globalThis.crypto?.subtle
    ? Array.from(
        new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(sourceId),
          ),
        ),
        (v) => v.toString(16).padStart(2, "0"),
      ).join("")
    : sourceId;
  return "maiPulse.route." + digest;
}
export async function coachStorageKey(p: Profile) {
  const local = p.source === "local" || p.source === "adx";
  return (await storageKey(local ? { ...p, name: "archive" } : p)) + ".coach";
}
export async function pinRoute(p: Profile, plan: Plan[]) {
  const key = await storageKey(p);
  const items = plan.map(({ s, target, fresh }) => ({
    key: scoreKey(s),
    target,
    fresh,
  }));
  localStorage.setItem(key, JSON.stringify(items));
}
function read(key: string): TargetEntry[] {
  const data: unknown = JSON.parse(localStorage.getItem(key) || "[]");
  return Array.isArray(data)
    ? data.filter(
        (t) =>
          t &&
          typeof t.key === "string" &&
          Number.isFinite(t.target) &&
          typeof t.fresh === "boolean",
      )
    : [];
}
export function PracticeRoute({
  p,
  catalog,
  inspect,
}: {
  p: Profile;
  catalog: Song[];
  inspect: Inspect;
}) {
  const [pin, set] = useState<{
    profile: Profile;
    key: string;
    items: TargetEntry[];
  }>();
  const [error, fail] = useState(false);
  const [page, turn] = useState(0);
  useEffect(() => {
    let live = true;
    fail(false);
    turn(0);
    storageKey(p)
      .then((key) => {
        if (live) set({ profile: p, key, items: read(key) });
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [p]);
  const items = pin?.profile === p ? pin.items : null;
  const pinned = !!items?.length;
  const rows = useMemo(
    () =>
      pinned
        ? resolveRoute(p, items).sort((a, b) => Number(a.done) - Number(b.done))
        : suggestions(p, catalog)
            .slice(0, 3)
            .map((x) => ({ ...x, done: false })),
    [pinned, items, p, catalog],
  );
  const done = rows.filter((x) => x.done).length;
  const pages = Math.ceil(rows.length / 3);
  const current = Math.max(0, Math.min(page, pages - 1));
  function clear() {
    if (!pin) return;
    try {
      localStorage.removeItem(pin.key);
      set({ ...pin, items: [] });
      turn(0);
      fail(false);
    } catch {
      fail(true);
    }
  }
  if (!rows.length && !pinned) return null;
  return (
    <section className="card practiceRoute" aria-label="首页练习目标">
      <div className="routeHead">
        <strong>
          <Target size={18} />
          {pinned ? "练习路线" : "推荐练习"}
        </strong>
        {pinned && (
          <span aria-live="polite">
            {done}/{items.length} 已完成
          </span>
        )}
        <div className="routeActions">
          {pinned && (
            <button onClick={clear} title="解除固定" aria-label="解除固定">
              <PinOff size={16} />
            </button>
          )}
          <a href="#best?show=planner">
            推分模拟
            <ChevronRight size={15} />
          </a>
        </div>
      </div>
      {pinned && (
        <progress aria-label="练习完成进度" value={done} max={items.length} />
      )}
      <div className="routeList" key={current}>
        {rows
          .slice(current * 3, current * 3 + 3)
          .map(({ s, fresh, target, done }) => (
            <div className="routeGoal" key={scoreKey(s)}>
              <button
                className="routeSong"
                onClick={() => inspect({ score: s })}
              >
                <Cover id={s.id} title={s.title} />
                <span>
                  <b>{s.title}</b>
                  <small>
                    {fresh ? "B15" : "B35"} · {s.type === "dx" ? "DX" : "SD"} ·{" "}
                    {difficulties[s.index]} {s.level}
                  </small>
                  <em>
                    {done ? (
                      <>
                        <Check size={13} />
                        已达标 {s.achievement.toFixed(4)}%
                      </>
                    ) : (
                      <>
                        {s.achievement.toFixed(4)}% → {target}%
                      </>
                    )}
                  </em>
                </span>
              </button>
              {canPlay(s) && (
                <a href={chartLink(s)} aria-label={"预览练习谱面 " + s.title}>
                  <Play fill="currentColor" size={14} />
                </a>
              )}
            </div>
          ))}
      </div>
      {pages > 1 && (
        <div className="routePages">
          <button
            aria-label="上一组练习"
            disabled={current === 0}
            onClick={() => turn(current - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          {current + 1} / {pages}
          <button
            aria-label="下一组练习"
            disabled={current + 1 >= pages}
            onClick={() => turn(current + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}
      {pinned && rows.length < items.length && (
        <small>当前档案缺少 {items.length - rows.length} 张谱面的成绩。</small>
      )}
      {error && <small>无法访问本机路线，请检查连接和浏览器存储权限。</small>}
    </section>
  );
}
