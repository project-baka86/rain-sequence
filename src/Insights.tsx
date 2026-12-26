import { GoalGrid } from "./GoalGrid";
import { goalStatus } from "../shared/goal";
import { useState, useContext } from "react";
import {
  Heart,
  TrendingUp,
  Layers,
  Medal,
  ChartNoAxesCombined,
  Scale,
} from "lucide-react";
import {
  scoreKey,
  difficulties,
  grade,
  type Profile,
  type Song,
  type Score,
} from "../shared/model";
import { fitRows, strength, suggestions } from "../shared/insights";
import { SavedContext } from "./discovery";
import { Cover, type Inspect } from "./ui";
import data from "./fit.json";
import "./insights.css";
import { Planner, Strength } from "./Planner";
import { ExportBest } from "./Reports";
import exclusions from "./inactive.json";
const inactive = new Set<string>(exclusions);
const sd = [
  "maimai",
  "maimai PLUS",
  "GreeN",
  "GreeN PLUS",
  "ORANGE",
  "ORANGE PLUS",
  "PiNK",
  "PiNK PLUS",
  "MURASAKi",
  "MURASAKi PLUS",
  "MiLK",
  "MiLK PLUS",
  "FiNALE",
];
const groups: Record<string, string[]> = {
  真: sd.slice(0, 2),
  舞: sd,
  ...Object.fromEntries(
    [..."超檄橙晓桃樱紫堇白雪辉"].map((key, i) => [key, [sd[i + 2]]]),
  ),
  ...Object.fromEntries(
    [
      "maimaiでらっくす",
      "Splash",
      "UNiVERSE",
      "FESTiVAL",
      "BUDDiES",
      "CiRCLE",
    ].map((v, i) => [
      ["熊华", "爽煌", "宙星", "祭祝", "双宴", "丸廻"][i],
      [v, v + " PLUS"],
    ]),
  ),
  镜: ["PRiSM"],
  彩: ["PRiSM PLUS"],
  魔: ["MAGiCAL"],
};
const tabs = [
  "底力分析",
  "含金量",
  "含水量",
  "推分推荐",
  "等级完成表",
  "牌子进度",
  "练习清单",
  "推分模拟",
  "分享成绩",
];
const icons = [
  ChartNoAxesCombined,
  Scale,
  Scale,
  TrendingUp,
  Layers,
  Medal,
  Heart,
  TrendingUp,
  Medal,
];
const types = ["standard", "dx"] as const;
const charts = (song: Song) =>
  types.flatMap((type) =>
    song.difficulties[type].map((c) => ({
      song,
      type,
      c,
      id: song.id,
      index: c.difficulty,
    })),
  );
