import { useMemo, useState } from "react";
import {
  sources,
  displayCombo,
  difficulties,
  grade,
  type Profile,
  type Song,
} from "../shared/model";
import { viewed } from "./Reports";
import {
  filterCommand,
  rankCommand,
  labThresholds,
  rankCandidates,
  variantRank,
  type LabMode,
} from "../shared/labRank";
import { Cover, type Inspect } from "./ui";
import stats from "./fit.json";
import "./lab-rank.css";

const modes: Record<LabMode, string> = {
  fit: "拟合 B50",
  ideal: "理想 B50",
  charter: "谱师 B50",
  near: "寸止 B50",
  edge: "锁血 B50",
  ap: "AP 50",
  fc: "FC 50",
  coop: "合作 B50",
  actual: "原始成绩",
};
const signed = (n: number) => (n > 0 ? "+" : "") + n;
type Props = {
  initial?: string;
  p: Profile;
  catalog: Song[];
  inspect: Inspect;
};
export function LabRank(props: Props) {
  return <RankView key={props.initial} {...props} />;
}
function RankView({ p, catalog, inspect, initial = "" }: Props) {
  const filters = filterCommand(initial);
  const command = rankCommand(filters ? "b50" : initial);
  const [mode, select] = useState<LabMode>(command.mode),
    [all, toggle] = useState(filters?.all ?? command.all),
    [threshold, setThreshold] = useState<number>(command.threshold),
    [spread, setSpread] = useState(0.1),
    [partnerId, choosePartner] = useState(""),
    [author, pick] = useState(""),
    [level, setLevel] = useState(filters?.level || ""),
    [version, setVersion] = useState(""),
    [difficulty, setDifficulty] = useState(filters?.difficulty || "");
  const partners = [...viewed.entries()].filter(
    ([, x]) => x.source !== "empty" && x.source !== p.source,
  );
  const partner =
    mode === "coop" && p.source !== "empty"
      ? (partners.find(([key]) => key === partnerId) ?? partners[0])?.[1]
      : undefined;
  const candidates = useMemo(
    () =>
      mode === "coop" && !partner
        ? []
        : rankCandidates(p, catalog, stats.values, partner),
    [p, catalog, partner, mode],
  );
  const counts = new Map<string, number>();
  for (const { charter } of candidates)
    if (charter) counts.set(charter, (counts.get(charter) || 0) + 1);
  const authors = [...counts].sort((a, b) => b[1] - a[1]);
  const charter = counts.has(author) ? author : authors[0]?.[0] || "";
  const levels = [
    ...new Set([
      ...candidates.map((x) => x.s.level),
      ...(filters ? [filters.level] : []),
    ]),
  ].sort((a, b) => parseInt(b) - parseInt(a) || b.length - a.length);
  const versions = [
    ...new Set(candidates.map((x) => x.version).filter(Boolean)),
  ];
  const result = variantRank(candidates, {
    mode,
    all,
    charter,
    version,
    level,
    difficulty,
    threshold,
    spread,
  });
  const simulation = mode === "fit" || mode === "ideal";
  return (
    <div className="plus labRank">
      <div>
        {(Object.keys(modes) as LabMode[]).map((m) => (
          <button key={m} aria-pressed={mode === m} onClick={() => select(m)}>
            {modes[m].replace("B50", all ? "A50" : "B50")}
          </button>
        ))}
      </div>
      {(mode === "near" || mode === "edge") && (
        <div className="labLimits">
          <select
            aria-label="达成率门槛"
            value={threshold}
            onChange={(e) => setThreshold(+e.target.value)}
          >
            <option value={0}>全部评级门槛</option>
            {labThresholds.map(([v, label]) => (
              <option value={v} key={label}>
                {label} · {v}%
              </option>
            ))}
          </select>
          <select
            aria-label="距门槛范围"
            value={spread}
            onChange={(e) => setSpread(+e.target.value)}
          >
            {[0.01, 0.05, 0.1, 0.2].map((n) => (
              <option key={n} value={n}>
                {n} 个百分点
              </option>
            ))}
          </select>
        </div>
      )}
      {mode === "coop" &&
        (partner ? (
          <label>
            合作档案 · 本次浏览
            <select
              value={partners.find(([, x]) => x === partner)?.[0]}
              onChange={(e) => choosePartner(e.target.value)}
            >
              {partners.map(([key, x]) => (
                <option value={key} key={key}>
                  {x.name} · {x.source === "empty" ? "未选择档案" : sources[x.source]}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p>请在本次浏览中依次查询两个不同来源的真实档案，再打开合作榜。</p>
        ))}
      {mode === "charter" &&
        (authors.length ? (
          <label>
            谱师
            <select value={charter} onChange={(e) => pick(e.target.value)}>
              {authors.map(([name, n]) => (
                <option key={name} value={name}>
                  {name} · {n} 张
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p>当前档案没有匹配到署名谱师的成绩。</p>
        ))}
      <div className="labFilters">
        <select
          aria-label="榜单谱色"
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value)}
        >
          <option value="">全部谱色</option>
          {difficulties.map((d, i) => (
            <option key={d} value={i}>
              {d}
            </option>
          ))}
        </select>
        <select
          aria-label="榜单等级"
          value={level}
          onChange={(e) => setLevel(e.target.value)}
        >
          <option value="">全部等级</option>
          {levels.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <select
          aria-label="榜单版本"
          value={version}
          onChange={(e) => setVersion(e.target.value)}
        >
          <option value="">全部版本</option>
          {versions.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </div>
      <label>
        <input
          type="checkbox"
          checked={all}
          onChange={(e) => toggle(e.target.checked)}
        />{" "}
        合并新旧曲，取全局 A50
      </label>
      <section aria-live="polite">
        <small>
          {result.count} 张候选 · {all ? "A50" : "B35 + B15"}
        </small>
        <div className="labTotal">
          <strong>{result.total}</strong> RA{" "}
          {simulation && (
            <b>较同条件原榜 {signed(result.total - result.baseline)}</b>
          )}
        </div>
        <p>
          {mode === "near"
            ? "低于所选门槛，差距小于或等于所选范围。"
            : mode === "edge"
              ? "恰好达到门槛或高出不足所选范围。"
              : mode === "ap"
                ? "仅统计 AP 和 AP+。"
                : mode === "fc"
                  ? "统计 FC、FC+、AP 和 AP+。"
                  : mode === "coop"
                    ? "合并双方成绩，同谱保留较高单曲 Rating。分组沿用入选成绩，当前为 ADX 时统一按日版分组。"
                    : mode === "fit"
                      ? "水鱼拟合定数覆盖 " +
                        result.fitCount +
                        " 张，缺失时沿用原成绩。"
                      : mode === "ideal"
                        ? "每张谱面提升至下一评级的最低达成率，SSS+ 保持原分。"
                        : mode === "charter"
                          ? "按曲库的完整署名分组，合作署名单列。"
                          : "按实际单曲 Rating 排序。"}{" "}
          仅统计已加载的非宴成绩，不写回档案。
        </p>
      </section>
      {mode === "coop" && !partner ? null : !result.count ? (
        <p>没有符合这些条件的成绩，请调整筛选。</p>
      ) : (
        result.groups.map((g) => (
          <div key={g.label}>
            <h3>
              {g.label} · {g.best.length} 张　{g.sum} RA
            </h3>
            {g.best.map(
              (
                {
                  s,
                  key,
                  ra,
                  ds,
                  fit,
                  achievement,
                  prior,
                  partner: fromPartner,
                  line,
                },
                i,
              ) => (
                <button
                  className="labRow"
                  key={key}
                  onClick={() => inspect({ score: s })}
                >
                  <span>{i + 1}</span>
                  <Cover id={s.id} title={s.title} />
                  <span className="labName">
                    <strong>{s.title}</strong>
                    <small>
                      {s.type === "dx" ? "DX" : "SD"} · {difficulties[s.index]}{" "}
                      {s.level} · {s.ds.toFixed(1)}
                      {mode === "fit" &&
                        (fit ? " → " + ds.toFixed(3) : " 原定数")}
                    </small>
                    <small>
                      {s.achievement.toFixed(4)}%
                      {achievement > s.achievement
                        ? " → " + achievement + "%"
                        : ""}{" "}
                      · {grade(achievement)}
                      {line !== undefined && " · " + line + "% 门槛"}
                      {(mode === "ap" || mode === "fc") &&
                        " · " + displayCombo(s.fc)}
                      {mode === "coop" &&
                        " · " + (fromPartner ? partner?.name : p.name)}
                    </small>
                  </span>
                  <span className="labRa">
                    {ra} RA
                    {simulation && (
                      <small>
                        {prior === undefined
                          ? "新上榜"
                          : prior === i + 1
                            ? ""
                            : prior > i + 1
                              ? "↑" + (prior - i - 1)
                              : "↓" + (i + 1 - prior)}{" "}
                        {signed(ra - s.ra)}
                      </small>
                    )}
                  </span>
                </button>
              ),
            )}
          </div>
        ))
      )}
    </div>
  );
}
