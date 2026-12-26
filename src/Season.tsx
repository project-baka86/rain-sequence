import { useMemo, useState } from "react";
import { editions } from "../shared/editions";
import { season, roundLife } from "../shared/season";
import { scoreKey, type Score } from "../shared/model";
import { sheets, draw, type Row } from "../shared/lab";
import { SongRow, type ToolProps } from "./LabTools";
import "./season.css";
export function Season({ p, catalog, inspect, initial }: ToolProps) {
  const [version, set] = useState(editions.indexOf("PRiSM PLUS")),
    [estimate, allow] = useState(true),
    [tab, choose] = useState(initial === "换代风险" ? 1 : 0);
  const rows = useMemo(() => sheets(catalog), [catalog]);
  const d = useMemo(
    () => season(p.scores, rows, version, estimate),
    [p, rows, version, estimate],
  );
  const charts = useMemo(
    () => new Map(rows.map((r) => [scoreKey(r), r])),
    [rows],
  );
  const entry = (s: Score, label: string) => (
    <SongRow
      key={scoreKey(s)}
      row={charts.get(scoreKey(s))!}
      inspect={inspect}
      note={
        (d.estimated.has(scoreKey(s)) ? "估 " : "") +
        s.ds.toFixed(1) +
        " · " +
        s.achievement.toFixed(4) +
        "% · " +
        label
      }
    />
  );
  return (
    <section className="seasonBox plus">
      <label>
        日版发行批次
        <select value={version} onChange={(e) => set(+e.target.value)}>
          {editions.map(
            (v, i) =>
              i >= editions.indexOf("maimaiでらっくす") && (
                <option key={v} value={i}>
                  {v}
                </option>
              ),
          )}
        </select>
      </label>
      <div className="seasonHero">
        <span>
          模拟 Rating<strong>{d.sum}</strong>
        </span>
        {[d.old, d.fresh].map((group, i) => (
          <span key={i}>
            {i ? "新谱" : "旧谱"} {group.length} / {i ? 15 : 35}
            <b>{group.reduce((a, s) => a + s.ra, 0)}</b>
          </span>
        ))}
      </div>
      <label>
        <input
          type="checkbox"
          checked={estimate}
          onChange={(e) => allow(e.target.checked)}
        />
        缺失定数时使用当前成绩定数
      </label>
      <p>
        纳入 {d.count} 张 · 缺定数 {d.missing} 张
        {estimate ? "（估算）" : "（排除）"} · 后续发行 {d.later} 张 · 版本未知{" "}
        {d.unknown} 张
      </p>
      <p>
        所选批次首发谱面计为新曲，使用当前达成率和现行 B50
        算法。未追溯下架和地区差异，仅供模拟。
      </p>
      <div>
        {["推分潜力", "换代风险", "模拟榜单"].map((v, i) => (
          <button key={v} aria-pressed={tab === i} onClick={() => choose(i)}>
            {v}
          </button>
        ))}
      </div>
      {tab === 0 ? (
        <>
          <p>
            按距离下一个能加分的评级所差达成率排序。每张谱面独立试算，最多显示
            12 张。
          </p>
          {d.gains
            .slice(0, 12)
            .map(({ s, next, gain }) =>
              entry(s, next![1] + " → +" + gain + " RA"),
            )}
          {!d.gains.length && <p>当前范围暂无可提升的评级目标。</p>}
        </>
      ) : tab === 1 ? (
        <>
          <h3>新旧合并后保留 {d.sum - d.gap} RA</h3>
          <p>
            假设换代时定数不变，所有已选成绩并入旧曲前 35。新曲需要补 {d.gap}{" "}
            RA，打满 15 张平均每张需约 {(d.gap / 15).toFixed(1)} RA。
          </p>
          <h4>将移出榜单的成绩</h4>
          {[...d.old, ...d.fresh]
            .filter((s) => !d.merged.includes(s))
            .map((s) => entry(s, "−" + s.ra + " RA"))}
          {!d.gap && <p>暂无分数缺口。</p>}
        </>
      ) : (
        <>
          {[d.fresh, d.old].map((list, i) => (
            <div key={i}>
              <h3>
                {i ? "旧曲 B35" : "新曲 B15"} · {list.length}
              </h3>
              {list.map((s) => entry(s, s.ra + " RA"))}
            </div>
          ))}
        </>
      )}
    </section>
  );
}
const judges = ["GREAT", "GOOD", "MISS"];
export function Numbers({
  labels,
  values,
  set,
}: {
  labels: string[];
  values: number[];
  set: (v: number[]) => void;
}) {
  return (
    <div className="courseFields">
      {labels.map((label, i) => (
        <label key={label}>
          {label}
          <input
            type="number"
            min={0}
            max={9999}
            value={values[i] || ""}
            placeholder="0"
            onChange={(e) =>
              set(
                values.map((v, j) =>
                  i === j
                    ? Math.max(0, Math.min(9999, Math.floor(+e.target.value)))
                    : v,
                ),
              )
            }
          />
        </label>
      ))}
    </div>
  );
}
type Result = { hits: number[]; remaining: number; next: number; loss: number };
export function Course({ catalog, inspect }: ToolProps) {
  const all = useMemo(() => sheets(catalog), [catalog]);
  const [level, select] = useState("13+"),
    [config, configure] = useState([100, 10, 1, 3, 5]),
    [course, start] = useState<Row[]>([]),
    [log, record] = useState<Result[]>([]),
    [hits, count] = useState([0, 0, 0]);
  const pool = all.filter((r) => r.chart.level === level),
    [max, recovery, ...cost] = config;
  const life = log.at(-1)?.next ?? max,
    done = life === 0 || log.length === 4;
  const result = roundLife(life, hits, cost, recovery, max, log.length === 3);
  function reset(list: Row[]) {
    start(list);
    record([]);
    count([0, 0, 0]);
  }
  return (
    <section className="seasonBox plus courseRun">
      <p>
        自定义四曲生存挑战 ·
        手动录入判定，不写入成绩。生命归零即失败，存活过关才回复。
      </p>
      {!course.length ? (
        <>
          <label>
            抽选等级
            <select value={level} onChange={(e) => select(e.target.value)}>
              {[...new Set(all.map((r) => r.chart.level))]
                .sort(
                  (a, b) => parseInt(a) - parseInt(b) || a.length - b.length,
                )
                .map((l) => (
                  <option key={l}>{l}</option>
                ))}
            </select>
          </label>
          <Numbers
            labels={["生命上限", "过关回复", ...judges.map((j) => j + " 扣血")]}
            values={config}
            set={configure}
          />
          <button
            className="courseStart"
            disabled={!max || new Set(pool.map((r) => r.id)).size < 4}
            onClick={() => reset(draw(pool, 4))}
          >
            从 {pool.length} 张谱面抽取四曲
          </button>
        </>
      ) : (
        <>
          <div className="seasonHero">
            <span>
              {done
                ? life
                  ? "挑战成功"
                  : "挑战失败"
                : "第 " + (log.length + 1) + " / 4 曲"}
              <strong>
                {life} / {max}
              </strong>
            </span>
            <progress value={life} max={max} />
          </div>
          {course.map((r, i) => (
            <div
              className={i === log.length && !done ? "courseActive" : ""}
              key={r.id}
            >
              <SongRow
                row={r}
                inspect={inspect}
                note={
                  log[i]
                    ? "判定 " +
                      log[i].hits.join(" / ") +
                      " · 扣 " +
                      log[i].loss +
                      " · 剩 " +
                      log[i].remaining
                    : "TRACK 0" + (i + 1)
                }
              />
              {i === log.length && !done && (
                <>
                  <Numbers labels={judges} values={hits} set={count} />
                  <p>
                    扣除 {result.loss} · 结算后生命 {result.next}
                  </p>
                  <button
                    className="courseStart"
                    onClick={() => {
                      record([...log, { ...result, hits }]);
                      count([0, 0, 0]);
                    }}
                  >
                    确认本曲判定
                  </button>
                </>
              )}
            </div>
          ))}
          <div>
            {!!log.length && (
              <button
                onClick={() => {
                  count(log.at(-1)!.hits);
                  record(log.slice(0, -1));
                }}
              >
                撤销上一曲
              </button>
            )}
            {done && <button onClick={() => reset(course)}>再来一次</button>}
            <button onClick={() => reset([])}>返回设置</button>
          </div>
        </>
      )}
    </section>
  );
}
