import { useMemo, useState } from "react";
import { scoreKey } from "../shared/model";
import { sheets } from "../shared/lab";
import { tendency, type AxisData } from "../shared/planner";
import stats from "./axes.json";
import { SongRow, type ToolProps } from "./LabTools";
import { canPlay } from "./ChartPlayer";
export const skills = ["爆发", "键盘", "星星", "节奏", "体力", "读谱"];
const data = stats as unknown as AxisData;
export function LabFocus({ p, catalog, inspect, initial }: ToolProps) {
  const analysis = useMemo(() => tendency(p, data), [p]);
  const weakest =
    analysis.n >= 35
      ? analysis.axes.slice().sort((a, b) => a.score - b.score)[0].label
      : undefined;
  const [axis, pick] = useState(
    () => skills.find((x) => initial === x + "练习") || weakest || skills[0],
  );
  const [mode, filter] = useState("all"),
    [level, limit] = useState(""),
    [size, more] = useState(12);
  const entries = useMemo(() => {
    const owned = new Map(p.scores.map((s) => [scoreKey(s), s.achievement]));
    return sheets(catalog).flatMap((row) => {
      const key = scoreKey(row),
        info = data[key];
      if (!info || !info[1]) return [];
      const [axes, votes, bands] = info;
      const band = bands.find(([a, b]) => p.rating >= a && p.rating < b);
      const score = owned.get(key),
        median = band ? band[2] / 10000 : undefined;
      const gap =
        score !== undefined && median !== undefined
          ? median - score
          : undefined;
      return [{ key, row, axes, votes, score, median, gap }];
    });
  }, [p, catalog]);
  const levels = [...new Set(entries.map((e) => e.row.chart.level))].sort(
    (a, b) => parseInt(b) - parseInt(a) || b.length - a.length,
  );
  const idx = skills.indexOf(axis);
  const results = entries
    .filter(
      (e) =>
        (!level || e.row.chart.level === level) &&
        e.axes[idx] >= 1 &&
        (mode === "all" ||
          (mode === "below" && e.gap !== undefined && e.gap > 0) ||
          (mode === "new" && e.score === undefined) ||
          (mode === "preview" && canPlay(e.row))),
    )
    .sort((a, b) => b.axes[idx] - a.axes[idx] || b.votes - a.votes);
  return (
    <div className="plus focusLab">
      <div role="group" aria-label="专项方向">
        {skills.map((label, i) => (
          <button
            key={label}
            aria-pressed={axis === label}
            onClick={() => {
              pick(label);
              more(12);
            }}
          >
            {label}
            {analysis.n >= 35 ? " · " + analysis.axes[i].score : ""}
          </button>
        ))}
      </div>
      <p>
        {weakest
          ? "根据已匹配的 " +
            analysis.n +
            " 张成绩，建议优先练习" +
            weakest +
            "。"
          : "个人有效样本不足 35 张，可手动选择练习方向。"}
      </p>
      <div className="focusSelect">
        <select
          value={level}
          aria-label="练习等级"
          onChange={(e) => {
            limit(e.target.value);
            more(12);
          }}
        >
          <option value="">全部等级</option>
          {levels.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <select
          value={mode}
          aria-label="练习范围"
          onChange={(e) => {
            filter(e.target.value);
            more(12);
          }}
        >
          <option value="all">全部谱面</option>
          <option value="below">低于同段中位数</option>
          <option value="new">档案无记录</option>
          <option value="preview">仅可预览</option>
        </select>
      </div>
      <p>
        共 {results.length} 张 · 选取 CRITLOG 的{axis}轴数值 ≥ 1
        的谱面，按该轴数值降序。中位数取自同 Rating 区间的公开样本。
      </p>
      {!results.length && (
        <p role="status">无匹配谱面，请调整等级或练习范围。</p>
      )}
      {results
        .slice(0, size)
        .map(({ key, row, axes, votes, score, median, gap }) => (
          <div key={key} className="focusEntry">
            <SongRow
              row={row}
              inspect={inspect}
              note={axis + " " + axes[idx].toFixed(2) + " · " + votes + " 票"}
            />
            <div className="focusStats">
              <span>
                {score == null
                  ? "档案无记录"
                  : "个人 " + score.toFixed(4) + "%"}
              </span>
              <span>
                {median == null
                  ? "暂无同段统计"
                  : "中位 " + median.toFixed(4) + "%"}
              </span>
              {gap != null && (
                <b>
                  {gap > 0 ? "差 " : "高出 "}
                  {Math.abs(gap).toFixed(4)} 个百分点
                </b>
              )}
            </div>
          </div>
        ))}
      {size < results.length && (
        <button onClick={() => more(size + 12)}>查看更多谱面</button>
      )}
    </div>
  );
}
