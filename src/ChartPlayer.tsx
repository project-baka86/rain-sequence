import { lazy, Suspense } from "react";
const Scope = lazy(() => import("./Scope"));
import { useEffect, useState } from "react";
import {
  ExternalLink,
  Play,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Music2,
} from "lucide-react";
import type { Song, ChartType } from "../shared/model";
import { difficulties } from "../shared/model";
import { Cover } from "./ui";
import index from "./preview-index.json";
const directory: Record<number, number[]> = index;
const site = "https://raincore1115.github.io/Maimai-Chart-Preview/";
export type PickChart = { id: number; type: ChartType; index: number };
export const canPlay = (s: PickChart) =>
  s.id > 0 &&
  (s.id < 10000 || (s.id >= 100000 && s.type === "dx")) &&
  !!directory[s.id < 10000 && s.type === "dx" ? s.id + 10000 : s.id]?.includes(
    s.index,
  );
export function available(song: Song) {
  return (["dx", "standard"] as const)
    .flatMap((type) =>
      song.difficulties[type].map((c) => ({
        id: song.id,
        type,
        index: c.difficulty,
      })),
    )
    .filter(canPlay);
}
export function preferred(song: Song) {
  const list = available(song);
  return list.find((c) => c.index === 3) ?? list.at(-1);
}
const kind = (s: PickChart) => (s.id >= 100000 ? "utage" : s.type);
export const params = (s: PickChart) =>
  new URLSearchParams({
    song: String(s.id),
    kind: kind(s),
    diff: String(s.index + 2),
  }).toString();
export const chartLink = (s: PickChart) => "#preview?" + params(s);
export function target(search: string): PickChart | null {
  const url = new URLSearchParams(search);
  const type = url.get("kind");
  if (type !== "dx" && type !== "standard" && type !== "utage") return null;
  const value: PickChart = {
    id: Number(url.get("song")),
    type: type === "standard" ? "standard" : "dx",
    index: Number(url.get("diff")) - 2,
  };
  if (!Number.isInteger(value.id) || kind(value) !== type || !canPlay(value))
    return null;
  return value;
}
export function PlayLink({
  chart,
  label = "谱面预览",
}: {
  chart: PickChart;
  label?: string;
}) {
  if (!canPlay(chart)) return null;
  return (
    <a href={chartLink(chart)} className="playLink">
      <Play size={15} fill="currentColor" />
      {label}
    </a>
  );
}
import type { Jump } from "./Scope";
import type { DensitySource } from "../shared/research";
import { Research, Report, NoAnalysis } from "./Analysis";
import { readAnalysis, type Analysis } from "./raincore";
export function Breakdown({
  chart,
  jump,
}: {
  chart: PickChart;
  jump?: (beat: number) => void;
}) {
  const [analysis, set] = useState<Analysis | null>();
  const [attempt, retry] = useState(0);
  const key = [chart.id, kind(chart), chart.index + 2].join("_");
  useEffect(() => {
    const controller = new AbortController();
    set(undefined);
    fetch(site + "data/analysis/" + key + ".json", {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
      referrerPolicy: "no-referrer",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!controller.signal.aborted) set(readAnalysis(data?.configAnalysis));
      })
      .catch(() => {
        if (!controller.signal.aborted) set(null);
      });
    return () => controller.abort();
  }, [key, attempt]);
  if (analysis === undefined)
    return (
      <div className="reportStatus" role="status">
        <LoaderCircle size={16} className="spin" />
        正在读取 RainCore 谱面分析…
      </div>
    );
  if (!analysis) return <NoAnalysis retry={() => retry(attempt + 1)} />;
  return <Report jump={jump} key={key} a={analysis} />;
}

