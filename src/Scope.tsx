import "./drills.css";
import "./duo.css";
import type { DensitySource } from "../shared/research";
export type Jump = { beat: number } | { range: [number, number] };
import { usePrefs, rates, mirrors, mirrorNames } from "./preferences";
import { memo, useLayoutEffect, useEffect, useRef, useState } from "react";
import {
  Columns2,
  Bookmark,
  Repeat2,
  ChevronDown,
  Pencil,
  Trash2,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  LoaderCircle,
  RotateCw,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { timeline } from "./timeline";
import { MainRenderer } from "../vendor/maimai-chart-engine/src";
import { reduced } from "./ui";
type Track = ReturnType<typeof timeline>;
// Subtracting two valid tenth-second endpoints can round below 0.1.
function validRange(a: number, b: number, duration: number) {
  return (
    Number.isFinite(a) &&
    Number.isFinite(b) &&
    a >= 0 &&
    b <= duration &&
    b - a >= 0.1 - 1e-8
  );
}
function precise(n: number) {
  const ticks = Math.round(n * 100);
  return seconds(ticks / 100) + "." + String(ticks % 100).padStart(2, "0");
}
const seconds = (n: number) =>
  Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
type Mirror = "none" | "horizontal" | "vertical" | "rotate180";
const DensityBars = memo(function DensityBars({
  track,
  index,
  high,
}: {
  track: Track;
  index: number;
  high: number;
}) {
  return track.density.map((n, i) => (
    <i
      key={i}
      data-index={i}
      aria-current={i === index ? "true" : undefined}
      className={i < index ? "past" : ""}
      style={{
        height: Math.max(5, (n / Math.max(1, high)) * 100) + "%",
        background: n
          ? "color-mix(in srgb, var(--accent) " +
            Math.round(100 - (72 * n) / high) +
            "%, #ef6580)"
          : "var(--muted)",
      }}
    />
  ));
});
function ChartSurface({
  track,
  second = false,
  time,
  speed,
  playing,
  rate,
  mirror,
  fx,
  stats,
}: {
  track: Track;
  second?: boolean;
  time: number;
  speed: number;
  playing: boolean;
  rate: number;
  mirror: Mirror;
  fx: boolean;
  stats: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<MainRenderer | null>(null);
  const cursor = useRef(time);
  useLayoutEffect(() => {
    const node = canvas.current!;
    const draw = new MainRenderer(node, {
      showStatistics: stats,
      sensorImagePath:
        'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>',
    });
    renderer.current = draw;
    draw.setSlideRotation(true);
    draw.setJudgmentLineDesign("simple");
    const resize = () => {
      const parent = node.parentElement!;
      const side = Math.min(parent.clientWidth, parent.clientHeight);
      if (side < 1) return;
      draw.resizeToSize(side, Math.min(2.5, devicePixelRatio || 1));
      draw.renderFrame(track.chart, track.beat(cursor.current), 4);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(node.parentElement!);
    resize();
    return () => {
      observer.disconnect();
      renderer.current = null;
    };
  }, [track, stats]);
  useLayoutEffect(() => {
    const r = renderer.current!;
    r.setHiSpeed(speed);
    r.setIsPlaying(playing);
    r.setPlaybackSpeed(rate);
    r.setMirrorMode(mirror);
    r.setShowHitEffect(fx);
    r.setShowFireworks(fx);
  }, [playing, rate, speed, mirror, fx, stats, track]);
  useLayoutEffect(() => {
    cursor.current = time;
    renderer.current?.renderFrame(track.chart, track.beat(time), 4);
  }, [track, time, speed, playing, rate, mirror, fx, stats]);
  return (
    <canvas
      aria-label={second ? "对照谱面预览" : "落雪谱面预览"}
      data-diff={track.chart.difficulty}
      ref={canvas}
    />
  );
}
export default function Scope({
  file,
  onResearch,
  diff,
  levels,
  expandControl,
  jump,
}: {
  file: number;
  onResearch: (source: DensitySource) => void;
  expandControl: React.ReactNode;
  jump?: Jump;
  diff: number;
  levels: { diff: number; name: string }[];
}) {
  const [loaded, set] = useState<{ track: Track; raw: string }>(),
    [second, compare] = useState<{ diff: number; track?: Track }>(),
    [error, fail] = useState(""),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    const timeout = AbortSignal.timeout(15000);
    fetch(
      "https://raincore1115.github.io/Maimai-Chart-Preview/data/simai/" +
        file +
        ".txt",
      {
        signal: AbortSignal.any([c.signal, timeout]),
        referrerPolicy: "no-referrer",
        cache: attempt ? "reload" : "force-cache",
      },
    )
      .then((r) => {
        if (!r.ok) throw Error();
        return r.text();
      })
      .then((v) => {
        if (c.signal.aborted) return;
        const track = timeline(v, diff);
        set({ track, raw: v });
        onResearch(track.source);
      })
      .catch(() => {
        if (!c.signal.aborted)
          fail(
            timeout.aborted
              ? "谱面加载超时，请检查网络后重试"
              : "暂时无法读取这张谱面",
          );
      });
    return () => c.abort();
  }, [file, diff, attempt]);
  if (!loaded)
    return (
      <div className="empty stageEmpty" role="status">
        {error ? (
          <>
            {error}
            <button
              className="primary"
              onClick={() => {
                fail("");
                retry(attempt + 1);
              }}
            >
              <RotateCw size={16} />
              重试
            </button>
          </>
        ) : (
          <>
            <LoaderCircle className="spin" />
            加载谱面
          </>
        )}
      </div>
    );
  return (
    <>
      {levels.length > 1 && (
        <div className="duoPicker">
          <label>
            <span>
              <Columns2 size={16} />
              双谱对照
            </span>
            <select
              aria-label="对照难度"
              value={second?.diff ?? 0}
              onChange={(e) => {
                const other = +e.target.value;
                if (!other) return compare(undefined);
                // Same chart family and recording. Parse once per selection, never start a second audio clock.
                try {
                  compare({ diff: other, track: timeline(loaded.raw, other) });
                } catch {
                  compare({ diff: other });
                }
              }}
            >
              <option value={0}>关闭</option>
              {levels
                .filter((x) => x.diff !== diff)
                .map((x) => (
                  <option value={x.diff} key={x.diff}>
                    {x.name}
                  </option>
                ))}
            </select>
          </label>
          {second && !second.track && (
            <p role="alert">对照难度缺少有效谱面，主谱仍可播放。</p>
          )}
          {second?.track && (
            <small>共用主谱进度与倍速，节奏条及练习标注以主谱为准。</small>
          )}
        </div>
      )}
      <Deck
        jump={jump}
        expandControl={expandControl}
        track={loaded.track}
        id={file}
        alternate={second?.track}
        names={levels}
      />
    </>
  );
}
function Deck({
  alternate,
  names,
  track,
  id,
  expandControl,
  jump,
}: {
  track: Track;
  alternate?: Track;
  names: { diff: number; name: string }[];
  id: number;
  expandControl: React.ReactNode;
  jump?: Jump;
}) {
  const pref = usePrefs();
  const [mirror, flip] = useState<Mirror>(pref.mirror as Mirror),
    [fx, effects] = useState(() => pref.fx && !reduced()),
    [stats, show] = useState(pref.stats);
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, run] = useState(false),
    [time, stamp] = useState(0),
    [mute, silence] = useState(pref.mute),
    [failed, offline] = useState(false),
    [speed, flow] = useState(pref.speed),
    [rate, pace] = useState(pref.rate);
  const now = useRef(0);
  const [a, start] = useState(0),
    [b, end] = useState(track.duration),
    [looping, repeat] = useState(false),
    [measure, bar] = useState(1);
  const key = "practice:v2:" + id + ":" + track.chart.difficulty;
  const legacy = "practice:" + (id % 10000) + ":" + track.chart.difficulty;
  const panel = useRef<HTMLDetailsElement>(null);
  type Mark = { a: number; b: number; note: string; rate?: number };
  const [marks, save] = useState<Mark[]>(() => {
    try {
      const rows: unknown = JSON.parse(
        localStorage.getItem(key) ?? localStorage.getItem(legacy) ?? "[]",
      );
      return Array.isArray(rows)
        ? rows
            .filter(
              (m) =>
                m &&
                validRange(m.a, m.b, track.duration) &&
                typeof m.note === "string",
            )
            .map((m) => ({
              ...m,
              rate: rates.includes(m.rate) ? m.rate : undefined,
            }))
        : [];
    } catch {
      return [];
    }
  });
  const [removed, setRemoved] = useState<{ mark: Mark; index: number }[]>([]);
  const lastRemoved = removed.at(-1);
  const [editing, edit] = useState<{ index: number; mark: Mark } | null>(null);
  const [message, tell] = useState("");
  function update(rows: Mark[]) {
    try {
      localStorage.setItem(key, JSON.stringify(rows));
      save(rows);
      edit(null);
      return true;
    } catch {
      tell("无法保存，请检查浏览器存储空间与权限。");
      return false;
    }
  }
  function adjust(point: "A" | "B", n: number) {
    if (
      !validRange(point === "A" ? n : a, point === "B" ? n : b, track.duration)
    ) {
      tell("区间应在歌曲内，且 B 至少比 A 晚 0.1 秒。");
      return;
    }
    tell("");
    if (point === "A") start(n);
    else end(n);
    run(false);
    seek(n);
  }
  function segment(from: number, to: number) {
    tell("");
    const exact = validRange(from, to, track.duration);
    const x = exact ? from : Math.max(0, Math.min(track.duration - 0.2, from));
    start(x);
    end(exact ? to : Math.min(track.duration, Math.max(x + 0.2, to)));
    repeat(true);
    seek(x);
  }
  useEffect(() => {
    if (jump && "range" in jump) {
      if (panel.current) panel.current.open = true;
      segment(...jump.range);
      run(false);
    } else if (jump && Number.isFinite(jump.beat)) {
      if (panel.current) panel.current.open = true;
      const at = track.secondsAt(jump.beat);
      segment(at - 2, at + 5);
      run(false);
    }
  }, [jump]);
  function seek(v: number) {
    if (!Number.isFinite(v)) return;
    const n = Math.min(track.duration, Math.max(0, v));
    now.current = n;
    stamp(n);
    if (audio.current && !failed) audio.current.currentTime = n;
  }

  useEffect(() => {
    if (!playing) return;
    if (looping && (now.current < a || now.current >= b)) seek(a);
    const sound = audio.current!;
    let last = performance.now(),
      frame = 0,
      live = true;
    if (!failed) {
      sound.playbackRate = rate;
      sound.currentTime = now.current;
      sound.play().catch(() => {
        if (live) offline(true);
      });
    }
    const loop = (t: number) => {
      const n =
        !failed && !sound.ended
          ? sound.currentTime
          : now.current + ((t - last) * rate) / 1000;
      last = t;
      if (looping && (n >= b || n < a - 0.002)) {
        const ended = sound.ended;
        seek(a);
        if (ended && !failed && a < sound.duration)
          sound.play().catch(() => {
            if (live) offline(true);
          });
        frame = requestAnimationFrame(loop);
        return;
      }
      now.current = Math.min(track.duration, n);
      stamp(now.current);
      if (n >= track.duration) run(false);
      else frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      live = false;
      cancelAnimationFrame(frame);
      sound.pause();
    };
  }, [playing, failed, rate, track, looping, a, b]);
  // Beat 4 starts measure 1. The engine's final boundary is the end of playback.
  const lastMeasure = track.chart.measures - 1;
  const currentMeasure = Math.max(
    0,
    Math.min(lastMeasure, Math.floor(track.beat(time) / 4 + 1e-8)),
  );
  function jumpMeasure(target: number) {
    if (!Number.isInteger(target) || target < 1 || target > lastMeasure) {
      tell("请输入 1 到 " + lastMeasure + " 之间的整数小节。");
      return;
    }
    tell("");
    bar(target);
    repeat(false);
    seek(track.secondsAt(target * 4));
  }
  const high = Math.max(...track.density);
  const span = track.duration / track.density.length;
  const index = Math.min(track.density.length - 1, Math.floor(time / span));
  const peakIndex = track.density.indexOf(high);
  const peakTime = (peakIndex + 0.5) * span;
  const [showTempo, setTempo] = useState(true);
  const [beforePractice, remember] = useState<{
    a: number;
    b: number;
    rate: number;
    looping: boolean;
    time: number;
    playing: boolean;
  }>();
  const bpm = +track.bpmAt(time).toFixed(2);
  const line = track.tempo;
  function togglePractice() {
    if (beforePractice) {
      const state = beforePractice;
      remember(undefined);
      pace(state.rate);
      start(state.a);
      end(state.b);
      repeat(state.looping);
      seek(state.time);
      run(state.playing);
    } else {
      remember({ a, b, rate, looping, time, playing });
      segment(peakTime - 3, peakTime + 5);
      pace(Math.min(rate, 0.75));
      run(true);
    }
  }

  return (
    <>
      <div className={"disc lxStage" + (alternate ? " duoStage" : "")}>
        <audio
          ref={audio}
          preload="none"
          muted={mute}
          src={"https://assets2.lxns.net/maimai/music/" + (id % 10000) + ".mp3"}
          onError={() => offline(true)}
        />
        {(alternate ? [track, alternate] : [track]).map((chart, i) => (
          <div className="duoSurface" key={chart.chart.difficulty}>
            {alternate && (
              <span>
                {i ? "对照" : "主谱"} ·{" "}
                {names.find((x) => x.diff === chart.chart.difficulty)?.name}
              </span>
            )}
            <div className="duoScreen">
              <ChartSurface
                track={chart}
                second={i === 1}
                time={time}
                speed={speed}
                playing={playing}
                rate={rate}
                mirror={mirror}
                stats={stats}
                fx={fx}
              />
              {i === 1 && time >= chart.duration && <small>对照谱已结束</small>}
            </div>
          </div>
        ))}
      </div>
      <div className="transport">
        <div
          className="rhythmReadout"
          title={
            "每格约 " + span.toFixed(2) + " 秒，按原速统计音符起点，长押尾不计"
          }
        >
          <strong>
            音符密度 · {(track.density[index] / span).toFixed(1)} 个/秒
          </strong>
          <button
            disabled={!high}
            aria-label="跳到密度峰值"
            title={"峰值 " + (high / span).toFixed(1) + " 个/秒"}
            onClick={() => {
              repeat(false);
              seek(peakTime);
            }}
          >
            峰值 {seconds(peakTime)} ↗
          </button>
        </div>
        <div className="tempoTools">
          {line.path ? (
            <button
              className="tempoLabel"
              aria-label="显示 BPM 曲线"
              title={"原谱 BPM " + line.min + "–" + line.max}
              aria-pressed={showTempo}
              onClick={() => setTempo(!showTempo)}
            >
              <span aria-hidden="true" />
              BPM {bpm}
            </button>
          ) : (
            <span className="tempoLabel">BPM {bpm}</span>
          )}
          <button
            className="peakMode"
            disabled={!high}
            aria-pressed={!!beforePractice}
            onClick={togglePractice}
          >
            {beforePractice
              ? "还原练习前状态"
              : "最密段慢练 · " + Math.min(rate, 0.75) + "×"}
          </button>
        </div>
        <div className="scrub rhythmBars">
          {looping && (
            <span
              className="loopBand"
              aria-hidden="true"
              style={{
                left: (100 * a) / track.duration + "%",
                right: 100 * (1 - b / track.duration) + "%",
              }}
            />
          )}
          <DensityBars track={track} index={index} high={high} />
          {line.path && showTempo && (
            <svg
              className="tempoCurve"
              viewBox="0 0 1000 46"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path d={line.path} vectorEffect="non-scaling-stroke" />
            </svg>
          )}
          <b style={{ left: (100 * time) / track.duration + "%" }} />
          <input
            aria-label="播放进度"
            aria-valuetext={
              seconds(time) +
              "，当前密度 " +
              (track.density[index] / span).toFixed(1) +
              " 个每秒"
            }
            type="range"
            min={0}
            max={track.duration}
            step=".01"
            value={time}
            onChange={(e) => {
              const x = +e.target.value;
              if (x < a || x >= b) repeat(false);
              seek(x);
            }}
          />
        </div>
        <div className="rhythmScale" aria-hidden="true">
          {[0, 0.25, 0.5, 0.75, 1].map((x) => (
            <span key={x}>{seconds(x * track.duration)}</span>
          ))}
        </div>
        <div className="deckRow">
          <time>
            {seconds(time)} / {seconds(track.duration)}
          </time>
          <button
            aria-label="回到开头"
            onClick={() => {
              repeat(false);
              seek(0);
            }}
          >
            <RotateCcw size={17} />
          </button>
          <button
            aria-label="后退五秒"
            onClick={() => seek(looping ? Math.max(a, time - 5) : time - 5)}
          >
            <SkipBack size={19} />
          </button>
          <button
            className="primary"
            aria-label={playing ? "暂停" : "播放"}
            onClick={() => {
              if (time >= track.duration) seek(0);
              run(!playing);
            }}
          >
            {playing ? (
              <Pause fill="currentColor" />
            ) : (
              <Play fill="currentColor" />
            )}
          </button>
          <button
            aria-label="前进五秒"
            onClick={() => seek(looping ? Math.min(b, time + 5) : time + 5)}
          >
            <SkipForward size={19} />
          </button>
          <button
            aria-label={mute ? "开启声音" : "静音"}
            disabled={failed}
            onClick={() => silence(!mute)}
          >
            {failed || mute ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <select
            aria-label="播放速度"
            value={rate}
            onChange={(e) => pace(+e.target.value)}
          >
            {rates.map((r) => (
              <option key={r} value={r}>
                {r}×
              </option>
            ))}
          </select>
        </div>
        <label className="flow">
          流速
          <input
            aria-label="流速"
            type="range"
            min={3}
            max={9}
            step=".5"
            value={speed}
            onChange={(e) => flow(+e.target.value)}
          />
          <b>{speed.toFixed(1)}</b>
          {failed && " · 音源不可用，静音预览"}
        </label>
        <div className="lxOptions">
          <label>
            镜像
            <select
              aria-label="镜像"
              value={mirror}
              onChange={(e) => flip(e.target.value as Mirror)}
            >
              {mirrors.map((v, i) => (
                <option key={v} value={v}>
                  {mirrorNames[i]}
                </option>
              ))}
            </select>
          </label>
          <button
            aria-label="统计信息"
            aria-pressed={stats}
            onClick={() => show(!stats)}
          >
            统计信息
          </button>
          <button
            aria-label="打击特效"
            aria-pressed={fx}
            onClick={() => effects(!fx)}
          >
            打击特效
          </button>
          {expandControl}
        </div>
        <div className="drills">
          <details ref={panel}>
            <summary>
              <Repeat2 size={17} /> 分段练习{" "}
              <span>
                {looping ? "循环中 · " : ""}
                {(b - a).toFixed(2)} 秒
              </span>
              <ChevronDown size={16} />
            </summary>
            <div className="drillBody">
              <div className="drillDuo">
                {(["A", "B"] as const).map((point) => {
                  const t = point === "A" ? a : b;
                  return (
                    <div className="drillPoint" key={point}>
                      <button
                        onClick={() => {
                          run(false);
                          seek(t);
                        }}
                        aria-label={"定位到 " + point}
                      >
                        <strong>{point}</strong> {precise(t)}
                      </button>
                      <div>
                        <button
                          aria-label={point + " 提前 0.1 秒"}
                          onClick={() => adjust(point, Math.max(0, t - 0.1))}
                        >
                          −
                        </button>
                        <button onClick={() => adjust(point, time)}>
                          设为 {point}
                        </button>
                        <button
                          aria-label={point + " 延后 0.1 秒"}
                          onClick={() =>
                            adjust(point, Math.min(track.duration, t + 0.1))
                          }
                        >
                          ＋
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="drillFrames">
                <button
                  disabled={time <= (looping ? a : 0)}
                  onClick={() => {
                    run(false);
                    seek(Math.max(looping ? a : 0, time - 1 / 60));
                  }}
                >
                  −1 帧
                </button>
                <time>{precise(time)}</time>
                <button
                  disabled={time >= (looping ? b : track.duration)}
                  onClick={() => {
                    run(false);
                    seek(Math.min(looping ? b : track.duration, time + 1 / 60));
                  }}
                >
                  +1 帧
                </button>
              </div>
              <div className="drillDuo">
                <button
                  aria-pressed={looping}
                  onClick={() => {
                    if (!looping) seek(a);
                    repeat(!looping);
                  }}
                >
                  AB 循环
                </button>
                <button
                  onClick={() => {
                    segment(peakTime - 3, peakTime + 5);
                  }}
                >
                  循环最密段
                </button>
              </div>
              <div className="drillFrames drillMeasures">
                <button
                  disabled={currentMeasure <= 1}
                  onClick={() => jumpMeasure(currentMeasure - 1)}
                >
                  上一小节
                </button>
                <span>
                  {currentMeasure || "前奏"} / {lastMeasure}
                </span>
                <button
                  disabled={currentMeasure >= lastMeasure}
                  onClick={() => jumpMeasure(currentMeasure + 1)}
                >
                  下一小节
                </button>
              </div>
              <div className="drillJump">
                <input
                  aria-label="目标小节"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max={lastMeasure}
                  value={measure || ""}
                  onChange={(e) => bar(+e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      jumpMeasure(measure);
                    }
                  }}
                />
                <button onClick={() => jumpMeasure(measure)}>跳至小节</button>
                <button
                  disabled={editing !== null}
                  onClick={() => {
                    edit({ index: -1, mark: { a, b, note: "" } });
                    tell("");
                  }}
                >
                  <Bookmark size={14} />
                  收藏区间
                </button>
              </div>
              {editing !== null && (
                <form
                  className="drillEdit"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const { index, mark: edited } = editing;
                    const mark = {
                      ...edited,
                      note: edited.note.trim() || "分段练习",
                    };
                    if (
                      update(
                        index < 0
                          ? [...marks, mark]
                          : marks.map((m, i) => (i === index ? mark : m)),
                      )
                    )
                      tell("已保存到此浏览器。");
                  }}
                >
                  <label>
                    {editing.index < 0 ? "新建练习区间" : "编辑区间备注"} ·{" "}
                    {precise(editing.mark.a)} – {precise(editing.mark.b)}
                    <input
                      autoFocus
                      placeholder="左手起拍，右手接星星…"
                      value={editing.mark.note}
                      maxLength={120}
                      onChange={(e) =>
                        edit({
                          ...editing,
                          mark: { ...editing.mark, note: e.target.value },
                        })
                      }
                      aria-label="练习备注"
                    />
                  </label>
                  <label className="drillRate">
                    收藏倍速
                    <select
                      value={editing.mark.rate ?? ""}
                      onChange={(e) =>
                        edit({
                          ...editing,
                          mark: {
                            ...editing.mark,
                            rate: Number(e.target.value) || undefined,
                          },
                        })
                      }
                    >
                      <option value="">沿用播放器</option>
                      {rates.map((r) => (
                        <option key={r} value={r}>
                          {r}×{r === rate ? "（当前）" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="drillDuo">
                    <button type="button" onClick={() => edit(null)}>
                      取消
                    </button>
                    <button type="submit">保存备注</button>
                  </div>
                </form>
              )}
              {message && <p role="status">{message}</p>}
              {lastRemoved && (
                <button
                  disabled={editing !== null}
                  onClick={() => {
                    const restored = marks.slice();
                    restored.splice(lastRemoved.index, 0, lastRemoved.mark);
                    if (update(restored)) {
                      setRemoved(removed.slice(0, -1));
                      tell("已恢复收藏。");
                    }
                  }}
                >
                  撤销移除（{removed.length}）
                </button>
              )}
              {marks.length > 0 && <strong>本机收藏 · {marks.length}</strong>}
              {marks.map((m, i) => (
                <div className="drillMark" key={i}>
                  <button
                    onClick={() => {
                      if (m.rate !== undefined) pace(m.rate);
                      segment(m.a, m.b);
                    }}
                  >
                    <b>{m.note || "分段练习"}</b>
                    <time>
                      {precise(m.a)} – {precise(m.b)}
                      {m.rate !== undefined && " · " + m.rate + "×"}
                    </time>
                  </button>
                  <button
                    aria-label="编辑备注"
                    disabled={editing !== null}
                    onClick={() => {
                      edit({ index: i, mark: m });
                      tell("");
                    }}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    aria-label="移除区间"
                    disabled={editing !== null}
                    onClick={() => {
                      if (update(marks.filter((_, j) => i !== j))) {
                        setRemoved([...removed, { mark: m, index: i }]);
                        tell("已移除收藏，刷新或切换主谱前可撤销。");
                      }
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
              <small>
                点时间定位，± 微调 0.1 秒。逐帧步进为 1/60
                秒。拖动到区间外会退出循环。
              </small>
            </div>
          </details>
        </div>
      </div>
    </>
  );
}
