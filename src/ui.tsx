import { validDemo } from "../shared/catalogCheck";
import { usePrefs } from "./preferences";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  motion,
  animate,
  AnimatePresence,
  useReducedMotion,
} from "motion/react";
import {
  ChevronDown,
  Check,
  X,
  AudioLines,
  HardDrive,
  Snowflake,
  Fish,
  Orbit,
} from "lucide-react";
import type { Source, Song, Score } from "../shared/model";
import { difficulties, grade } from "../shared/model";
export const showcase = import.meta.env.MODE === "showcase";
export const reduced = () =>
  document.documentElement.classList.contains("less") ||
  matchMedia("(prefers-reduced-motion: reduce)").matches;
export function ServerIcon({ source }: { source: Source }) {
  const Icon = { lxns: Snowflake, df: Fish, local: HardDrive, adx: Orbit }[
    source
  ];
  return <Icon className={"serverIcon " + source} size={19} />;
}
export const fmt = (n: number) => n.toLocaleString("en-US");
export async function request<T>(
  path: string,
  body?: unknown,
  token?: string,
  del = false,
  connection?: string,
): Promise<T> {
  if (showcase && (body || del)) {
    return (await import("./preview")).localAction(
      path,
      body,
      del,
    ) as Promise<T>;
  }
  const raw = body instanceof File;
  const res = await fetch("/api/" + path + (showcase ? ".json" : ""), {
    method: del ? "DELETE" : body ? "POST" : "GET",
    headers: {
      "x-mai-client": "web",
      ...(connection ? { "x-mai-connection": connection } : {}),
      ...(token ? { "x-player-token": token.trim() } : {}),
      "Content-Type": raw ? "application/octet-stream" : "application/json",
    },
    body: raw ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(55000),
  }).catch(() => {
    throw Error("连接超时或网络不可用，请检查网络。");
  });
  const json = await res.json().catch(() => ({ error: "服务暂时无法访问。" }));
  if (!res.ok || json?.error) throw Error(json?.error || "请求失败");
  if (path === "demo" && !validDemo(json))
    throw Error("示例成绩不完整，请重新加载。");
  if (showcase && path === "demo") {
    const p = json as import("../shared/model").Profile;
    const delta = Date.now() - Date.parse(p.updated);
    for (const item of [...p.recent, ...p.scores, ...p.old, ...p.fresh])
      if (item.time)
        item.time = new Date(Date.parse(item.time) + delta).toISOString();
    for (const point of p.trend)
      point.date = new Date(
        Date.parse(point.date) + Math.round(delta / 86400000) * 86400000,
      )
        .toISOString()
        .slice(0, 10);
    p.updated = new Date().toISOString();
  }
  return json;
}
export function Counter({ value }: { value: number }) {
  const span = useRef<HTMLSpanElement>(null),
    reduce = useReducedMotion();
  useEffect(() => {
    if (reduce || reduced()) return;
    const controls = animate(Math.max(value - 528, 0), value, {
      duration: 0.72,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        if (span.current) span.current.textContent = fmt(Math.round(v));
      },
    });
    return () => controls.stop();
  }, [value, reduce]);
  return (
    <span className="counter" ref={span}>
      {fmt(value)}
    </span>
  );
}
export function Menu({
  label,
  items,
  value,
  onPick,
  cls = "",
}: {
  label: ReactNode;
  items: [string, ReactNode][];
  value: string;
  onPick: (v: string) => void;
  cls?: string;
}) {
  const [open, set] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) set(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        set(false);
        ref.current?.querySelector("button")?.focus();
      }
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div
      className={"menu " + cls}
      ref={ref}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) set(false);
      }}
      onKeyDown={(e) => {
        if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) return;
        e.preventDefault();
        const direction = e.key === "ArrowUp" ? -1 : 1;
        if (!open) set(true);
        requestAnimationFrame(() => {
          const list = Array.from(
            ref.current?.querySelectorAll<HTMLButtonElement>(
              ".options button",
            ) || [],
          );
          if (!list.length) return;
          const index = list.indexOf(
            document.activeElement as HTMLButtonElement,
          );
          const n =
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? list.length - 1
                : index < 0
                  ? direction > 0
                    ? 0
                    : list.length - 1
                  : (index + direction + list.length) % list.length;
          list[n].focus();
        });
      }}
    >
      <button
        type="button"
        className="trigger"
        aria-expanded={open}
        onClick={() => set(!open)}
      >
        {label}
        <ChevronDown className={open ? "rotate" : ""} size={16} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.91, y: -7 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 450, damping: 31 }}
            exit={{
              opacity: 0,
              scale: 0.96,
              y: -3,
              transition: { duration: 0.12 },
            }}
            className="options"
          >
            {items.map(([id, text]) => (
              <button
                type="button"
                key={id}
                className={value === id ? "chosen" : ""}
                onClick={() => {
                  set(false);
                  ref.current?.querySelector("button")?.focus();
                  onPick(id);
                }}
              >
                {text}
                {value === id && <Check size={16} />}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
export function Modal({
  title,
  onClose,
  children,
  variant = "",
}: {
  variant?: string;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const start = useRef<{ y: number; time: number; id: number } | undefined>(
    undefined,
  );
  function resetPosition() {
    if (!ref.current) return;
    ref.current.classList.remove("dragging");
    ref.current.style.translate = "";
    start.current = undefined;
  }
  function release(e: React.PointerEvent, canceled = false) {
    const node = ref.current,
      down = start.current;
    if (!node || !down || e.pointerId !== down.id) return;
    const delta = Math.max(0, e.clientY - down.y);
    const close =
      !canceled &&
      (delta > Math.min(node.offsetHeight * 0.25, 120) ||
        (delta > 45 && delta / (e.timeStamp - down.time) > 0.55));
    resetPosition();
    if (close) dismiss(delta);
    else if (!reduced())
      node.animate([{ translate: "0 " + delta + "px" }, { translate: "0 0" }], {
        duration: 240,
        easing: "cubic-bezier(.2,0,0,1)",
      });
  }
  const dismiss = (distance = 0) => {
    const node = ref.current;
    if (!node || reduced()) {
      onClose();
      return;
    }
    if (node.classList.contains("closing")) return;
    node.classList.add("closing");
    const anim = node.animate(
      [
        { opacity: 1, transform: "translateY(" + distance + "px)" },
        {
          opacity: 0,
          transform: matchMedia("(max-width:670px)").matches
            ? "translateY(" + (distance + 80) + "px)"
            : "translateY(12px) scale(.975)",
        },
      ],
      { duration: 140, easing: "ease-in" },
    );
    anim.onfinish = () => {
      node.classList.remove("closing");
      onClose();
    };
  };
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      d.close();
      document.body.style.overflow = overflow;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={variant}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onClick={(e) => {
        if (e.target === ref.current) dismiss();
      }}
    >
      <div className="modal">
        <div
          className="sheetHandle"
          aria-hidden="true"
          onPointerDown={(e) => {
            if (e.button !== 0 || !e.isPrimary) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            start.current = {
              y: e.clientY,
              time: e.timeStamp,
              id: e.pointerId,
            };
            ref.current?.classList.add("dragging");
          }}
          onPointerMove={(e) => {
            if (!ref.current || start.current?.id !== e.pointerId) return;
            ref.current.style.translate =
              "0 " + Math.max(0, e.clientY - start.current.y) + "px";
          }}
          onPointerUp={(e) => release(e)}
          onPointerCancel={(e) => release(e, true)}
          onLostPointerCapture={() => {
            if (start.current) resetPosition();
          }}
        />
        <div className="modalHead">
          <h2>{title}</h2>
          <button
            className="iconBtn"
            aria-label="关闭"
            onClick={() => dismiss()}
          >
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
// Bundled score artwork also works when the static asset host is unavailable.
const scoreArtworks = import.meta.glob<string>("./inline/*.webp", {
  eager: true,
  query: "?no-inline",
  import: "default",
});
export const scoreArtwork = (name: string | number) =>
  scoreArtworks["./inline/" + name + ".webp"];
declare const __JACKETS__: number[];
const cached = new Set(__JACKETS__);
export const coverPath = (id: number) =>
  cached.has(id)
    ? "/jackets/" + id + ".webp"
    : id < 50000
      ? "https://assets2.lxns.net/maimai/jacket/" + id + ".png"
      : "";
export function Cover({ id, title }: { id: number; title: string }) {
  const [failed, set] = useState(-1);
  const src = failed === id ? scoreArtwork(id) : coverPath(id);
  return (
    <span
      className="cover"
      style={{ "--hue": (id * 83) % 360 } as React.CSSProperties}
      aria-hidden="true"
    >
      <AudioLines size={25} />
      {src && (
        <img
          key={src}
          src={src}
          alt={title}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={(e) => {
            const img = e.currentTarget,
              el = img.closest<HTMLElement>(".detailTop,.deckSong");
            if (!el) return;
            try {
              const c = document.createElement("canvas");
              c.width = c.height = 1;
              const ctx = c.getContext("2d")!;
              ctx.drawImage(img, 0, 0, 1, 1);
              const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
              el.style.setProperty(
                "--jacket",
                "rgb(" + r + "," + g + "," + b + ")",
              );
            } catch {
              el.style.setProperty(
                "--jacket",
                "hsl(" + ((id * 83) % 360) + " 60% 55%)",
              );
            }
          }}
          onError={failed === id ? undefined : () => set(id)}
        />
      )}
    </span>
  );
}
export function Insignia({
  name,
  label,
  styleName,
}: {
  name: string;
  label: string;
  styleName: string;
}) {
  const [broken, fail] = useState("");
  if (!name || broken === name)
    return <span className={styleName + " iconFallback"}>{label}</span>;
  return (
    <img
      className={styleName}
      src={scoreArtwork(name) || "/ratings/" + name + ".png"}
      onError={() => fail(name)}
      title={label}
      alt={label}
      draggable={false}
    />
  );
}
export function Grade({ value }: { value: number }) {
  const text = grade(value);
  if (!usePrefs().icons)
    return <span className="grade resultIcon iconFallback">{text}</span>;
  return (
    <Insignia
      name={"UI_TTR_Rank_" + text.replace("+", "p")}
      label={text}
      styleName="grade resultIcon"
    />
  );
}
export function Level({ s }: { s: Score }) {
  return (
    <span className={"level lv" + s.index}>
      {s.id >= 100000 ? "宴" : difficulties[s.index].toUpperCase()}{" "}
      <strong>{s.level}</strong>
    </span>
  );
}
export function dateText(t?: string) {
  if (!t) return "—";
  const d = new Date(t),
    ago = Math.floor((Date.now() - d.getTime()) / 60000);
  if (ago < 60 && ago >= 0) return ago ? ago + " 分钟前" : "刚刚";
  if (ago >= 60 && ago < 1440) return Math.floor(ago / 60) + " 小时前";
  return d.toLocaleDateString("zh-CN", { month: "2-digit", day: "2-digit" });
}
export type Details =
  | { score: Score; song?: never; chart?: never }
  | { song: Song; score?: never; chart?: Pick<Score, "id" | "type" | "index"> };
export type Inspect = (v: Details) => void;