export function Insights({
  initial,
  profile: p,
  catalog,
  inspect,
}: {
  initial: string;
  profile: Profile;
  catalog: Song[];
  inspect: Inspect;
}) {
  const [panel, value, ruleName] = initial.split(":");
  const mapped = Object.keys(groups).find(
    (v) => v === value || v.includes(value),
  );
  const [tab, change] = useState(
      [
        "strength",
        "gold",
        "water",
        "recommend",
        "levels",
        "plates",
        "saved",
        "planner",
        "share",
      ].indexOf(panel),
    ),
    [limit, more] = useState(10),
    [level, setLevel] = useState(panel === "levels" && value ? value : "14"),
    [goal, setGoal] = useState(
      panel === "levels" && ruleName ? ruleName : "SSS",
    ),
    [cn, regional] = useState(panel === "plates" && !!mapped),
    [version, choose] = useState(
      panel === "plates" && mapped ? mapped : "FESTiVAL",
    ),
    [plate, rule] = useState(
      panel === "plates" && ruleName && (ruleName !== "霸" || mapped === "舞")
        ? ruleName
        : "极",
    ),
    [missing, only] = useState(false),
    [grid, showGrid] = useState(true),
    [strategy, prioritize] = useState("最接近");
  const { saved, toggle } = useContext(SavedContext);
  function render() {
    const row = (s: Score, left: string, right: string) => (
      <div className="practiceRow" key={scoreKey(s)}>
        <button onClick={() => inspect({ score: s })}>
          <Cover id={s.id} title={s.title} />
          <span>
            <strong>{s.title}</strong>
            <small>
              {s.type === "dx" ? "DX" : "SD"} · {difficulties[s.index]}{" "}
              {s.ds.toFixed(1)} · {left}
            </small>
          </span>
          <b>{right}</b>
        </button>
        <button
          aria-label={"练习 " + s.title}
          aria-pressed={saved.includes(s.id)}
          onClick={() => toggle(s.id)}
        >
          <Heart
            size={17}
            fill={saved.includes(s.id) ? "currentColor" : "none"}
          />
        </button>
      </div>
    );
    function list<T>(items: T[], draw: (item: T) => React.ReactNode) {
      return (
        <>
          {items.length ? (
            items.slice(0, limit).map(draw)
          ) : (
            <p>暂无符合条件的记录</p>
          )}
          {items.length > limit && (
            <button className="textButton" onClick={() => more(limit + 20)}>
              再看 {Math.min(20, items.length - limit)} 条
            </button>
          )}
        </>
      );
    }
    if (tab === 7) return <Planner p={p} catalog={catalog} inspect={inspect} />;
    if (tab === 8) return <ExportBest p={p} />;
    if (tab === 0) {
      const bands = strength(p.scores),
        base = bands.find((b) => b.n >= 5 && b.median >= 100);
      return (
        <>
          <Strength p={p} />
          <h3>
            稳定 SSS 参考段　
            {base
              ? base.ds.toFixed(1) + "–" + (base.ds + 0.4).toFixed(1)
              : "暂无"}
          </h3>
          <p>
            取至少 5 张且达成率中位数 ≥ 100% 的最高定数段。仅统计已知 Master 和
            Re:Master 最佳成绩，B50 样本可能偏高。
          </p>
          {bands.map((b) => (
            <div className="strengthRow" key={b.ds}>
              <b>
                {b.ds.toFixed(1)}–{(b.ds + 0.4).toFixed(1)}
              </b>
              <span>{b.n} 张</span>
              <span>中位 {b.median.toFixed(2)}%</span>
              <span>SSS {(b.sss * 100).toFixed()}%</span>
              <progress value={b.sss} max="1" />
            </div>
          ))}
        </>
      );
    }
    if (tab === 1 || tab === 2) {
      const all = [...p.old, ...p.fresh],
        fit = fitRows(all, data.values),
        sign = tab === 1 ? 1 : -1;
      if (tab === 2) fit.reverse();
      return (
        <>
          <h3>
            平均{tabs[tab]}　
            {fit.length
              ? (
                  (sign * fit.reduce((sum, r) => sum + r.gold, 0)) /
                  fit.length
                ).toFixed(3)
              : "—"}
          </h3>
          <p>
            {tab === 1 ? "拟合难度 − 定数" : "定数 − 拟合难度"} · B50 有效{" "}
            {fit.length}/{all.length} 张 · 水鱼统计 {data.date}
            。仅反映难度差异。
          </p>
          {list(fit, ({ s, fit, gold }) =>
            row(
              s,
              "拟合 " + fit.toFixed(3),
              (sign * gold > 0 ? "+" : "") + (sign * gold).toFixed(3),
            ),
          )}
        </>
      );
    }
    if (tab === 3)
      return (
        <>
          <p>
            从已知成绩中找下一个能推分的评级，按达成率差距排序。每首独立计算替换后的净增量，点爱心加入练习清单。
          </p>
          {list(suggestions(p, catalog), ({ s, target, gain, fresh }) =>
            row(
              s,
              s.achievement.toFixed(3) + "% → " + grade(target),
              (fresh ? "B15" : "B35") + " +" + gain,
            ),
          )}
        </>
      );
    if (tab === 6)
      return (
        <>
          <p>与曲库收藏同步。点击曲目查看谱面和成绩。</p>
          {list(
            catalog.filter((s) => saved.includes(s.id)),
            (s) => (
              <div key={s.id} className="practiceRow">
                <button onClick={() => inspect({ song: s })}>
                  <Cover id={s.id} title={s.title} />
                  <strong>{s.title}</strong>
                </button>
                <button
                  aria-label={"移除 " + s.title}
                  onClick={() => toggle(s.id)}
                >
                  <Heart size={18} fill="currentColor" />
                </button>
              </div>
            ),
          )}
        </>
      );
    const isPlate = tab === 5;
    const all = catalog.filter((s) => s.id < 100000).flatMap(charts);
    const choices =
      isPlate && cn
        ? Object.keys(groups)
        : [
            ...new Set(
              all.flatMap(({ c }) =>
                isPlate ? (c.jp ? [c.jp] : []) : [c.level],
              ),
            ),
          ].sort((a, b) =>
            isPlate
              ? a.localeCompare(b)
              : parseInt(b) - parseInt(a) || b.length - a.length,
          );
    const targets = isPlate
      ? ["极", "将", "神", "舞舞", ...(cn && version === "舞" ? ["霸"] : [])]
      : ["S", "SS", "SSS", "SSS+", "FC", "AP", "FDX"];
    const target = isPlate ? plate : goal;
    const records = new Map(p.scores.map((s) => [scoreKey(s), s]));
    const items = all
      .filter(({ c, index, id, type }) =>
        isPlate
          ? cn
            ? !!c.native &&
              !inactive.has(scoreKey({ id, index, type })) &&
              groups[version]?.includes(c.jp || "") &&
              (version === "舞" || index < 4)
            : c.jp === version && index < 4
          : c.level === level,
      )
      .map((x) => {
        const s = records.get(scoreKey(x));
        return { ...x, chart: x.c, s, ...goalStatus(target, s) };
      })
      .sort((a, b) => b.c.level_value - a.c.level_value);
    const done = items.filter((x) => x.ok).length;
    const remaining = items
      .filter((x) => !x.ok)
      .sort((a, b) => {
        if (strategy === "最接近")
          return a.priority - b.priority || a.c.level_value - b.c.level_value;
        if (strategy === "补空白")
          return (
            Number(!!a.s) - Number(!!b.s) || a.c.level_value - b.c.level_value
          );
        return strategy === "由易到难"
          ? a.c.level_value - b.c.level_value
          : b.c.level_value - a.c.level_value;
      });
    const filtered = items.filter((x) => !missing || !x.ok);
    function practice(x: (typeof items)[number]) {
      return (
        <div className="practiceRow goalList" key={scoreKey(x)}>
          <button onClick={() => inspect({ song: x.song, chart: x })}>
            <Cover id={x.id} title={x.song.title} />
            <span>
              <strong>{x.song.title}</strong>
              <small>
                {x.type === "dx" ? "DX" : "SD"} · {difficulties[x.index]}{" "}
                {x.c.level_value.toFixed(1)}
              </small>
              <small>
                {x.s ? x.s.achievement.toFixed(4) + "% · " : ""}
                {x.detail}
                {x.ok ? " · 达标" : ""}
              </small>
            </span>
          </button>
          <button
            aria-label={"练习 " + x.song.title}
            aria-pressed={saved.includes(x.id)}
            onClick={() => toggle(x.id)}
          >
            <Heart
              size={17}
              fill={saved.includes(x.id) ? "currentColor" : "none"}
            />
          </button>
        </div>
      );
    }
    return (
      <>
        {isPlate && (
          <div className="plus">
            <button
              aria-pressed={cn}
              onClick={() => {
                regional(!cn);
                choose(cn ? "FESTiVAL" : "真");
                rule("极");
                more(10);
              }}
            >
              {cn ? "国服合并版本" : "按日版收录"} · 切换
            </button>
          </div>
        )}
        <div className="goalBar">
          <select
            aria-label={isPlate ? "收录版本" : "目标等级"}
            value={isPlate ? version : level}
            onChange={(e) => {
              if (plate === "霸") rule("极");
              (isPlate ? choose : setLevel)(e.target.value);
              more(10);
            }}
          >
            {choices.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select
            aria-label="完成目标"
            value={target}
            onChange={(e) => {
              (isPlate ? rule : setGoal)(e.target.value);
              more(10);
            }}
          >
            {targets.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <label>
            <input
              type="checkbox"
              checked={missing}
              onChange={(e) => only(e.target.checked)}
            />{" "}
            隐藏已完成
          </label>
        </div>
        <h3>
          已完成 {done} / {items.length}　未知{" "}
          {items.filter((x) => !x.s).length}
        </h3>
        <progress value={done} max={items.length || 1} />
        <p>
          {isPlate
            ? cn
              ? "按落雪在库谱面与国服合并版本估算，舞含白谱，霸按 80%。删曲与特殊例外请以机台为准。"
              : "按日版收录版本估算 Basic 至 Master。极 FC、将 SSS、神 AP、舞舞 FDX，含更高标记。特殊牌及删曲例外未校正。"
            : ""}
          无记录的谱面标为未知。
        </p>
        {remaining.length > 0 && (
          <div className="goalRoute">
            <strong>
              还差 {remaining.length} 张 · {grid ? "下一首建议" : "未完成优先"}
            </strong>
            <div className="goalBar">
              <select
                aria-label="攻略顺序"
                value={strategy}
                onChange={(e) => {
                  prioritize(e.target.value);
                  more(10);
                }}
              >
                {["最接近", "补空白", "由易到难", "由难到易"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </div>
            {grid && practice(remaining[0])}
            <small>
              点爱心加入练习清单。最接近按达成率排序，连击和同步目标仅作参考。
            </small>
          </div>
        )}
        <div className="goalTabs">
          <button aria-pressed={grid} onClick={() => showGrid(true)}>
            定数染色表
          </button>
          <button aria-pressed={!grid} onClick={() => showGrid(false)}>
            攻略清单
          </button>
        </div>
        {grid ? (
          <GoalGrid
            key={[tab, cn, version, level, missing, target].join(":")}
            goal
            items={filtered}
            inspect={inspect}
          />
        ) : (
          list(
            [...remaining, ...(missing ? [] : items.filter((x) => x.ok))],
            practice,
          )
        )}
      </>
    );
  }
  return (
    <div className="insights card">
      <div className="insightTabs">
        {tabs.map((title, i) => {
          const Icon = icons[i];
          return (
            <button
              key={title}
              aria-expanded={tab === i}
              onClick={() => {
                change(i === tab ? -1 : i);
                more(10);
              }}
            >
              <Icon size={15} />
              {title}
            </button>
          );
        })}
      </div>
      {tab >= 0 && <div className="insightBody">{render()}</div>}
    </div>
  );
}
