import { useState } from "react";
import { difficulties, scoreKey, type Score } from "../shared/model";
import { tint } from "../shared/goal";
import type { Row } from "../shared/lab";
import { Cover, type Inspect } from "./ui";
import "./goal.css";

type Tile = Row & { s?: Score; ok?: boolean };
export function GoalGrid({
  items,
  inspect,
  goal = false,
}: {
  items: Tile[];
  inspect: Inspect;
  goal?: boolean;
}) {
  const [mode, choose] = useState(goal ? "目标" : "评级"),
    [limit, more] = useState(72);
  const bands = new Map<string, Tile[]>();
  const counts = new Map<string, { tone: string; n: number }>();
  items.forEach((x, i) => {
    const ds = x.chart.level_value?.toFixed(1) || "?";
    if (i < limit) {
      if (!bands.has(ds)) bands.set(ds, []);
      bands.get(ds)!.push(x);
    }
    const [badge, tone] = tint(mode, x.s, x.ok);
    counts.set(badge, { tone, n: (counts.get(badge)?.n || 0) + 1 });
  });
  return (
    <div className="goalGrid">
      <div className="goalTabs">
        {[...(goal ? ["目标"] : []), "评级", "连击", "同步"].map((name) => (
          <button
            key={name}
            aria-pressed={mode === name}
            onClick={() => choose(name)}
          >
            {name}染色
          </button>
        ))}
      </div>
      <div className="goalLegend">
        {[...counts.entries()].map(([badge, { tone, n }]) => (
          <span key={badge} data-ink={tone}>
            {badge} {n}
          </span>
        ))}
      </div>
      {[...bands]
        .sort(([a], [b]) => Number(b) - Number(a))
        .map(([ds, rows]) => (
          <div className="goalBand" key={ds}>
            <b>{ds}</b>
            <div>
              {rows.map((x) => {
                const [badge, tone] = tint(mode, x.s, x.ok);
                const label = [
                  x.song.title,
                  x.type === "dx" ? "DX" : "SD",
                  difficulties[x.index],
                  ds,
                  badge,
                ].join(" · ");
                return (
                  <button
                    type="button"
                    key={scoreKey(x)}
                    data-ink={tone}
                    title={label}
                    aria-label={label}
                    onClick={() => inspect({ song: x.song, chart: x })}
                  >
                    <Cover id={x.id} title={x.song.title} />
                    <em>
                      {"绿黄红紫白"[x.index]} · {badge}
                    </em>
                    <span>{x.song.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      {!items.length && <p>暂无匹配谱面</p>}
      {items.length > limit && (
        <button className="textButton" onClick={() => more(limit + 72)}>
          继续显示 · 还有 {items.length - limit} 张
        </button>
      )}
    </div>
  );
}
