import { useEffect, useMemo, useState, useRef, useLayoutEffect } from "react";
import {
  Check,
  Play,
  ArrowUpRight,
  Shuffle,
  Flame,
  Crosshair,
  Trophy,
  ChevronRight,
  Activity,
} from "lucide-react";
import { targetPlan } from "../shared/coachTarget";
import { recap } from "../shared/recap";
import { Review } from "./Review";
import { Bottlenecks } from "./Bottlenecks";
import { dailyPlan } from "../shared/coach";
import { tendency, simulate, type AxisData } from "../shared/planner";
import {
  scoreKey,
  difficulties,
  type Score,
  type Profile,
  type Song,
} from "../shared/model";
import { Cover, scoreArtwork, type Inspect } from "./ui";
import { canPlay, chartLink } from "./ChartPlayer";
import { coachStorageKey } from "./PracticeRoute";
import stats from "./axes.json";
import "./coach.css";
const axes = stats as unknown as AxisData;
const groups = ["热身", "专项", "挑战"];
const icons = [Flame, Crosshair, Trophy];
type Plan = ReturnType<typeof dailyPlan>;
type Session = {
  goal?: number;
  day: string;
  axis: number;
  roll: number;
  base: number;
  plan: Plan;
  checked: string[];
};
type Props = {
  upload: () => void;
  p: Profile;
  catalog: Song[];
  inspect: Inspect;
};
export default function Coach(props: Props) {
  const [id, set] = useState("");
  useEffect(() => {
    let active = true;
    coachStorageKey(props.p)
      .then((k) => {
        if (active) set(k);
      })
      .catch(() => {
        if (active) set("memory");
      });
    return () => {
      active = false;
    };
  }, [props.p]);
  return id && props.catalog.length ? (
    <SessionView key={id} {...props} id={id} />
  ) : (
    <p role="status">{id ? "等待曲库加载…" : "正在准备训练计划…"}</p>
  );
}
function SessionView({
  p,
  catalog,
  inspect,
  id,
  upload,
}: Props & { id: string }) {
  const [today, setToday] = useState(() =>
    new Date().toLocaleDateString("sv-SE"),
  );
  useEffect(() => {
    let timer: number;
    function syncDay() {
      clearTimeout(timer);
      const now = new Date();
      setToday(now.toLocaleDateString("sv-SE"));
      const next = new Date(now);
      next.setHours(24, 0, 0, 0);
      timer = window.setTimeout(syncDay, next.getTime() - now.getTime() + 50);
    }
    syncDay();
    document.addEventListener("visibilitychange", syncDay);
    window.addEventListener("focus", syncDay);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", syncDay);
      window.removeEventListener("focus", syncDay);
    };
  }, []);
  const analysis = useMemo(() => tendency(p, axes), [p]);
  const focus =
    analysis.n >= 35
      ? analysis.axes.reduce(
          (a, v, i) => (v.score < analysis.axes[a].score ? i : a),
          0,
        )
      : -1;
  const [message, say] = useState("");
  const [session, save] = useState<Session | undefined>(() => {
    try {
      if (id === "memory") return;
      const x = JSON.parse(localStorage.getItem(id) || "null");
      if (
        typeof x?.day === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(x.day) &&
        Number.isFinite(x.base) &&
        Number.isInteger(x.axis) &&
        x.axis >= -1 &&
        x.axis < 6 &&
        Array.isArray(x.checked) &&
        Array.isArray(x.plan?.items) &&
        x.plan.items.every(
          (v: Plan["items"][number]) => v.s && Number.isFinite(v.target),
        )
      )
        return x;
    } catch {}
  });
  const day = session?.day ?? today;
  const resumed = day !== today;
  const [axis, choose] = useState(session?.axis ?? focus),
    [roll, shuffle] = useState(session?.roll ?? 0);
  const currentRating = simulate(p, []);
  const [goal, target] = useState<number | undefined>(session?.goal);
  const [showGoal, edit] = useState(false);
  const [draft, enter] = useState(String(session?.goal ?? currentRating + 30));
  const live = useMemo(
    () => new Map(p.scores.map((s) => [scoreKey(s), s])),
    [p],
  );
  const plan = useMemo(
    () =>
      session?.plan ??
      (goal
        ? targetPlan(p, catalog, goal, canPlay)
        : dailyPlan(
            p,
            catalog,
            axes,
            axis,
            day + "-" + roll,
            canPlay,
            (s: Score) => !!scoreArtwork(s.id),
          )),
    [p, catalog, axis, day, roll, session, goal],
  );
  const base = session?.base ?? simulate(p, []);
  const { items } = plan;
  const checked = session?.checked ?? [];
  const done = (s: Score, target: number) =>
    (live.get(scoreKey(s))?.achievement ?? -1) >= target;
  const rows = recap(items, p.scores, checked);
  const complete = rows.filter((r) => r.practiced).length;
  const coach = useRef<HTMLDivElement>(null);
  const [locating, locate] = useState(false);
  // Starting a session inserts the recap above the charts. Wait for that layout.
  useLayoutEffect(() => {
    if (!locating) return;
    const destination = coach.current?.querySelector<HTMLElement>(
      complete === items.length
        ? ".coachSummary"
        : '.coachActions button[aria-pressed="false"]',
    );
    destination?.focus({ preventScroll: true });
    destination?.scrollIntoView({
      block: complete === items.length ? "start" : "center",
    });
    locate(false);
  }, [locating, complete, items.length]);
  const tag = goal
    ? "冲刺 " + goal
    : (axis < 0 ? "综合" : analysis.axes[axis].label) + "强化训练";
  function persist(x?: Session) {
    save(x);
    try {
      if (id === "memory") throw Error();
      if (!x) localStorage.removeItem(id);
      else localStorage.setItem(id, JSON.stringify(x));
      say("");
    } catch {
      say("暂时无法保存到本机，离开页面后进度可能丢失。");
    }
  }
  function start(list = checked) {
    persist({ goal, day, axis, roll, plan, base, checked: list });
  }
  function change(n: number, seed: number, nextGoal?: number) {
    if (
      session &&
      !confirm("重新生成将替换当前训练计划和勾选记录，原始成绩不受影响。")
    )
      return;
    persist();
    target(nextGoal);
    edit(false);
    choose(n);
    shuffle(seed);
  }
  const gain = plan.total - base;
  return (
    <div className="coach" ref={coach}>
      {resumed && (
        <div className="coachReview" role="status">
          已恢复 {day}{" "}
          开始的训练。可以继续练习，或保存复盘并结束，再开始今天的训练。
        </div>
      )}
      <div className="coachHead">
        <section className="coachHero">
          <div className="coachLabel">
            <Activity size={17} /> DAILY TRAINING　/　
            {day.slice(5).replace("-", ".")}
          </div>
          <h2>{tag}</h2>
          <p>
            <span>Rating {base} → </span>
            <b>{plan.total}</b> {gain > 0 && <em>+{gain}</em>}
          </p>
          <div className="coachProgress">
            <span
              style={{
                width: (100 * complete) / Math.max(1, items.length) + "%",
              }}
            />
          </div>
          <div className="coachStart">
            <button
              disabled={!items.length}
              onClick={() => {
                if (!session) start();
                locate(true);
              }}
            >
              <Play size={16} fill="currentColor" />
              {session
                ? complete === items.length
                  ? "查看复盘"
                  : "继续训练"
                : "开始训练"}
            </button>
            <strong>
              {complete} / {items.length} 首
            </strong>
          </div>
        </section>
        <section className="coachAxis">
          <div>
            <h3>训练方向</h3>
            <a href="#best?show=strength">
              偏科诊断 <ArrowUpRight size={15} />
            </a>
          </div>
          <div className="coachBars">
            {analysis.axes.map(({ score, label }, i) => (
              <button
                key={label}
                onClick={() => (goal || axis !== i) && change(i, 0)}
                aria-pressed={!goal && axis === i}
              >
                {label}
                <span>
                  <i style={{ width: (analysis.n >= 35 ? score : 0) + "%" }} />
                </span>
                <b>{analysis.n >= 35 ? score : "—"}</b>
              </button>
            ))}
          </div>
          <p>
            {focus < 0
              ? "匹配样本不足 35 张，可手动选择专项。"
              : "根据 " +
                analysis.n +
                " 张成绩，建议优先练习" +
                analysis.axes[focus].label +
                "。"}
          </p>
        </section>
      </div>
      <div id="todaySet" className="coachTitle">
        <h2>{resumed ? "上次曲单" : "今日曲单"}</h2>
        <button onClick={() => change(axis, roll + 1)}>
          <Shuffle size={15} />
          {goal ? "每日训练" : "换一组"}
        </button>
        <button
          aria-expanded={showGoal}
          onClick={() => {
            enter(
              String(Math.max(currentRating + 1, goal ?? currentRating + 30)),
            );
            edit(!showGoal);
          }}
        >
          自定目标 <ChevronRight size={16} />
        </button>
      </div>
      {showGoal && (
        <form
          className="goalEditor"
          onSubmit={(e) => {
            e.preventDefault();
            change(axis, 0, +draft);
          }}
        >
          <label>
            目标 Rating
            <input
              required
              type="number"
              min={currentRating + 1}
              max={99999}
              step={1}
              value={draft}
              onChange={(e) => enter(e.target.value)}
            />
          </label>
          {[10, 30, 50].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={+draft === currentRating + n}
              onClick={() => enter(String(currentRating + n))}
            >
              +{n}
            </button>
          ))}
          <button type="submit">生成曲单</button>
          <a href="#best?show=planner">手动规划 ↗</a>
        </form>
      )}
      {goal && (
        <p className="coachReview" role="status">
          目标 {goal}　·　{items.length} 首全部达标预计 {plan.total}　·　
          {currentRating >= goal
            ? "已达成"
            : plan.total >= goal
              ? "预计可达成"
              : "还差 " + (goal - plan.total) + " RA，可分多次训练"}
        </p>
      )}
      {message && <p role="alert">{message}</p>}
      <Review
        id={id}
        upload={upload}
        entry={
          session
            ? {
                at: day,
                tag,
                rows,
                change: currentRating - base,
                startedOn: resumed ? day : undefined,
              }
            : undefined
        }
        finish={() => {
          persist();
          target(undefined);
          choose(focus);
          shuffle(roll + 1);
        }}
      />
      {!items.length ? (
        <p>当前档案没有适合的成绩，请切换档案或导入更多成绩。</p>
      ) : (
        <div
          className="coachGroups"
          style={
            {
              "--cols": new Set(items.map((v) => v.stage)).size,
            } as React.CSSProperties
          }
        >
          {groups.map((label, i) => {
            const Icon = icons[i],
              list = items.filter((v) => v.stage === i);
            if (!list.length) return null;
            return (
              <section key={i} className={"coachGroup phase" + i}>
                <h3>
                  <Icon size={19} />
                  {goal ? ["第一组", "第二组", "第三组"][i] : label}
                  <small>0{i + 1}</small>
                </h3>
                {list.map(({ s, target, gain, reason }) => {
                  const k = scoreKey(s),
                    current = live.get(k) ?? s,
                    met = done(s, target),
                    ticked =
                      met ||
                      checked.includes(k) ||
                      current.achievement > s.achievement;
                  return (
                    <article key={k}>
                      <button
                        className="coachSong"
                        onClick={() => inspect({ score: current })}
                      >
                        <Cover id={s.id} title={s.title} />
                        <span>
                          <b>{s.title}</b>
                          <small>
                            {s.type === "dx" ? "DX" : "SD"} ·{" "}
                            {difficulties[s.index]} {s.level}　{s.ds.toFixed(1)}
                          </small>
                        </span>
                      </button>
                      <div className="coachGoal">
                        {current.achievement.toFixed(4)}% <span>→</span>{" "}
                        <b>{target}%</b>
                        {gain > 0 && <em>+{gain} RA</em>}
                      </div>
                      <p>{reason}</p>
                      <div className="coachActions">
                        <button
                          disabled={met || current.achievement > s.achievement}
                          aria-pressed={ticked}
                          onClick={() =>
                            start(
                              ticked
                                ? checked.filter((x) => x !== k)
                                : [...checked, k],
                            )
                          }
                        >
                          <Check size={15} />
                          {met
                            ? "已达标"
                            : current.achievement > s.achievement
                              ? "已提升"
                              : ticked
                                ? "已练习"
                                : "标为已练"}
                        </button>
                        {canPlay(s) && (
                          <a
                            href={chartLink(s)}
                            onClick={() => {
                              if (!session) start();
                            }}
                          >
                            <Play size={13} />
                            看谱
                          </a>
                        )}
                      </div>
                    </article>
                  );
                })}
              </section>
            );
          })}
        </div>
      )}
      <Bottlenecks p={p} inspect={inspect} />
      <p className="coachNote">
        目标按组合重算，单曲收益不能直接相加。开始训练后，本机保留当天曲单，保存后的复盘最多保留七次。手动勾选仅记录练习，更新档案后按最佳成绩复盘。
      </p>
    </div>
  );
}