export function ChartPlayer({
  catalog,
  search,
  find,
}: {
  catalog: Song[];
  search: string;
  find: () => void;
}) {
  const [jump, locate] = useState<Jump & { url: string }>();
  const [research, analyze] = useState<{
    url: string;
    source: DensitySource;
  }>();
  const [wide, expand] = useState(false);
  const chart = search ? target(search) : target("song=1516&kind=dx&diff=5");
  const song = catalog.find((s) => s.id === chart?.id);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]"))
        expand(false);
    };
    window.addEventListener("keydown", esc);
    if (wide) document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", esc);
    };
  }, [wide]);
  if (!catalog.length)
    return (
      <div className="empty" role="status">
        <LoaderCircle className="spin" />
        正在加载曲库…
      </div>
    );
  if (!chart || !song)
    return (
      <section className="card empty">
        <Music2 />
        该曲目暂未收录可预览的谱面
        <button className="primary" onClick={find}>
          选择其他曲目
        </button>
      </section>
    );
  const url = site + "?" + params(chart);
  const file = chart.id + (chart.type === "dx" && chart.id < 10000 ? 10000 : 0);
  const current = song.difficulties[chart.type].find(
    (d) => d.difficulty === chart.index,
  );
  const variants = available(song);
  return (
    <section className={"playerPanel titaniumDeck" + (wide ? " theater" : "")}>
      <div className="stage">
        <Suspense
          fallback={<div className="stageEmpty">加载落雪谱面引擎…</div>}
        >
          <Scope
            key={url}
            jump={jump?.url === url ? jump : undefined}
            file={file}
            onResearch={(source) => analyze({ url, source })}
            diff={chart.index + 2}
            levels={variants
              .filter((v) => v.type === chart.type)
              .map((v) => ({
                diff: v.index + 2,
                name:
                  difficulties[v.index] +
                  " " +
                  (song.difficulties[chart.type].find(
                    (c) => c.difficulty === v.index,
                  )?.level ?? ""),
              }))}
            expandControl={
              <button
                title={wide ? "退出大屏" : "大屏模式"}
                className="iconBtn expandDeck"
                aria-label={wide ? "退出大屏" : "大屏模式"}
                onClick={() => expand(!wide)}
              >
                {wide ? <Minimize2 /> : <Maximize2 />}
              </button>
            }
          />
        </Suspense>
      </div>
      <div className="trackControls">
        <div className="deckSong">
          <Cover id={song.id} title={song.title} />
          <div>
            <h2>{song.title}</h2>
            <small>{song.artist}</small>
          </div>
        </div>
        <div className="deckFigures">
          {["BPM", "定数", "等级"].map((n, i) => (
            <span key={n}>
              {n}
              <b className="numeric">
                {[song.bpm, current?.level_value.toFixed(1), current?.level][i]}
              </b>
            </span>
          ))}
        </div>
        {(["standard", "dx"] as const).map(
          (type) =>
            variants.some((v) => v.type === type) && (
              <div className="variant" key={type}>
                <b>
                  {chart.id >= 100000
                    ? "宴会场"
                    : type === "dx"
                      ? "DX 谱面"
                      : "标准谱面"}
                </b>
                <div>
                  {variants
                    .filter((c) => c.type === type)
                    .map((c) => (
                      <a
                        key={c.index}
                        className={"lv" + c.index}
                        href={chartLink(c)}
                        aria-current={
                          type === chart.type && c.index === chart.index
                            ? "true"
                            : undefined
                        }
                      >
                        <small>
                          {chart.id >= 100000 ? "宴" : difficulties[c.index]}
                        </small>
                        {
                          song.difficulties[type].find(
                            (d) => d.difficulty === c.index,
                          )?.level
                        }
                      </a>
                    ))}
                </div>
              </div>
            ),
        )}
        <Breakdown
          jump={(beat) => {
            locate({ url, beat });
            document
              .querySelector(".stage")
              ?.scrollIntoView({ block: "center" });
          }}
          key={url}
          chart={chart}
        />
        {research?.url === url && (
          <Research
            key={"research:" + url}
            chartKey={params(chart)}
            source={research.source}
            jump={(from, to) => {
              locate({ url, range: [from, to] });
              document
                .querySelector(".stage")
                ?.scrollIntoView({ block: "center" });
            }}
          />
        )}
        <div className="deckLinks">
          <a
            href="https://github.com/Lxns-Network/maimai-prober-frontend"
            target="_blank"
            rel="noreferrer"
          >
            落雪谱面引擎 <ExternalLink size={14} />
          </a>
          <a href={url} target="_blank" rel="noreferrer">
            RainCore 播放器 <ExternalLink size={14} />
          </a>
        </div>
        <a
          className="attribution"
          href="/lxns-engine-LICENSE.txt"
          target="_blank"
          rel="noreferrer"
        >
          © 2026 Lxns-Network · MIT
        </a>
        <br />
        <a
          className="attribution"
          target="_blank"
          rel="noreferrer"
          href="https://github.com/RainCore1115/Maimai-Chart-Preview"
        >
          RainCore1115 / Maimai-Chart-Preview
        </a>
      </div>
    </section>
  );
}
