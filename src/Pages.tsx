import { stampKind, stampLabels } from "../shared/scoreTime";
import { scoreCsv } from "../shared/scoreCsv";
import { checkpoint } from "./WorkspaceSync";
import { Impressions } from "./Impressions";
import { ChartFacts } from "./LabTools";
import { PracticeRoute } from "./PracticeRoute";
const Insights = lazy(() =>
  import("./Insights").then((m) => ({ default: m.Insights })),
);
import { UploadLog } from "./History";
import { usePrefs, portrait, scoreOrders } from "./preferences";
import { More, useFilters } from "./Filters";
import { flushSync } from "react-dom";
import { SongLog, Reports } from "./Reports";
import { lazy, Suspense, useMemo, useRef, useContext, useState } from "react";
import {
  Download,
  History,
  ArrowRight,
  Copy,
  Star,
  Disc3,
  ChevronRight,
  ChevronLeft,
  Trophy,
  Layers3,
  Music4,
  Clock3,
  Heart,
  Check,
  Play,
  CirclePlay,
  List,
  LayoutGrid,
  ArrowUpRight,
  ChevronsLeft,
  ChevronsRight,
  RotateCcw,
} from "lucide-react";
import { motion } from "motion/react";
import {
  difficulties,
  byRating,
  displayCombo,
  courseNames,
  divisionNames,
  scoreKey,
  grade,
  gradeTable,
  rating,
  normalize,
  timeOf,
} from "../shared/model";
import type { Profile, Song, Score } from "../shared/model";
import {
  Modal,
  Counter,
  Cover,
  Level,
  Grade,
  Insignia,
  fmt,
  dateText,
  reduced,
} from "./ui";
import type { Inspect, Details } from "./ui";
import { Trend, Distribution } from "./Charts";
import {
  SavedContext,
  SaveSong,
  SearchInput,
  searchSongs,
  matchesSongId,
} from "./discovery";
import {
  Breakdown,
  canPlay,
  PlayLink,
  chartLink,
  preferred,
} from "./ChartPlayer";
import type { PickChart } from "./ChartPlayer";

