import { useState } from "react";
import { Career } from "./Career";
import { Season, Course } from "./Season";
import {
  CalendarRange,
  Medal,
  TrendingUpDown,
  Tags,
  ListOrdered,
  Crosshair,
} from "lucide-react";
import { LabAliases } from "./LabAliases";
import { LabCounts } from "./LabCounts";
import { LabFocus, skills } from "./LabFocus";
import {
  ArrowLeft,
  ArrowUpRight,
  ChartNoAxesColumn,
  Calculator as Calc,
  Command,
  Dices,
  Images,
  LibraryBig,
  CalendarDays,
  ChevronRight,
  Orbit,
  SendHorizontal,
} from "lucide-react";
import { filterCommand } from "../shared/labRank";
import { Planner } from "./Planner";
import { LabRank } from "./LabRank";
import { LabQuiz } from "./LabQuiz";
import { LabSearch } from "./LabSearch";
import {
  Calculator,
  Roulette,
  SongRow,
  HistoryChart,
  type ToolProps,
} from "./LabTools";
import { Reports } from "./Reports";
import { draw, sheets } from "../shared/lab";
import { normalize } from "../shared/model";
const tools = [
  [
    ChartNoAxesColumn,
    "成绩研究",
    "拟合、理想、寸止、锁血与合作榜",
    "拟合b50",
    "#5367db",
  ],
  [LibraryBig, "谱面检索", "定数表、谱师、BPM 与相似曲目", "查歌", "#02877b"],
  [Dices, "随机点歌", "选出下一首，或来场四曲挑战", "随个", "#9854cc"],
  [Calc, "分数线", "Rating 对照、单曲容错与 DX 星数", "分数线", "#bb5b25"],
  [Images, "猜歌", "看局部曲绘或根据文字线索作答", "猜曲绘", "#c44773"],
  [CalendarDays, "出勤报告", "查看日、周、月和年度成绩", "周报", "#127db2"],
  [Tags, "曲目别名", "查别名、提交提案与站内投票", "别名", "#316d98"],
  [ListOrdered, "游玩次数", "按曲目或谱面查看游玩排行", "pc50", "#8b59ab"],
  [Crosshair, "专项练习", "挑选六类谱面，对比同段成绩", "专项练习", "#1e8073"],
  [
    CalendarRange,
    "舞萌生涯",
    "出勤日历、成长曲线与里程碑",
    "舞萌生涯",
    "#b54d74",
  ],
  [
    TrendingUpDown,
    "版本模拟",
    "历代定数、换代风险与补分目标",
    "版本模拟",
    "#3a70b7",
  ],
  [Medal, "段位模拟", "随机四曲，自定义生命与判定扣血", "随机段位", "#996521"],
] as const;
const shortcuts: Record<string, string> = {
  底力分析: "strength",
  偏科诊断: "strength",
  含金量: "gold",
  含水量: "water",
  推分推荐: "recommend",
  牌子进度: "plates",
  等级完成表: "levels",
  推分模拟: "planner",
  练习清单: "saved",
  分享成绩: "share",
};
function command(text: string) {
  const t = normalize(text);
  if (/^(舞萌生涯|出勤日历|成长曲线|个人里程碑)$/.test(t)) return 9;
  if (/^(版本模拟|成绩诊断|换代风险)$/.test(t)) return 10;
  if (/^(段位模拟|随机段位)$/.test(t)) return 11;
  if (
    /^(查别名|别名|添加别名|申请别名|曲目别名)/.test(t) ||
    /(有(?:什么|哪些)?别名|的别名)[?？]?$/.test(t)
  )
    return 6;
  if (/^(pc50|pca50|游玩次数|游玩次数榜)$/.test(t)) return 7;
  if (t === "专项练习" || skills.some((x) => t === x + "练习")) return 8;
  if (filterCommand(t)) return 0;
  if (/^(拟合|理想|谱师|寸止|锁血|合作|ap|fc)?(ab50|a50|b50|50)/.test(t))
    return 0;
  if (/^(随|给|来|随机点歌|四曲挑战)/.test(t)) return 2;
  if (/^(分数线|理论值计算)/.test(t)) return 3;
  if (/^猜/.test(t)) return 4;
  if (/^(今日出勤|日报|周报|月报|年度报告|年报)$/.test(t)) return 5;
  return 1;
}
function Daily({ p, catalog, inspect }: ToolProps) {
  const now = new Date(),
    date = now.toLocaleDateString("sv-SE");
  let seed = 1234;
  for (const c of date + p.name)
    seed = (seed * 31 + c.charCodeAt(0)) % 2147483647;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const skills = [
    "练习交互",
    "挑战新曲",
    "复习旧谱",
    "冲刺全连",
    "练习星星",
    "挑战精度",
  ];
  const luck = 1 + Math.floor(random() * 100),
    tip = skills[Math.floor(random() * skills.length)];
  const pool = sheets(catalog).filter(
    (r) => r.index === 3 && r.chart.level_value > 0,
  );
  const median = p.old[Math.floor(p.old.length / 2)]?.ds;
  const nearby = pool.filter(
    (r) => median && Math.abs(r.chart.level_value - median) <= 0.5,
  );
  const [song] = draw(nearby.length ? nearby : pool, 1, random);
  return (
    <div className="plus">
      <p>{date} · 今日舞萌 · 仅供娱乐</p>
      <h2>
        幸运值 {luck}　宜{tip}
      </h2>
      {song && <SongRow row={song} inspect={inspect} />}
    </div>
  );
}
export function Lab(props: ToolProps) {
  const { initial, catalog } = props;
  const [q, set] = useState("");
  const suggestions = normalize(q)
    ? [
        ...new Set(
          [
            ...tools.flatMap(([, name, , value]) =>
              [name, value].some((x) => normalize(x).includes(normalize(q)))
                ? [value]
                : [],
            ),
            ...Object.keys(shortcuts),
            ...skills.map((s) => s + "练习"),
            "拟合b50",
            "理想b50",
            "寸止b50",
            "锁血b50",
            "合作b50",
            "pc50",
            "pca50",
            "查别名",
            "别名投票",
            "历代定数",
            "今日舞萌",
            "四曲挑战",
            "日报",
            "周报",
            "月报",
            "年报",
          ].filter(
            (v) =>
              normalize(v).includes(normalize(q)) ||
              tools.some(
                ([, name, , value]) =>
                  value === v && normalize(name).includes(normalize(q)),
              ),
          ),
        ),
      ].slice(0, 6)
    : [];
  function submit(raw: string) {
    const v = raw.trim().normalize("NFKC");
    if (!v) return;
    if (["训练中心", "智能训练", "每日挑战"].includes(v)) {
      location.hash = "train";
      return;
    }
    set("");
    const tool = tools.find(([, name]) => name === v);
    if (tool && v !== "猜歌") {
      location.hash = "lab?show=" + encodeURIComponent(tool[3]);
      return;
    }
    const level = normalize(v).match(
      /^(\d{1,2}\+?)(sss\+?|ss|s|ap|fc|fdx)?(?:完成表|进度)$/,
    );
    const plate = normalize(v).match(
      /^(熊华|爽煌|宙星|祭祝|双宴|丸廻|[真舞超檄橙晓桃樱紫堇白雪辉熊华爽煌宙星祭祝双宴丸廻镜彩魔])(极|将|神|舞舞|霸)?(?:完成表?|进度)$/,
    );
    if (level)
      location.hash =
        "best?show=" +
        encodeURIComponent(
          "levels:" + level[1] + ":" + (level[2] || "sss").toUpperCase(),
        );
    else if (plate)
      location.hash =
        "best?show=" +
        encodeURIComponent("plates:" + plate[1] + ":" + (plate[2] || "极"));
    else if (Object.hasOwn(shortcuts, v))
      location.hash = "best?show=" + shortcuts[v];
    else if (/^(info|ginfo)$/i.test(v)) location.hash = "overview";
    else location.hash = "lab?show=" + encodeURIComponent(v);
  }
  const i = command(initial);
  const daily = initial === "今日舞萌";
  const changes = /^(历代定数|定数变化图|多版本定数图)/.test(initial);
  const gain = normalize(initial).match(
    /^我要在(\d{1,2}\+?)上(?:加|\+)?(\d{1,4})分$/,
  );
  const Active = [
    LabRank,
    LabSearch,
    Roulette,
    Calculator,
    LabQuiz,
    Reports,
    LabAliases,
    LabCounts,
    LabFocus,
    Career,
    Season,
    Course,
  ][i];
  const TitleIcon = daily ? Orbit : tools[i][0];
  return (
    <div className="labPage">
      <form
        className="labCommand"
        onSubmit={(e) => {
          e.preventDefault();
          submit(q);
        }}
      >
        <Command size={21} />
        <input
          value={q}
          maxLength={90}
          aria-label="实验室指令"
          placeholder="输入指令或曲名，例如 随个DX14"
          onChange={(e) => set(e.target.value)}
        />
        <button aria-label="执行指令" disabled={!q.trim()}>
          <SendHorizontal size={18} />
        </button>
      </form>
      {!!suggestions.length && (
        <div className="labChips" aria-label="指令建议">
          {suggestions.map((v) => (
            <button key={v} onClick={() => submit(v)}>
              {v}
            </button>
          ))}
        </div>
      )}
      {initial ? (
        <section className="card labPanel">
          <div className="labTitle">
            <a href="#lab" aria-label="返回实验室">
              <ArrowLeft size={21} />
            </a>
            <TitleIcon size={21} />
            <h2>
              {daily
                ? "今日舞萌"
                : gain
                  ? "定向推分"
                  : changes
                    ? "历代定数"
                    : tools[i][1]}
            </h2>
          </div>
          {!catalog.length ? (
            <p>正在载入曲库…</p>
          ) : changes ? (
            <HistoryChart {...props} />
          ) : gain ? (
            <Planner {...props} startLevel={gain[1]} gain={+gain[2]} />
          ) : daily ? (
            <Daily {...props} />
          ) : i === 5 ? (
            <Reports
              p={props.p}
              catalog={catalog}
              initial={
                initial === "日报"
                  ? "今日出勤"
                  : initial === "年报"
                    ? "年度报告"
                    : initial
              }
            />
          ) : (
            <Active key={initial} {...props} />
          )}
        </section>
      ) : (
        <>
          {!suggestions.length && (
            <div className="labChips">
              {[
                "训练中心",
                "今日舞萌",
                "紫14+",
                "随个DX14",
                "寸止b50 100",
                "历代定数",
                "猜曲绘",
                "月报",
              ].map((x) => (
                <button key={x} onClick={() => submit(x)}>
                  {x}
                </button>
              ))}
            </div>
          )}
          <div className="labDeck">
            {tools.map(([Icon, title, desc, value, hue]) => (
              <a
                key={title}
                href={"#lab?show=" + encodeURIComponent(value)}
                style={{ "--tone": hue } as React.CSSProperties}
              >
                <div>
                  <Icon size={25} />
                </div>
                <ArrowUpRight size={20} />
                <strong>{title}</strong>
                <span>{desc}</span>
              </a>
            ))}
          </div>
          <h2>成绩工具</h2>
          <div className="labChips">
            {Object.keys(shortcuts).map((x) => (
              <button key={x} onClick={() => submit(x)}>
                {x} <ChevronRight size={14} />
              </button>
            ))}
          </div>
          <details className="labHelp">
            <summary>可用指令</summary>
            {[
              [
                "成绩",
                "舞萌生涯",
                "版本模拟",
                "换代风险",
                "随机段位",
                "pc50",
                "pca50",
                "紫14+b50",
                "难度a50 13.5",
                "a50",
                "ap50",
                "fc50",
                "锁血b50",
                "理想b50",
                "合作b50",
                "谱师b50",
              ],
              [
                "曲库",
                "查别名 47",
                "id 47",
                "查歌 星",
                "曲师 t+pazolite",
                "bpm 180",
                "定数 14.0-14.5",
                "13+定数表",
                "14+fc完成表",
                "真极进度",
                "舞霸进度",
                "历代定数",
              ],
              [
                "练习",
                "读谱练习",
                "体力练习",
                "我要在14上加30分",
                "分数线 14.5",
                "四曲挑战",
                "来个SD13",
                "猜歌",
              ],
              ["报告", "日报", "周报", "月报", "年报"],
            ].map(([label, ...list]) => (
              <div key={label} className="labChips">
                <b>{label}</b>
                {list.map((v) => (
                  <button key={v} onClick={() => submit(v)}>
                    {v}
                  </button>
                ))}
              </div>
            ))}
          </details>
        </>
      )}
    </div>
  );
}
