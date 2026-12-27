import { useState, useRef, useEffect, useMemo } from "react";
import { ScanSearch, ChevronDown } from "lucide-react";
import {
  bottlenecks,
  closeCalls,
  type Observation,
} from "../shared/bottlenecks";
import {
  scoreKey,
  difficulties,
  type Score,
  type Profile,
} from "../shared/model";
import type { Summary } from "../shared/uploads";
import { Cover, request, showcase, type Inspect } from "./ui";
import { canPlay, chartLink } from "./ChartPlayer";
import "./bottlenecks.css";

export function Bottlenecks({ p, inspect }: { p: Profile; inspect: Inspect }) {
  return (
    <Panel
      key={JSON.stringify([p.name, p.source, p.code, p.updated])}
      p={p}
      inspect={inspect}
    />
  );
}

function Panel({ p, inspect }: { p: Profile; inspect: Inspect }) {
  const eligible = p.source === "local" || p.source === "adx";
  const [result, set] = useState<
    ReturnType<typeof bottlenecks> & { batches: number }
  >();
  const [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const near = useMemo(() => closeCalls(p.scores), [p]);
  async function load() {
    if (!eligible || busy) return;
    wait(true);
    fail("");
    set(undefined);
    try {
      const list = showcase
        ? (await import("./preview"))
            .uploads()
            .filter((b) => b.source === p.source)
        : await request<Summary[]>("uploads?source=" + p.source);
      if (list.length && list[0].at > p.updated)
        throw Error("档案已更新，请先刷新成绩。");
      let count = 0;
      const batches: Observation[] = [];
      for (const b of list.slice(0, 6)) {
        if (!active.current) return;
        if (count + b.count > 30000) break;
        const items =
          "items" in b ? b.items : await request<Score[]>("uploads/" + b.id);
        batches.push({ at: b.at, items });
        count += items.length;
      }
      if (active.current)
        set({ ...bottlenecks(p.scores, batches), batches: batches.length });
    } catch (e) {
      if (active.current) fail((e as Error).message);
    } finally {
      if (active.current) wait(false);
    }
  }
  const line = (s: Score, why: string) => (
    <div className="stallLine" key={scoreKey(s)}>
      <button onClick={() => inspect({ score: s })}>
        <Cover id={s.id} title={s.title} />
        <span>
          <b>{s.title}</b>
          <small>
            {s.type === "dx" ? "DX" : "SD"} · {difficulties[s.index]} {s.level}{" "}
            · {s.achievement.toFixed(4)}%
          </small>
          <strong>{why}</strong>
        </span>
      </button>
      {canPlay(s) && (
        <a href={chartLink(s)} aria-label={"看谱 " + s.title}>
          看谱
        </a>
      )}
    </div>
  );
  return (
    <details className="stallPanel">
      <summary>
        <ScanSearch size={19} />
        瓶颈分析
        <ChevronDown size={17} />
      </summary>
      {eligible ? (
        <>
          <p>
            读取当前档案最近 6 批上传（最多 3
            万条）。从首次观察到当前最佳起，游玩时间跨度至少 7
            天，且至少两次观察到游玩时间或累计次数增加，才列为疑似瓶颈。
          </p>
          <button className="stallLoad" disabled={busy} onClick={load}>
            {busy ? "分析中…" : result ? "重新分析" : "分析上传记录"}
          </button>
        </>
      ) : (
        <p>
          此档案没有可核对的上传历史。可在本地或 AstroDX
          档案中分析多次上传的成绩。
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {result && (
        <>
          <p role="status">
            已检查 {result.batches} 批 · {result.stalls.length} 张疑似瓶颈 ·{" "}
            {result.repeated} 条同分记录缺乏新增游玩证据，已排除。
          </p>
          {!result.stalls.length && (
            <p>暂无足够证据判断长期停滞。上传时间不计作游玩时间。</p>
          )}
          {result.stalls
            .slice(0, 6)
            .map(({ s, days, changes }) =>
              line(
                s,
                days + " 天未观察到突破 · " + changes + " 批有新增游玩证据",
              ),
            )}
        </>
      )}
      <h4>接近下一评级</h4>
      <p>
        以下仅按当前最佳筛选，距下一评级不超过 0.2
        个百分点，不能据此判断长期停滞。
      </p>
      {near
        .slice(0, 4)
        .map(({ s, grade, gap }) =>
          line(s, "距 " + grade + " 还差 " + gap.toFixed(4) + " 个百分点"),
        )}
      {!near.length && <p>当前档案暂无临界成绩。</p>}
    </details>
  );
}