type Props = { profile: Profile; inspect: Inspect };
type GoBest = (fresh: boolean) => void;
function PlayerBadge({
  name,
  division = false,
}: {
  name: string;
  division?: boolean;
}) {
  const idx = (division ? divisionNames : courseNames).indexOf(name);
  return (
    <Insignia
      label={name}
      name={
        idx < 0
          ? ""
          : (division ? "UI_FBR_Class_" : "UI_DNM_DaniPlate_") +
            String(idx).padStart(2, "0")
      }
      styleName={division ? "divisionImage" : "rankImage"}
    />
  );
}
function Award({ code }: { code: string }) {
  const pref = usePrefs();
  if (!pref.marks) return null;
  if (!pref.icons)
    return code ? (
      <span className="awardImage iconFallback">{displayCombo(code)}</span>
    ) : null;
  const key = (
    {
      fc: "FC",
      fcp: "FCp",
      ap: "AP",
      app: "APp",
      fs: "FS",
      fsp: "FSp",
      fsd: "FSD",
      fsdp: "FSDp",
      sync: "Sync",
    } as Record<string, string>
  )[code];
  return code ? (
    <Insignia
      name={key ? "UI_MSS_MBase_Icon_" + key : ""}
      label={displayCombo(code)}
      styleName="awardImage"
    />
  ) : null;
}
function Hero({
  p,
  notify,
  onBest,
}: {
  p: Profile;
  notify?: (s: string) => void;
  onBest: GoBest;
}) {
  const pref = usePrefs();
  const name = pref.name.trim() || p.name;
  const [copied, setCopied] = useState("");
  const copy = async () => {
    let msg;
    try {
      await navigator.clipboard.writeText(p.code);
      msg = "已复制";
    } catch {
      msg = p.code;
    }
    if (notify) notify(msg + " " + (msg === "已复制" ? p.code : ""));
    else {
      setCopied(msg);
      setTimeout(() => setCopied(""), 1800);
    }
  };
  return (
    <section className="idPlate" aria-label="玩家名牌">
      <div className="plateArt">
        {!!p.plate && (
          <img
            src={
              "https://assets2.lxns.net/maimai/plate/" +
              Number(p.plate) +
              ".png"
            }
            alt=""
            onError={(e) => (e.currentTarget.hidden = true)}
          />
        )}
      </div>
      <div className="plateInner">
        <div className="player face">
          <img
            src={portrait(p, pref)}
            alt="玩家头像"
            onError={(e) => {
              if (!e.currentTarget.src.endsWith("/dragon.webp"))
                e.currentTarget.src = "/dragon.webp";
            }}
          />
        </div>
        <div className="identity">
          <div className="ratingLine">
            <div
              className={"badgeMetal " + (p.rating >= 15000 ? "rainbow" : "")}
            >
              <Star size={15} fill="currentColor" />
              DX Rating{" "}
              <strong>
                <Counter value={p.rating} />
              </strong>
            </div>
            {p.className && <PlayerBadge name={p.className} division />}
          </div>
          <div className="nameRail">
            <b title={name}>{name}</b>
            {p.rank && <PlayerBadge name={p.rank} />}
          </div>
          <div className="sums">
            {[false, true].map((fresh) => (
              <button
                key={String(fresh)}
                aria-label={fresh ? "查看新曲 B15" : "查看旧曲 B35"}
                onClick={() => onBest(fresh)}
              >
                {fresh ? "B15" : "B35"}{" "}
                <strong>{fmt(fresh ? p.newTotal : p.oldTotal)}</strong>
                <ArrowUpRight size={13} />
              </button>
            ))}
            {p.newTotal + p.oldTotal === p.rating && (
              <span>＝ {fmt(p.rating)}</span>
            )}
          </div>
        </div>
      </div>
      {!pref.hideCode && p.code && (
        <button className="plateCode" onClick={copy} title="复制账号">
          {copied || (p.source === "df" ? "账号 " : "好友码 ") + p.code}
          <Copy size={13} />
        </button>
      )}
    </section>
  );
}
function TrackMeta({ s }: { s: Score }) {
  return (
    <span className="trackMeta">
      <Level s={s} />
      <span className={"type " + s.type}>
        {s.id >= 100000 ? "宴" : s.type === "dx" ? "DX" : "SD"}
      </span>
      <Award code={s.fc} />
      <Award code={s.fs} />
    </span>
  );
}
function ScoreRow({
  score: s,
  inspect,
  pos,
  showPlays,
}: {
  showPlays?: boolean;
  score: Score;
  inspect: Inspect;
  pos?: number;
}) {
  const pref = usePrefs();
  const { saved, toggle } = useContext(SavedContext);
  const start = useRef<{ x: number; y: number; at: number } | null>(null),
    skip = useRef(false);
  return (
    <button
      className="scoreRow"
      onPointerDown={(e) => {
        skip.current = false;
        start.current =
          e.pointerType === "touch"
            ? { x: e.clientX, y: e.clientY, at: Date.now() }
            : null;
      }}
      onPointerCancel={() => (start.current = null)}
      onPointerUp={(e) => {
        const a = start.current;
        start.current = null;
        if (
          a &&
          Math.abs(e.clientY - a.y) < 24 &&
          (a.x - e.clientX > 58 ||
            (Date.now() - a.at > 550 && Math.abs(e.clientX - a.x) < 12))
        ) {
          toggle(s.id);
          skip.current = true;
        }
      }}
      onClick={(e) => {
        if (e.detail && skip.current) {
          skip.current = false;
          return;
        }
        const open = () => inspect({ score: s });
        const cover = e.currentTarget.querySelector<HTMLElement>(".cover");
        if (cover && document.startViewTransition && !reduced()) {
          cover.style.viewTransitionName = "selected-jacket";
          document
            .startViewTransition(() => {
              cover.style.viewTransitionName = "";
              flushSync(open);
            })
            .finished.catch(() => {});
        } else open();
      }}
    >
      <span className="track">
        {pos && <span className={"position top" + pos}>{pos}</span>}
        <Cover id={s.id} title={s.title} />
        <span className="trackText">
          <span className="trackName">
            {saved.includes(s.id) && "★ "}
            {s.title}
          </span>
          <TrackMeta s={s} />
          {showPlays && (
            <span className="scorePlays">
              {s.playCount == null
                ? "次数未提供"
                : "游玩 " + fmt(s.playCount) + " 次"}
            </span>
          )}
        </span>
      </span>
      <strong className="ach">
        {s.achievement.toFixed(pref.digits)}
        <small>%</small>
      </strong>
      <span className="gradeBox">
        <Grade value={s.achievement} />
      </span>
      <b className="rating">
        {s.ra}
        <small> RA</small>
      </b>
      <span
        className="time"
        title={pos ? undefined : stampLabels[stampKind(s)]}
      >
        {pos ? s.ds.toFixed(1) : dateText(s.time)}
      </span>
      <ChevronRight className="rowArrow" size={17} />
    </button>
  );
}
function Table({
  rows,
  inspect,
  ranked = false,
  showPlays,
  clear,
}: {
  rows: Score[];
  inspect: Inspect;
  ranked?: boolean;
  showPlays?: boolean;
  clear?: () => void;
}) {
  return (
    <div className={"table" + (ranked ? " ranked" : "")}>
      <div className="tableHead">
        <span>曲目信息</span>
        <span>达成率</span>
        <span>评级</span>
        <span>Rating</span>
        <span>{ranked ? "定数" : "时间"}</span>
      </div>
      {rows.map((s, i) => (
        <ScoreRow
          key={scoreKey(s) + ":" + i}
          score={s}
          showPlays={showPlays}
          pos={ranked ? i + 1 : undefined}
          inspect={inspect}
        />
      ))}
      {!rows.length && (
        <div className="empty">
          <Disc3 />
          没有符合条件的成绩
          {clear && (
            <button className="textButton" onClick={clear}>
              <RotateCcw size={16} />
              重置筛选
            </button>
          )}
        </div>
      )}
    </div>
  );
}
export function Overview({
  catalog,
  profile: p,
  inspect,
  onAll,
  notify,
  onBest,
  onGrade,
}: Props & {
  catalog: Song[];
  onAll: () => void;
  notify: (s: string) => void;
  onBest: GoBest;
  onGrade: (g: string) => void;
}) {
  const [layout, arrange] = useState(() =>
    (localStorage.getItem("dashboard") || "1110").padEnd(5, "1"),
  );
  function flip(i: number) {
    const next =
      layout.slice(0, i) +
      (layout[i] === "1" ? "0" : "1") +
      layout.slice(i + 1);
    checkpoint();
    arrange(next);
    localStorage.setItem("dashboard", next);
  }
  const recent = p.recent.length ? p.recent : p.scores;
  return (
    <>
      <Hero p={p} notify={notify} onBest={onBest} />
      <div className="reportTools">
        <button onClick={() => (location.hash = "train")}>训练中心</button>
        <button onClick={() => (location.hash = "lab?show=舞萌生涯")}>
          舞萌生涯
        </button>
        <Reports p={p} catalog={catalog} />
        <details className="plus">
          <summary>首页布局</summary>
          {["最近成绩", "趋势图", "评级分布", "分布优先", "练习路线"].map(
            (v, i) => (
              <button
                key={v}
                aria-pressed={layout[i] === "1"}
                onClick={() => flip(i)}
              >
                {v}
              </button>
            ),
          )}
        </details>
      </div>
      {layout[4] === "1" && (
        <PracticeRoute p={p} catalog={catalog} inspect={inspect} />
      )}
      <div
        className="dashboard"
        style={
          layout.slice(1, 3) === "00" || layout[0] === "0"
            ? { gridTemplateColumns: "1fr" }
            : {}
        }
      >
        {layout[0] === "1" && (
          <>
            <section className="card scoreCard">
              <div className="cardTitle">
                <h2>
                  <History />
                  {p.recent.length
                    ? "最近游玩"
                    : p.scores.some((s) => s.time)
                      ? "最近成绩"
                      : "最佳成绩"}
                </h2>
                <button className="textButton" onClick={onAll}>
                  查看全部
                  <ArrowRight size={17} />
                </button>
              </div>
              <Table rows={recent.slice(0, 7)} inspect={inspect} />
            </section>
          </>
        )}
        <aside>
          {layout[2] === "1" && layout[3] === "1" && (
            <Distribution profile={p} onGrade={onGrade} />
          )}
          {layout[1] === "1" && <Trend profile={p} />}
          {layout[2] === "1" && layout[3] === "0" && (
            <Distribution profile={p} onGrade={onGrade} />
          )}
        </aside>
      </div>
    </>
  );
}
function Pager({
  page,
  onPage,
  count,
  size,
}: {
  page: number;
  onPage: (n: number) => void;
  count: number;
  size: number;
}) {
  const n = Math.ceil(count / size);
  if (n <= 1) return null;
  return (
    <div className="pager">
      <button
        aria-label="第一页"
        className="iconBtn"
        disabled={!page}
        onClick={() => onPage(0)}
      >
        <ChevronsLeft />
      </button>
      <button
        aria-label="上一页"
        className="iconBtn"
        disabled={!page}
        onClick={() => onPage(page - 1)}
      >
        <ChevronLeft />
      </button>
      <select
        aria-label="跳转到页码"
        value={page}
        onChange={(e) => onPage(Number(e.target.value))}
      >
        {Array.from({ length: n }, (_, i) => (
          <option value={i} key={i}>
            {i + 1} / {n}
          </option>
        ))}
      </select>
      <button
        aria-label="下一页"
        className="iconBtn"
        disabled={page + 1 >= n}
        onClick={() => onPage(page + 1)}
      >
        <ChevronRight />
      </button>
      <button
        aria-label="最后一页"
        className="iconBtn"
        disabled={page + 1 >= n}
        onClick={() => onPage(n - 1)}
      >
        <ChevronsRight />
      </button>
    </div>
  );
}
function Segments({
  items,
  active,
  select,
}: {
  items: string[];
  active: number;
  select: (i: number) => void;
}) {
  return (
    <div className="segments">
      {items.map((title, i) => (
        <button
          key={title}
          aria-pressed={i === active}
          className={i === active ? "active" : ""}
          onClick={() => select(i)}
        >
          {i === active && (
            <motion.span
              className="segBg"
              layoutId="filterTab"
              transition={{ type: "spring", bounce: 0.19, duration: 0.43 }}
            />
          )}
          <span>{title}</span>
        </button>
      ))}
    </div>
  );
}
function scrollTop() {
  window.scrollTo({ top: 0, behavior: reduced() ? "instant" : "smooth" });
}
function Best({
  catalog,
  profile: p,
  inspect,
  initial,
  onGrid,
}: Props & { catalog: Song[]; initial: string; onGrid: (v: boolean) => void }) {
  const pref = usePrefs();
  const [tab, pick] = useState(initial === "fresh" ? 1 : 0),
    grid = pref.grid;
  const [zoom, setZoom] = useState(1),
    pinch = useRef({ base: 1, distance: 0 });
  const list = tab ? p.fresh : p.old;
  const total = tab ? p.newTotal : p.oldTotal;
  return (
    <div className="best">
      <Hero p={p} onBest={(fresh) => pick(fresh ? 1 : 0)} />
      <Suspense fallback={<p role="status">正在加载成绩分析…</p>}>
        <Insights
          initial={initial}
          profile={p}
          catalog={catalog}
          inspect={inspect}
        />
      </Suspense>
      <div className="listHeader card">
        <Segments items={["旧曲 B35", "新曲 B15"]} active={tab} select={pick} />
        <div className="bestTotal">
          <Trophy size={21} />
          <strong>
            <Counter value={total} />
          </strong>{" "}
          Rating
        </div>
        <div className="viewToggle">
          {[true, false].map((v, i) => (
            <button
              key={i}
              className={"iconBtn " + (grid === v ? "active" : "")}
              aria-label={v ? "网格视图" : "列表视图"}
              aria-pressed={v === grid}
              onClick={() => {
                onGrid(v);
              }}
            >
              {v ? <LayoutGrid /> : <List />}
            </button>
          ))}
        </div>
      </div>
      {p.notice && <div className="tip">{p.notice}</div>}
      {!list.length ? (
        <div className="card empty">
          <Trophy />
          暂无{tab ? "新曲" : "旧曲"}上榜成绩
        </div>
      ) : grid ? (
        <div style={{ overflowX: "auto" }}>
          <div
            className="bestGrid"
            key={tab}
            style={{ width: zoom * 100 + "%", touchAction: "pan-x pan-y" }}
            onTouchStart={(e) => {
              if (e.touches.length === 2) {
                const [a, b] = Array.from(e.touches);
                pinch.current = {
                  base: zoom,
                  distance: Math.hypot(
                    a.clientX - b.clientX,
                    a.clientY - b.clientY,
                  ),
                };
              }
            }}
            onTouchMove={(e) => {
              if (e.touches.length === 2 && pinch.current.distance) {
                const [a, b] = Array.from(e.touches);
                setZoom(
                  Math.max(
                    1,
                    Math.min(
                      2,
                      (pinch.current.base *
                        Math.hypot(
                          a.clientX - b.clientX,
                          a.clientY - b.clientY,
                        )) /
                        pinch.current.distance,
                    ),
                  ),
                );
              }
            }}
          >
            {list.map((s, i) => (
              <button
                className="bestItem card"
                key={scoreKey(s)}
                style={{ animationDelay: Math.min(i, 11) * 24 + "ms" }}
                onClick={() => inspect({ score: s })}
              >
                <span className="bMain">
                  <Cover id={s.id} title={s.title} />
                  <span className="trackText">
                    <small>#{String(i + 1).padStart(2, "0")}</small>
                    <b className="trackName">{s.title}</b>
                    <TrackMeta s={s} />
                  </span>
                </span>
                <span className="bStats">
                  <Grade value={s.achievement} />
                  <b>{s.achievement.toFixed(pref.digits)}%</b>
                  <strong>
                    {s.ra} <small>RA</small>
                  </strong>
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="card">
          <Table rows={list} inspect={inspect} ranked />
        </div>
      )}
    </div>
  );
}
export function Scores({
  profile: p,
  inspect,
  best,
  catalog,
  initial,
  onGrid,
}: Props & {
  best: boolean;
  catalog: Song[];
  initial: string;
  onGrid: (v: boolean) => void;
}) {
  if (best)
    return (
      <Best
        catalog={catalog}
        onGrid={onGrid}
        profile={p}
        inspect={inspect}
        initial={initial}
      />
    );
  return (
    <ScoreList
      catalog={catalog}
      profile={p}
      inspect={inspect}
      initial={initial}
    />
  );
}
function ScoreList({
  catalog,
  profile: p,
  inspect,
  initial,
}: Props & { catalog: Song[]; initial: string }) {
  const pref = usePrefs();
  const [q, search] = useState(""),
    [tab, setTab] = useState(initial === "recent" && p.recent.length ? 1 : 0),
    [page, go] = useState(0),
    [diff, filter] = useState(""),
    [sort, order] = useState(pref.sort),
    [mark, setMark] = useState(
      gradeTable.some((v) => v[1] === initial) || initial === "其他"
        ? initial
        : "",
    );
  const f = useFilters(catalog, go, p.scores);
  const { saved } = useContext(SavedContext);
  const rows = tab ? p.recent : p.scores;
  const filtered = useMemo(() => {
    const term = normalize(q);
    const matched = new Set(
      term ? searchSongs(catalog, q).map((s) => s.id) : [],
    );
    const result = rows.filter(
      (s) =>
        (!term ||
          matched.has(s.id) ||
          matchesSongId(s.id, s.type === "dx", term) ||
          normalize(s.title).includes(term)) &&
        f.score(s) &&
        (!f.v.saved || saved.includes(s.id) === (f.v.saved === "已收藏")) &&
        (!f.v.preview || canPlay(s) === (f.v.preview === "可预览")) &&
        (!diff || s.index === Number(diff)) &&
        (!mark ||
          (mark === "其他"
            ? s.achievement < 99
            : grade(s.achievement) === mark)),
    );
    if (sort === "次数升序" || sort === "次数降序") {
      const direction = sort === "次数升序" ? 1 : -1;
      return result.sort((a, b) => {
        if (a.playCount == null) return b.playCount == null ? 0 : 1;
        if (b.playCount == null) return -1;
        return direction * (a.playCount - b.playCount);
      });
    }
    return result.sort(
      sort === "Rating"
        ? byRating
        : sort === "时间"
          ? (a, b) => timeOf(b) - timeOf(a)
          : sort === "定数"
            ? (a, b) => b.ds - a.ds
            : sort === "DX 分数"
              ? (a, b) => b.dx - a.dx
              : sort === "达成率升序"
                ? (a, b) => a.achievement - b.achievement
                : (a, b) => b.achievement - a.achievement,
    );
  }, [rows, q, catalog, f, saved, diff, mark, sort]);
  const size = 15;
  const pageIdx = Math.min(
    page,
    Math.max(0, Math.ceil(filtered.length / size) - 1),
  );
  const clear = () => {
    search("");
    filter("");
    f.reset();
    setMark("");
    go(0);
    order(pref.sort);
  };
  return (
    <section className="card listPage">
      <UploadLog />
      <div className="listHeader">
        <Segments
          items={["全部成绩", ...(p.recent.length ? ["最近游玩"] : [])]}
          active={tab}
          select={(i) => {
            setTab(i);
            go(0);
          }}
        />
        <div className="scoreExport">
          <span className="muted" aria-live="polite">
            共 {fmt(filtered.length)} 条成绩
          </span>
          <button
            className="textButton"
            disabled={!filtered.length}
            aria-label={`导出全部筛选结果，共 ${filtered.length} 条成绩 CSV`}
            onClick={() => {
              const link = document.createElement("a");
              link.href = URL.createObjectURL(
                new Blob([scoreCsv(filtered)], {
                  type: "text/csv;charset=utf-8",
                }),
              );
              link.download = `Quartz-${p.source}-${tab ? "最近游玩" : "成绩"}-${filtered.length}条.csv`;
              link.click();
              setTimeout(() => URL.revokeObjectURL(link.href), 30000);
            }}
          >
            <Download size={15} />
            导出 CSV
          </button>
        </div>
      </div>
      {p.notice && <div className="tip">{p.notice}</div>}
      <div className="filters">
        <SearchInput
          label="搜索成绩"
          placeholder="搜索曲名、别名或 ID"
          value={q}
          change={(v) => {
            search(v);
            go(0);
          }}
        />
        <select
          aria-label="按难度筛选"
          value={diff}
          onChange={(e) => {
            filter(e.target.value);
            go(0);
          }}
        >
          <option value="">全部难度</option>
          {difficulties.map((x, i) => (
            <option key={x} value={i}>
              {x}
            </option>
          ))}
        </select>
        <select
          aria-label="按评级筛选"
          value={mark}
          onChange={(e) => {
            setMark(e.target.value);
            go(0);
          }}
        >
          <option value="">全部评级</option>
          {gradeTable.map(([, x]) => (
            <option key={x}>{x}</option>
          ))}
          <option value="其他">SS 以下</option>
        </select>
        <select
          aria-label="排序"
          value={sort}
          onChange={(e) => {
            order(e.target.value);
            go(0);
          }}
        >
          {scoreOrders.map((x) => (
            <option key={x} value={x}>
              {x.endsWith("升序") || x.endsWith("降序") ? x : "按" + x + "排序"}
            </option>
          ))}
        </select>
      </div>
      <More
        scores
        f={f}
        active={!!(q || diff || mark || sort !== pref.sort)}
        clear={clear}
      />
      <Table
        showPlays={sort.startsWith("次数") || !!(f.v.minPlays || f.v.maxPlays)}
        rows={filtered.slice(pageIdx * size, (pageIdx + 1) * size)}
        inspect={inspect}
        clear={clear}
      />
      <Pager
        count={filtered.length}
        size={size}
        page={pageIdx}
        onPage={(i) => {
          go(i);
          scrollTop();
        }}
      />
    </section>
  );
}
export function Library({
  catalog,
  inspect,
  profile,
}: {
  catalog: Song[];
  inspect: Inspect;
  profile: Profile;
}) {
  const [q, search] = useState(""),
    [kind, setKind] = useState(""),
    [level, setLevel] = useState(""),
    [page, go] = useState(0),
    [scopes, choose] = useState<string[]>([]);
  const f = useFilters(catalog, go);
  const clear = () => {
    search("");
    setKind("");
    setLevel("");
    choose([]);
    f.reset();
    go(0);
  };
  const has = (key: string) => scopes.includes(key);
  const { saved } = useContext(SavedContext);
  const played = useMemo(
    () => new Set(profile.scores.map(scoreKey)),
    [profile.scores],
  );
  const list = useMemo(() => {
    const list = searchSongs(catalog, q).flatMap((s) => {
      if (!f.song(s)) return [];
      if (has("liked") && !saved.includes(s.id)) return [];
      if (kind && (kind === "utage") !== s.id >= 100000) return [];
      // Keep the card, detail panel and preview on the same matching chart.
      const charts = (["dx", "standard"] as const)
        .flatMap((type) => {
          if (kind && kind !== "utage" && kind !== type) return [];
          return s.difficulties[type]
            .filter(
              (d) =>
                (!level || d.level === level) &&
                (!f.v.difficulty || d.difficulty === Number(f.v.difficulty)) &&
                f.chart(d.level_value, d.jp),
            )
            .map((d) => ({ id: s.id, type, index: d.difficulty }));
        })
        .filter(
          (c) =>
            (!has("played") || played.has(scoreKey(c))) &&
            (!has("missing") || !played.has(scoreKey(c))),
        );
      const previews = charts.filter(canPlay);
      const candidates = previews.length || has("preview") ? previews : charts;
      const selected = candidates.find((c) => c.index === 3) ?? candidates[0];
      return selected ? [{ song: s, selected }] : [];
    });
    if (f.v.sort)
      list.sort(({ song: a }, { song: b }) =>
        f.v.sort === "BPM 从高到低"
          ? b.bpm - a.bpm
          : f.v.sort === "BPM 从低到高"
            ? a.bpm - b.bpm
            : f.v.sort === "曲名 A–Z"
              ? a.title.localeCompare(b.title, "zh-CN")
              : a.id - b.id,
      );
    return list;
  }, [catalog, q, f, scopes, saved, kind, level, played]);
  const size = 18;
  const pageIdx = Math.min(
    page,
    Math.max(0, Math.ceil(list.length / size) - 1),
  );
  return (
    <section className="library">
      <div className="card">
        <div className="cardTitle">
          <h2>
            <Layers3 />
            整合曲库
          </h2>
          <span className="muted">{fmt(list.length)} 首曲目</span>
        </div>
        <div className="filters">
          <SearchInput
            value={q}
            label="搜索曲库"
            placeholder="搜索曲名、别名、曲师或 ID"
            change={(v) => {
              search(v);
              go(0);
            }}
          />
          <select
            aria-label="谱面类型"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              go(0);
            }}
          >
            <option value="">全部谱面</option>
            <option value="dx">DX</option>
            <option value="standard">标准谱</option>
            <option value="utage">宴会场</option>
          </select>
          <select
            aria-label="等级"
            value={level}
            onChange={(e) => {
              setLevel(e.target.value);
              go(0);
            }}
          >
            <option value="">全部等级</option>
            {f.options.levels.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
        <More
          f={f}
          clear={clear}
          active={!!(q || level || kind || scopes.length)}
        />
        <div className="scopes">
          {["", "preview", "played", "missing", "liked"].map((v, i) => {
            const Icon = [Music4, CirclePlay, Check, History, Heart][i];
            const selected = v ? has(v) : !scopes.length;
            return (
              <button
                key={v}
                aria-pressed={selected}
                className={selected ? "selected" : ""}
                onClick={() => {
                  choose(
                    !v
                      ? []
                      : has(v)
                        ? scopes.filter((k) => k !== v)
                        : [
                            ...scopes.filter(
                              (k) =>
                                !(
                                  (v === "played" && k === "missing") ||
                                  (v === "missing" && k === "played")
                                ),
                            ),
                            v,
                          ],
                  );
                  go(0);
                }}
              >
                <Icon size={16} />
                {["全部", "可预览", "有成绩", "无成绩", "收藏"][i]}
              </button>
            );
          })}
        </div>
        {has("missing") && (
          <div className="tip">
            仅检查当前档案中的谱面记录。只有 Best 50 时，未上榜的谱面也会显示。
          </div>
        )}
      </div>
      <div className="libraryGrid" key={pageIdx + "-" + scopes.join()}>
        {list
          .slice(pageIdx * size, (pageIdx + 1) * size)
          .map(({ song: s, selected }, i) => {
            const type = selected.type;
            return (
              <article
                className="songTile card"
                key={s.id}
                style={{ animationDelay: Math.min(i, 9) * 18 + "ms" }}
              >
                <button
                  className="songInfo"
                  onClick={() => inspect({ song: s, chart: selected })}
                >
                  <Cover id={s.id} title={s.title} />
                  <span className="trackText">
                    <b className="trackName">{s.title}</b>
                    <small>{s.artist}</small>
                    <small>
                      #{s.id}　{s.bpm} BPM
                    </small>
                  </span>
                </button>
                <SaveSong song={s} />
                <div className="songFoot">
                  <span className={"type " + type}>
                    {s.id >= 100000 ? "宴" : type === "dx" ? "DX" : "SD"}
                  </span>
                  {s.difficulties[type].map((d) => (
                    <span
                      className={
                        "lv" +
                        d.difficulty +
                        ((level ||
                          f.v.difficulty ||
                          f.v.jp ||
                          f.v.minDs ||
                          f.v.maxDs ||
                          has("played") ||
                          has("missing")) &&
                        selected.index === d.difficulty
                          ? " matchLevel"
                          : "")
                      }
                      key={d.difficulty}
                    >
                      {d.level}
                    </span>
                  ))}
                  {canPlay(selected) && (
                    <a
                      href={chartLink(selected)}
                      title="预览谱面"
                      aria-label={"预览 " + s.title}
                    >
                      <Play size={13} fill="currentColor" />
                      预览
                    </a>
                  )}
                </div>
              </article>
            );
          })}
      </div>
      {!list.length && (
        <div className="empty card">
          <Music4 />
          {has("liked") && !saved.length
            ? "点击曲目旁的爱心加入收藏"
            : "未找到相关曲目"}
          <button className="textButton" onClick={clear}>
            清除筛选
          </button>
        </div>
      )}
      <Pager
        page={pageIdx}
        onPage={(n) => {
          go(n);
          scrollTop();
        }}
        size={size}
        count={list.length}
      />
    </section>
  );
}
export function Detail({
  data,
  catalog,
  onClose,
  profile,
}: {
  data: Details;
  catalog: Song[];
  onClose: () => void;
  profile: Profile;
}) {
  const initial = data.score,
    song = data.song || catalog.find((song) => song.id === initial?.id);
  const pref = usePrefs();
  const tracks = profile.scores.filter((row) => row.id === song?.id);
  const [active, pick] = useState<PickChart | undefined>(
    () => initial ?? data.chart ?? tracks[0] ?? (song && preferred(song)),
  );
  const s =
    active && initial && scoreKey(initial) === scoreKey(active)
      ? initial
      : tracks.find(
          (row) => row.index === active?.index && row.type === active?.type,
        );
  const d =
    active &&
    song?.difficulties[active.type].find((d) => d.difficulty === active.index);
  const next = s && gradeTable.findLast(([v]) => v > s.achievement);
  return (
    <Modal
      title={initial ? "成绩详情" : "曲目详情"}
      onClose={onClose}
      variant="detailModal"
    >
      <div className="detailTop">
        <Cover
          id={initial?.id || song!.id}
          title={initial?.title || song!.title}
        />
        <div>
          <h2>{initial?.title || song!.title}</h2>
          <p>{song?.artist}</p>
          <small>
            #{song?.id || initial?.id}
            {song && "　" + song.bpm + " BPM　" + song.genre}
          </small>
        </div>
        {song && <SaveSong song={song} />}
      </div>
      {active && (
        <div className="scoreDetail" key={active.type + active.index}>
          <div>
            <span className={"level lv" + active.index}>
              {active.id >= 100000
                ? "宴会场"
                : difficulties[active.index].toUpperCase()}{" "}
              {s?.level || d?.level}
            </span>
            <span>
              {active.type === "dx" ? "DX" : "SD"} · 定数{" "}
              {(s?.ds ?? d?.level_value)?.toFixed(1)}
            </span>
          </div>
          {s ? (
            <>
              <div className="resultLine">
                <strong>{s.achievement.toFixed(pref.digits)}%</strong>
                <Grade value={s.achievement} />
              </div>
              <div className="statsLine">
                <span>
                  Rating　<b>{s.ra}</b>
                </span>
                <span>
                  DX 分数　<b>{s.dx || "—"}</b>
                </span>
                <b>
                  <Award code={s.fc} />
                  <Award code={s.fs} />
                </b>
              </div>
              {s.time && stampKind(s) !== "missing" && (
                <small>
                  <Clock3 size={14} />
                  {stampLabels[stampKind(s)]} ·{" "}
                  {new Date(s.time).toLocaleString("zh-CN")}
                </small>
              )}
              {next && active.id < 100000 && (
                <small>
                  距 {next[1]} 还差 {(next[0] - s.achievement).toFixed(4)}
                  %　·　预计 Rating {rating(s.ds, next[0])}
                </small>
              )}
            </>
          ) : (
            <p>当前档案中暂无此谱面成绩</p>
          )}
          {canPlay(active) ? (
            <PlayLink chart={active} />
          ) : (
            <small>暂未收录此难度的预览</small>
          )}
        </div>
      )}
      {d && <ChartFacts chart={d} />}
      {song &&
        (["standard", "dx"] as const).map((t) =>
          song.difficulties[t].length ? (
            <div key={t} className="chartList">
              <h3>
                {song.id >= 100000
                  ? "宴会场"
                  : t === "dx"
                    ? "DX 谱面"
                    : "标准谱面"}
              </h3>
              {song.difficulties[t].map((d) => {
                const chart = { id: song.id, type: t, index: d.difficulty };
                const record = tracks.find(
                  (row) => row.type === t && row.index === chart.index,
                );
                return (
                  <div
                    className={
                      active &&
                      t === active.type &&
                      active.index === d.difficulty
                        ? "selected"
                        : ""
                    }
                    key={d.difficulty}
                  >
                    <button onClick={() => pick(chart)}>
                      <span className={"lv" + d.difficulty}>
                        {song.id >= 100000
                          ? "宴会场"
                          : difficulties[d.difficulty]}
                      </span>
                      <span>
                        {d.level}　{d.level_value.toFixed(1)}
                      </span>
                      <span>
                        {record
                          ? record.achievement.toFixed(pref.digits) + "%"
                          : "—"}
                      </span>
                    </button>
                    {canPlay(chart) && (
                      <a
                        aria-label={
                          "预览 " + t + " " + difficulties[d.difficulty]
                        }
                        href={chartLink(chart)}
                        title="谱面预览"
                      >
                        <CirclePlay size={19} />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null,
        )}
      {active && (
        <Impressions key={"print" + scoreKey(active)} chart={active} />
      )}
      {active && <SongLog key={scoreKey(active)} chart={active} />}
      {active && canPlay(active) && <Breakdown chart={active} />}
      {song?.aliases?.length ? (
        <p>别名　{song.aliases.slice(0, 8).join("、")}</p>
      ) : null}
      {song && (
        <small>
          曲库来源　
          {[
            ...new Set(
              [...song.difficulties.dx, ...song.difficulties.standard].map(
                (d) => d.origin,
              ),
            ),
          ].join(" / ")}
        </small>
      )}
    </Modal>
  );
}
