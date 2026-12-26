import { pinRoute } from "./PracticeRoute";
import { useState, useMemo } from "react";
import { scoreKey, grade, type Profile, type Song } from "../shared/model";
import { suggestions } from "../shared/insights";
import {
  tendency,
  axisEvidence,
  simulate,
  type AxisData,
  type Plan,
} from "../shared/planner";
import { Radar } from "./Analysis";
import stats from "./axes.json";
import fit from "./fit.json";
import { type Inspect } from "./ui";
const data = stats as unknown as AxisData;
export function Strength({ p }: { p: Profile }) {
  const { axes, n, rows } = useMemo(() => tendency(p, data), [p]);
  const [selection, select] = useState<number>();
  const weakest = axes.reduce(
    (k, a, i) => (a.score < axes[k].score ? i : k),
    0,
  );
  const index = selection ?? weakest;
  const selected = axes[index];
  const evidence = axisEvidence(rows, index);
  const sorted = [...axes].sort((a, b) => b.score - a.score);
  return (
    <section className="plus">
      <h3>六维倾向 · {n} 张匹配</h3>
      {n >= 35 ? (
        <>
          <Radar axes={axes} />
          <div className="diagnosis">
            <h3>偏科诊断</h3>
            <p>
              {sorted[0].score - axes[weakest].score < 5
                ? "六维分差小于 5，暂未发现明显偏科。"
                : "相对优势 · " +
                  sorted[0].label +
                  "　优先练习 · " +
                  axes[weakest].label}
            </p>
            <div role="group" aria-label="选择分析方向">
              {axes.map(({ label }, i) => (
                <button
                  key={label}
                  aria-pressed={index === i}
                  onClick={() => select(i)}
                >
                  {label}
                </button>
              ))}
            </div>
            <p>
              在 {evidence.n} 张{selected.label}轴 ≥ 1 的谱面中，
              {evidence.below.length} 张低于同 Rating 段中位数。
            </p>
            {evidence.median !== null && evidence.n >= 5 ? (
              <p>
                个人与同段的达成率差值中位数为{" "}
                <b>{(-evidence.median).toFixed(4)} 个百分点</b>。
              </p>
            ) : (
              <p>该方向不足 5 张，仅列出 单张样本。</p>
            )}
            {!!evidence.targets.length && (
              <>
                <h4>最接近同段中位数的练习目标</h4>
                {evidence.targets.map(({ s, median, gap }) => (
                  <div className="axisTarget" key={scoreKey(s)}>
                    <span>
                      <b>{s.title}</b>
                      <small>
                        {s.type === "dx" ? "DX" : "SD"} ·{" "}
                        {s.index === 4 ? "Re:Master" : "Master"} {s.level} ·{" "}
                        {s.achievement.toFixed(4)}% → {median.toFixed(4)}%
                      </small>
                    </span>
                    <strong>+{gap.toFixed(4)}</strong>
                  </div>
                ))}
              </>
            )}
            <a
              href={"#lab?show=" + encodeURIComponent(selected.label + "练习")}
            >
              打开{selected.label}专项练习 →
            </a>
          </div>
        </>
      ) : (
        <p>
          至少需要 35 张带有效投票、同 Rating
          分段统计的高难谱面。请尽量导入完整成绩。
        </p>
      )}
      <p>
        基于 CRITLOG 公开统计的本站估算。50
        为自身中性基线，数值表示达成率相对同段中位数的偏差与谱面配置的关联，不是全服百分位。
      </p>
    </section>
  );
}
export function Planner({
  startLevel = "",
  gain,
  p,
  catalog,
  inspect,
}: {
  startLevel?: string;
  gain?: number;
  p: Profile;
  catalog: Song[];
  inspect: Inspect;
}) {
  const base = simulate(p, []);
  const [level, pickLevel] = useState(startLevel);
  const [target, goal] = useState(
      gain ? base + gain : Math.ceil((base + 1) / 100) * 100,
    ),
    [plan, edit] = useState<Plan[]>([]),
    [q, search] = useState("");
  const choices = useMemo(() => {
    const { n, axes } = tendency(p, data);
    const values = fit.values as Record<string, (number | null)[]>;
    return suggestions(p, catalog)
      .filter((x) => !level || x.s.level === level)
      .map((x) => {
        const d =
          values[x.s.id + (x.s.type === "dx" ? 10000 : 0)]?.[x.s.index] ||
          x.s.ds;
        const traits = data[scoreKey(x.s)]?.[0];
        const challenge =
          n >= 35 && traits
            ? traits.reduce(
                (sum, v, i) => sum + ((v - 1) * (50 - axes[i].score)) / 100,
                0,
              )
            : 0;
        return {
          ...x,
          cost:
            ((x.gap + 0.08) * Math.max(0.5, 1 + d - x.s.ds + challenge)) /
            Math.sqrt(x.gain),
        };
      })
      .sort((a, b) => a.cost - b.cost);
  }, [p, catalog, level]);
  const total = simulate(p, plan);
  const [pinning, busy] = useState(false),
    [pinned, set] = useState<Plan[]>(),
    [error, fail] = useState(false);
  async function pin() {
    busy(true);
    fail(false);
    try {
      await pinRoute(p, plan);
      set(plan);
    } catch {
      fail(true);
    } finally {
      busy(false);
    }
  }
  function auto() {
    const picked: Plan[] = [];
    let score = base;
    for (const c of choices) {
      if (score >= target) break;
      const next = simulate(p, [...picked, c]);
      if (next > score) {
        picked.push(c);
        score = next;
      }
    }
    edit(picked);
  }
  return (
    <div className="plus">
      <h3>
        模拟 B50　{base} → {total}　+{total - base}
      </h3>
      <label>
        目标 Rating
        <input
          aria-label="目标 Rating"
          type="number"
          min={base}
          value={target}
          onChange={(e) => goal(+e.target.value)}
        />
      </label>
      <label>
        候选等级
        <select
          value={level}
          onChange={(e) => {
            pickLevel(e.target.value);
            edit([]);
          }}
        >
          <option value="">全部等级</option>
          {[
            ...new Set(
              [...p.scores.map((s) => s.level), startLevel].filter(Boolean),
            ),
          ]
            .sort((a, b) => parseInt(b) - parseInt(a) || b.length - a.length)
            .map((v) => (
              <option key={v}>{v}</option>
            ))}
        </select>
      </label>
      {!choices.length && <p>此等级暂无可推分成绩，请选择其他等级。</p>}
      <button onClick={auto}>规划路线</button>
      <button onClick={() => edit([])}>清空模拟</button>
      <button
        disabled={pinning || !plan.length || pinned === plan}
        onClick={pin}
      >
        {pinning
          ? "正在固定…"
          : pinned === plan
            ? "已固定到首页"
            : "固定路线到首页"}
      </button>
      {pinned === plan && <a href="#overview">查看首页路线</a>}
      {error && <p role="alert">未能保存路线，请检查网络和本机存储权限。</p>}
      <p>
        {plan.length} 张 ·{" "}
        {total >= target
          ? "已达到模拟目标"
          : "还差 " + (target - total) + " RA"}
        。根据达成率差、拟合难度和可用的六轴倾向排序，逐次重算两组榜单。候选不足时可能达不到目标。
      </p>
      {plan.map((x, i) => (
        <section key={scoreKey(x.s)}>
          <button onClick={() => inspect({ score: x.s })}>
            {x.s.title} · {x.fresh ? "B15" : "B35"}
          </button>
          <button onClick={() => edit(plan.filter((y) => x !== y))}>
            移除
          </button>
          <p>
            {x.s.achievement.toFixed(4)}% → {x.target.toFixed(4)}% ·{" "}
            {grade(x.target)}
          </p>
          <input
            type="range"
            aria-label={x.s.title + " 模拟达成率"}
            min={x.s.achievement}
            max={100.5}
            step="0.0001"
            value={x.target}
            onChange={(e) =>
              edit(
                plan.map((y, j) =>
                  i === j ? { ...x, target: +e.target.value } : y,
                ),
              )
            }
          />
        </section>
      ))}
      <input
        placeholder="搜索推分候选"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      {choices
        .filter(
          (x) =>
            x.s.title.toLowerCase().includes(q.toLowerCase()) &&
            !plan.some((y) => scoreKey(x.s) === scoreKey(y.s)),
        )
        .slice(0, 12)
        .map((x) => (
          <button key={scoreKey(x.s)} onClick={() => edit([...plan, x])}>
            {x.s.title} · {x.s.ds} → {grade(x.target)}　+
            {simulate(p, [...plan, x]) - total}
          </button>
        ))}
    </div>
  );
}
