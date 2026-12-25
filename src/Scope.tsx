import { usePrefs, rates, mirrors, mirrorNames } from "./preferences";
import { useLayoutEffect, useEffect, useRef, useState } from "react";
import {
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
const seconds = (n: number) =>
  Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
type Mirror = "none" | "horizontal" | "vertical" | "rotate180";
function ChartSurface({
  track,
  time,
  speed,
  playing,
  rate,
  mirror,
  fx,
  stats,
}: {
  track: Track;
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
  return <canvas aria-label="落雪谱面预览" ref={canvas} />;
}
export default function Scope({
  file,
  diff,
  expandControl,
  jump,
}: {
  file: number;
  expandControl: React.ReactNode;
  jump?: { beat: number };
  diff: number;
}) {
  const [track, set] = useState<Track>(),
    [error, fail] = useState(""),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    fetch(
      "https://raincore1115.github.io/Maimai-Chart-Preview/data/simai/" +
        file +
        ".txt",
      { signal: c.signal, referrerPolicy: "no-referrer", cache: "force-cache" },
    )
      .then((r) => {
        if (!r.ok) throw Error();
        return r.text();
      })
      .then((v) => {
        if (!c.signal.aborted) set(timeline(v, diff));
      })
      .catch(() => {
        if (!c.signal.aborted) fail("暂时无法读取这张谱面");
      });
    return () => c.abort();
  }, [file, diff, attempt]);
  if (!track)
    return (
      <div className="empty stageEmpty">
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
    <Deck
      jump={jump}
      expandControl={expandControl}
      track={track}
      id={file % 10000}
    />
  );
}
function Deck({
  track,
  id,
  expandControl,
  jump,
}: {
  track: Track;
  id: number;
  expandControl: React.ReactNode;
  jump?: { beat: number };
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
  const key = "practice:" + id + ":" + track.chart.difficulty;
  type Mark = { a: number; b: number; note: string };
  const [marks, save] = useState<Mark[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || "[]");
    } catch {
      return [];
    }
  });
  function update(v: Mark[]) {
    localStorage.setItem(key, JSON.stringify(v));
    save(v);
  }
  function segment(from: number, to: number) {
    const x = Math.max(0, Math.min(track.duration - 0.2, from));
    start(x);
    end(Math.min(track.duration, Math.max(x + 0.2, to)));
    repeat(true);
    seek(x);
  }
  useEffect(() => {
    if (jump && Number.isFinite(jump.beat)) {
      const at = track.secondsAt(jump.beat);
      segment(at - 2, at + 5);
      run(false);
    }
  }, [jump]);
  function seek(v: number) {
    const n = Math.min(track.duration, Math.max(0, v));
    now.current = n;
    stamp(n);
    if (audio.current && !failed) audio.current.currentTime = n;
  }

  useEffect(() => {
    if (!playing) return;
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
      if (looping && n >= b) {
        seek(a);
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
  const high = Math.max(...track.density);
  return (
    <>
      <div className="disc lxStage">
        <audio
          ref={audio}
          preload="none"
          muted={mute}
          src={"https://assets2.lxns.net/maimai/music/" + id + ".mp3"}
          onError={() => offline(true)}
        />
        <ChartSurface
          track={track}
          time={time}
          speed={speed}
          playing={playing}
          rate={rate}
          mirror={mirror}
          stats={stats}
          fx={fx}
        />
      </div>
      <div className="transport">
        <div className="scrub">
          {track.density.map((n, i) => (
            <i
              key={i}
              style={{
                height: Math.max(10, (n / high) * 100) + "%",
                background:
                  i < (100 * time) / track.duration
                    ? "var(--accent)"
                    : "var(--muted)",
              }}
            />
          ))}
          <b style={{ left: (100 * time) / track.duration + "%" }} />
          <input
            aria-label="播放进度"
            type="range"
            min={0}
            max={track.duration}
            step=".01"
            value={time}
            onChange={(e) => seek(+e.target.value)}
          />
        </div>
        <div className="deckRow">
          <time>
            {seconds(time)} / {seconds(track.duration)}
          </time>
          <button aria-label="回到开头" onClick={() => seek(0)}>
            <RotateCcw size={17} />
          </button>
          <button aria-label="后退五秒" onClick={() => seek(time - 5)}>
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
          <button aria-label="前进五秒" onClick={() => seek(time + 5)}>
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
        <div className="plus drills">
          <details open={!!jump || undefined}>
            <summary>
              分段练习 · {seconds(a)} – {seconds(b)} {looping ? "循环中" : ""}
            </summary>
            <button
              onClick={() => {
                run(false);
                seek(time - 1 / 60);
              }}
            >
              −1 帧
            </button>
            <button
              onClick={() => {
                run(false);
                seek(time + 1 / 60);
              }}
            >
              +1 帧
            </button>
            <button
              onClick={() => {
                if (time < b - 0.1) start(time);
              }}
            >
              设为 A
            </button>
            <button
              onClick={() => {
                if (time > a + 0.1) end(time);
              }}
            >
              设为 B
            </button>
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
                const peak =
                  (track.density.indexOf(high) * track.duration) / 100;
                segment(peak - 3, peak + 5);
              }}
            >
              循环最密段
            </button>
            <div>
              <input
                aria-label="目标小节"
                style={{ width: 90 }}
                type="number"
                min="1"
                max={track.chart.measures}
                value={measure}
                onChange={(e) => bar(+e.target.value)}
              />
              <button
                onClick={() => {
                  repeat(false);
                  seek(track.secondsAt(Math.max(1, measure) * 4));
                }}
              >
                跳至小节
              </button>
              <button
                onClick={() => {
                  const note = prompt(
                    "输入左右手分工或练习备注",
                    "左手 / 右手",
                  );
                  if (note !== null)
                    update([...marks, { a, b, note: note.slice(0, 120) }]);
                }}
              >
                收藏区间
              </button>
            </div>
            {marks.map((m, i) => (
              <div key={i}>
                <button onClick={() => segment(m.a, m.b)}>
                  {seconds(m.a)}–{seconds(m.b)} · {m.note}
                </button>
                <button onClick={() => update(marks.filter((_, j) => i !== j))}>
                  移除
                </button>
              </div>
            ))}
            <p>逐帧步进为 1/60 秒。难点定位按谱面节拍预留约 2 秒起手时间。</p>
          </details>
        </div>
      </div>
    </>
  );
}
