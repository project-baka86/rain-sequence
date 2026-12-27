import { useMemo, useState } from "react";
import {
  Image,
  TextSearch,
  Lightbulb,
  Flame,
  ChevronRight,
  Check,
  X,
} from "lucide-react";
import type { Song } from "../shared/model";
import { coverPath, scoreArtwork, type Inspect } from "./ui";

type Mode = "cover" | "text";
function round(pool: Song[], last?: number) {
  const picks: Song[] = [];
  const source = pool.slice();
  while (picks.length < 4 && source.length) {
    let i = Math.floor(Math.random() * source.length);
    if (!picks.length && source[i].id === last) i = (i + 1) % source.length;
    const s = source[i];
    source[i] = source[source.length - 1];
    source.pop();
    picks.push(s);
  }
  const answer = picks[0];
  const slot = Math.floor(Math.random() * picks.length);
  picks[0] = picks[slot];
  picks[slot] = answer;
  return { answer, picks };
}

export function LabQuiz({
  initial,
  catalog,
  inspect,
}: {
  initial?: string;
  catalog: Song[];
  inspect: Inspect;
}) {
  const [mode, choose] = useState<Mode>(initial === "猜歌" ? "text" : "cover");
  const songs = useMemo(() => {
    const seen = new Set<string>();
    return catalog.filter((s) => {
      const k = s.title.trim().toLowerCase();
      if (s.id >= 50000 || !k || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [catalog]);
  const pool = useMemo(() => {
    if (mode === "text") return songs;
    const local = songs.filter(
      (s) => scoreArtwork(s.id) || coverPath(s.id).startsWith("/jackets/"),
    );
    return local.length >= 4 ? local : songs;
  }, [mode, songs]);
  return (
    <div className="plus labQuiz">
      <style>{`
 .labQuiz{container-type:inline-size;min-width:0}
 .labQuiz .quizRow{display:flex;gap:5px;flex-wrap:wrap;align-items:center}
 .labQuiz button{gap:5px;margin:0;min-height:42px}
 .labQuiz .quizGrid{display:grid;gap:14px;margin:14px 0;grid-template-columns: minmax(0,1fr);align-items:center}
 .labQuiz .quizPicture{margin:auto;width:min(182px,100%);aspect-ratio:1;overflow:hidden;box-shadow:var(--shade);border-radius:24px;background:var(--soft)}
 .labQuiz img{width:100%;height:100%;object-fit:cover;display:block}
 .labQuiz .quizClues{background:var(--soft);border-radius:20px;padding:14px;color:var(--ink)}
 .labQuiz .quizClues p{margin:4px 0;font-size:14px}
 .labQuiz .quizOptions{display:grid;gap:7px;grid-template-columns:minmax(0,1fr)}
 .labQuiz .quizOptions button{justify-content:start;text-align:left;gap:10px;border-radius:14px;max-width:100%;padding:10px;white-space:normal;overflow-wrap:anywhere}
 .labQuiz .quizOptions b{flex:none;display:grid;place-items:center;border-radius:10px;width:27px;height:27px;background:var(--card);color:var(--ink)}
 .labQuiz .quizOptions button:disabled{opacity:.65;background:var(--soft);color:var(--sub)}
 .labQuiz .quizOptions button[data-correct=true]{color:white;background:#116748;opacity:1}
 .labQuiz .quizOptions button[data-wrong=true]{color:white;background:#ad353d;opacity:1}
 .labQuiz .quizRecord{display:inline-flex;align-items:center;gap:3px;color:var(--accent);margin-left:auto;font-weight:700}
 .labQuiz .quizFocus{background:var(--primary);color:#fff}
 @container(min-width:540px){.labQuiz .quizGrid{grid-template-columns:minmax(0,1fr) minmax(0,1.35fr);gap:22px}}
 @media(prefers-reduced-motion:no-preference){.labQuiz .quizPicture img{transition:transform .38s cubic-bezier(.2,0,0,1)}}
 `}</style>
      <div className="quizRow" role="group" aria-label="猜歌模式">
        <button aria-pressed={mode === "cover"} onClick={() => choose("cover")}>
          <Image size={16} />
          猜曲绘
        </button>
        <button aria-pressed={mode === "text"} onClick={() => choose("text")}>
          <TextSearch size={16} />
          文字猜歌
        </button>
      </div>
      {pool.length >= 4 ? (
        <Quiz key={mode} mode={mode} pool={pool} inspect={inspect} />
      ) : (
        <p>载入曲库后，至少需要 4 首不同曲目。</p>
      )}
    </div>
  );
}
function Quiz({
  pool,
  mode,
  inspect,
}: {
  pool: Song[];
  mode: Mode;
  inspect: Inspect;
}) {
  const [{ answer: s, picks }, set] = useState(() => round(pool));
  const [hint, more] = useState(0),
    [failed, fail] = useState(false);
  const [selected, pick] = useState<number | null>(null);
  const [streak, count] = useState(0);
  const key = "maiPulse.quiz." + mode;
  const [record, save] = useState(() => {
    try {
      return Number(localStorage.getItem(key)) || 0;
    } catch {
      return 0;
    }
  });
  const [question, advance] = useState(1);
  const done = selected !== null;
  const correct = selected === s.id;
  const picture = mode === "cover" && !failed;
  const levels = [...s.difficulties.standard, ...s.difficulties.dx]
    .filter((c) => c.difficulty === 3)
    .map((c) => c.level);
  const clues = [
    "分类 · " + (s.genre || "未知"),
    (s.bpm || "?") + " BPM · MASTER " + (levels.join(" / ") || "—"),
    "曲师 · " + (s.artist || "未知"),
    "曲名开头 · " + Array.from(s.title).slice(0, 2).join("") + "…",
  ];
  function select(id: number) {
    if (done) return;
    pick(id);
    const next = id === s.id ? streak + 1 : 0;
    count(next);
    if (next > record) {
      save(next);
      try {
        localStorage.setItem(key, String(next));
      } catch {
        /* Keep the record for this session. */
      }
    }
  }
  function next() {
    set(round(pool, s.id));
    advance(question + 1);
    pick(null);
    more(0);
    fail(false);
  }
  return (
    <>
      <p className="quizRow">
        第 {question} 题 · {pool.length} 首曲目{" "}
        <span className="quizRecord">
          <Flame size={15} />
          连胜 {streak}　最高 {record}
        </span>
      </p>
      <div className="quizGrid" key={question}>
        <div>
          {picture ? (
            <div className="quizPicture">
              <img
                src={scoreArtwork(s.id) || coverPath(s.id)}
                alt={done ? s.title + " 曲绘" : "曲绘局部，请根据画面选择曲目"}
                referrerPolicy="no-referrer"
                onError={() => fail(true)}
                style={{
                  transform:
                    "scale(" +
                    (done ? 1 : hint === 2 ? 1.25 : hint === 1 ? 1.8 : 2.8) +
                    ")",
                }}
              />
            </div>
          ) : (
            <div className="quizClues">
              {failed && <small>曲绘暂不可用，已改用文字线索。</small>}
              {clues.slice(0, done ? 4 : 2 + hint).map((c) => (
                <p key={c}>{c}</p>
              ))}
            </div>
          )}
        </div>
        <div className="quizOptions" role="group" aria-label="选择曲目">
          {picks.map((option, i) => {
            const right = done && option.id === s.id,
              wrong = !correct && option.id === selected;
            return (
              <button
                key={option.id}
                data-correct={right}
                data-wrong={wrong}
                disabled={done}
                onClick={() => select(option.id)}
              >
                <b>
                  {right ? (
                    <Check size={16} />
                  ) : wrong ? (
                    <X size={16} />
                  ) : (
                    String.fromCharCode(65 + i)
                  )}
                </b>
                <span>{option.title}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div role="status">
        {done ? (
          <h3>
            {correct ? "答对了" : "正确答案"} · {s.title}
          </h3>
        ) : picture && hint > 0 ? (
          <p>{clues[hint === 1 ? 0 : 2]}</p>
        ) : (
          <p>
            {picture ? "观察曲绘局部，找出对应曲目。" : "根据线索选择曲目。"}
          </p>
        )}
      </div>
      <div className="quizRow">
        {done ? (
          <>
            <button className="quizFocus" onClick={next}>
              下一题
              <ChevronRight size={16} />
            </button>
            <button onClick={() => inspect({ song: s })}>查看曲目</button>
          </>
        ) : (
          <>
            <button disabled={hint >= 2} onClick={() => more(hint + 1)}>
              <Lightbulb size={15} />
              提示 {hint}/2
            </button>
            <button onClick={() => select(-1)}>揭晓答案</button>
          </>
        )}
      </div>
    </>
  );
}
