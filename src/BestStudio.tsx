import { useState, useRef, useLayoutEffect, useEffect } from "react";
import {
  Undo2,
  Redo2,
  EyeOff,
  Download,
  Check,
  ImagePlus,
  Maximize2,
} from "lucide-react";
import {
  difficulties,
  grade,
  displayCombo,
  type Profile,
  type Score,
} from "../shared/model";
import { usePrefs } from "./preferences";
import { scoreArtwork, coverPath, Modal } from "./ui";
import "./best-studio.css";

const templates = [
  {
    label: "冰钛",
    light: ["#eaf5ff", "#bdcbea"],
    dark: ["#0d1731", "#233b67"],
    accent: "#214dc2",
    glow: "#a8c7ff",
  },
  {
    label: "暮樱",
    light: ["#fceaf5", "#cbbee4"],
    dark: ["#301838", "#532e56"],
    accent: "#973271",
    glow: "#ffb9df",
  },
  {
    label: "碧潮",
    light: ["#d2f6f0", "#94c9da"],
    dark: ["#082933", "#115052"],
    accent: "#066859",
    glow: "#81f0d5",
  },
];
type Art = HTMLImageElement | HTMLCanvasElement;
type Assets = Map<string, Art>;
const rank = (s: Score) =>
  "UI_TTR_Rank_" + grade(s.achievement).replace("+", "p");
async function assets(p: Profile, avatar: string) {
  const urls = new Map<string, string>([["dragon", "/dragon.webp"]]);
  if (avatar.startsWith("data:image/")) urls.set("avatar", avatar);
  for (const s of [...p.old, ...p.fresh]) {
    const url = scoreArtwork(s.id) || coverPath(s.id);
    if (url.startsWith("/") || url.startsWith("data:image/"))
      urls.set(String(s.id), url);
    const name = rank(s);
    urls.set(name, scoreArtwork(name) || "/ratings/" + name + ".png");
  }
  const images: Assets = new Map();
  await Promise.all(
    [...urls].map(async ([key, url]) => {
      const img = new Image();
      img.src = url;
      try {
        await img.decode();
        images.set(key, img);
      } catch {
        /* Missing resources use text. */
      }
    }),
  );
  return images;
}
function crop(
  ctx: CanvasRenderingContext2D,
  img: Art,
  x: number,
  y: number,
  w: number,
  h: number,
  r = 0,
  placement?: Style,
) {
  const z =
    Math.max(w / img.width, h / img.height) * ((placement?.zoom ?? 100) / 100);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.clip();
  ctx.drawImage(
    img,
    x + (w - img.width * z) * ((placement?.panX ?? 50) / 100),
    y + (h - img.height * z) * ((placement?.panY ?? 50) / 100),
    img.width * z,
    img.height * z,
  );
  ctx.restore();
}
const original = {
  theme: 0,
  night: false,
  frame: "钛银",
  columns: 5,
  freshFirst: false,
  zoom: 100,
  panX: 50,
  panY: 50,
  opacity: 51,
  card: 95,
};
type Style = typeof original;
const storageKey = "maipulse.b50.style.v1";
function readPreset(): Style | undefined {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (
      !data ||
      !Number.isInteger(data.theme) ||
      !templates[data.theme] ||
      typeof data.night !== "boolean" ||
      typeof data.freshFirst !== "boolean" ||
      !["钛银", "直角", "胶囊"].includes(data.frame) ||
      ![4, 5].includes(data.columns)
    )
      return;
    for (const [k, min, max] of sliders)
      if (!Number.isInteger(data[k]) || data[k] < min || data[k] > max) return;
    return Object.fromEntries(
      Object.keys(original).map((k) => [k, data[k]]),
    ) as Style;
  } catch {
    return;
  }
}
const sliders = [
  ["card", 78, 100, "卡片不透明度"],
  ["opacity", 0, 100, "背景强度"],
  ["zoom", 100, 250, "背景缩放"],
  ["panX", 0, 100, "横向焦点"],
  ["panY", 0, 100, "纵向焦点"],
] as const;
function geometry(style: Style) {
  const scale = (2140 - (style.columns - 1) * 15) / style.columns / 416;
  const step = Math.ceil(174 * scale) + 14;
  const rows = (fresh: boolean) => Math.ceil((fresh ? 15 : 35) / style.columns);
  return {
    scale,
    step,
    second: 300 + rows(style.freshFirst) * step + 96,
    height: 490 + (rows(true) + rows(false)) * step,
  };
}
type Design = Style & {
  anonymous: boolean;
  name: string;
  title: string;
  partner: string;
  background?: HTMLCanvasElement;
  custom?: HTMLCanvasElement;
};
function paint(
  c: HTMLCanvasElement,
  p: Profile,
  d: Design,
  bank: Assets,
  scale = 1,
) {
  const layout = geometry(d);
  c.width = 2240 * scale;
  c.height = layout.height * scale;
  const g = c.getContext("2d")!;
  g.scale(scale, scale);
  const theme = templates[d.theme],
    colors = d.night ? theme.dark : theme.light,
    ink = d.night ? "#f6f8ff" : "#132543",
    muted = d.night ? "#bfcde4" : "#465670",
    accent = d.night ? theme.glow : theme.accent;
  const panel = d.night ? "#111e36f5" : "#fffffff2";
  function rect(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    color: string | CanvasGradient,
  ) {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  }
  function text(
    t: string,
    x: number,
    y: number,
    size: number,
    w: number,
    color = ink,
    bold = 700,
  ) {
    g.fillStyle = color;
    g.font =
      bold +
      " " +
      size +
      'px "Manrope Variable", "Microsoft YaHei", sans-serif';
    g.fillText(t, x, y, w);
  }
  const bg = g.createLinearGradient(0, 0, 2240, layout.height);
  bg.addColorStop(0, colors[0]);
  bg.addColorStop(1, colors[1]);
  rect(0, 0, 2240, layout.height, 0, bg);
  if (d.background && !d.anonymous) {
    g.globalAlpha = d.opacity / 100;
    crop(g, d.background, 0, 0, 2240, layout.height, 0, d);
    g.globalAlpha = 1;
  } else {
    g.strokeStyle = accent;
    g.globalAlpha = 0.11;
    g.lineWidth = 10;
    for (let i = 0; i < 15; i++) {
      g.beginPath();
      g.arc(2100, 160, 225 + i * 67, 0, Math.PI * 2);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  const radius = d.frame === "直角" ? 6 : d.frame === "胶囊" ? 88 : 32;
  const frame = g.createLinearGradient(44, 0, 2196, 0);
  [accent, "#fdfdff", theme.glow, accent, "#fefeff", theme.glow].forEach(
    (color, i) => frame.addColorStop(i / 5, color),
  );
  rect(44, 34, 2152, 176, radius, frame);
  rect(50, 40, 2140, 164, radius, panel);
  const buddy = d.anonymous
    ? undefined
    : d.partner === "上传图片"
      ? d.custom
      : d.partner === "个人头像"
        ? bank.get("avatar") || bank.get("dragon")
        : d.partner === "白龙"
          ? bank.get("dragon")
          : undefined;
  const start = buddy ? 248 : 110;
  if (buddy) crop(g, buddy, 74, 51, 142, 142, 71);
  text(d.anonymous ? "PLAYER" : d.name.trim() || p.name, start, 123, 59, 830);
  text(
    d.anonymous ? "ANONYMOUS" : d.title.trim() || "maimai DX",
    start,
    169,
    29,
    850,
    accent,
  );
  text("maiPulse", 1140, 130, 67, 370, accent, 800);
  text("BEST   /   50", 1143, 168, 26, 345, muted);
  text("DX RATING", 1640, 108, 31, 380, muted);
  text(String(p.rating), 1640, 177, 75, 420, ink, 800);
  const band = (fresh: boolean) => {
    const top = fresh === d.freshFirst ? 300 : layout.second;
    const list = fresh ? p.fresh : p.old;
    rect(48, top - 71, 2144, 57, 21, panel);
    text(
      fresh ? "B15   /   新曲" : "B35   /   旧曲",
      77,
      top - 32,
      29,
      540,
      accent,
      800,
    );
    text(list.length + " 张", 425, top - 32, 25, 190, muted);
    text(
      "Rating    " + (fresh ? p.newTotal : p.oldTotal),
      1842,
      top - 32,
      30,
      300,
    );
    list.slice(0, fresh ? 15 : 35).forEach((s, i) => {
      g.save();
      g.translate(
        49 + (i % d.columns) * (416 * layout.scale + 15),
        top + Math.floor(i / d.columns) * layout.step,
      );
      g.scale(layout.scale, layout.scale);
      const x = 0,
        y = 0;
      g.globalAlpha = d.card / 100;
      rect(x, y, 416, 174, 20, d.night ? "#111e36" : "#fff");
      g.globalAlpha = 1;
      const jacket = bank.get(String(s.id));
      if (jacket) crop(g, jacket, x + 13, y + 14, 106, 106, 12);
      else {
        rect(x + 13, y + 14, 106, 106, 12, colors[0]);
        text("#" + s.id, x + 22, y + 74, 23, 89, accent);
      }
      text(s.title, x + 133, y + 40, 25, 265);
      text(s.achievement.toFixed(4) + "%", x + 132, y + 82, 37, 270, ink, 800);
      const icon = bank.get(rank(s));
      if (icon) {
        const fit = Math.min(80 / icon.width, 34 / icon.height);
        g.drawImage(
          icon,
          x + 131,
          y + 104 - (fit * icon.height) / 2,
          icon.width * fit,
          icon.height * fit,
        );
      } else text(grade(s.achievement), x + 133, y + 117, 25, 78, accent);
      text(
        [s.ra + " RA", displayCombo(s.fc), displayCombo(s.fs)]
          .filter(Boolean)
          .join("  "),
        x + 217,
        y + 116,
        23,
        182,
        accent,
      );
      text(
        String(i + 1).padStart(2, "0") +
          "   " +
          (s.type === "dx" ? "DX" : "SD") +
          " · " +
          difficulties[s.index] +
          " " +
          s.ds.toFixed(1),
        x + 16,
        y + 153,
        21,
        245,
        muted,
      );
      text("DX " + s.dx, x + 275, y + 153, 21, 128, muted);
      g.restore();
    });
  };
  band(false);
  band(true);
  rect(48, layout.height - 77, 2144, 48, 18, panel);
  text("maiPulse   /   BEST 50", 75, layout.height - 44, 24, 730, accent);
  text(
    "B35   " + p.oldTotal + "    +    B15   " + p.newTotal,
    1640,
    layout.height - 44,
    24,
    500,
    muted,
  );
}
export function BestStudio({ p }: { p: Profile }) {
  const pref = usePrefs();
  // Keep identity, images and the privacy switch out of history and local presets.
  const [identity, set] = useState<Omit<Design, keyof Style>>({
    anonymous: false,
    name: pref.name || p.name,
    title: p.rank || "maimai DX",
    partner: "白龙",
  });
  const [history, edit] = useState<{
    past: Style[];
    current: Style;
    future: Style[];
  }>({ past: [], current: original, future: [] });
  const [preset, remember] = useState(readPreset);
  const design = { ...identity, ...history.current };
  const dragging = useRef<string>("");
  function style(patch: Partial<Style>, slider = "") {
    const merge = slider !== "" && dragging.current === slider;
    dragging.current = slider;
    edit((h) => {
      const next = { ...h.current, ...patch };
      if (
        Object.keys(patch).every(
          (k) => next[k as keyof Style] === h.current[k as keyof Style],
        )
      )
        return h;
      return {
        past: merge ? h.past : [...h.past.slice(-29), h.current],
        current: next,
        future: [],
      };
    });
  }
  function travel(redo: boolean) {
    dragging.current = "";
    edit((h) => {
      const target = redo ? h.future[0] : h.past.at(-1);
      if (!target) return h;
      return redo
        ? {
            past: [...h.past, h.current],
            current: target,
            future: h.future.slice(1),
          }
        : {
            past: h.past.slice(0, -1),
            current: target,
            future: [h.current, ...h.future],
          };
    });
  }
  function savePreset() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(history.current));
      remember(history.current);
      fail("");
    } catch {
      fail("无法保存样式，请检查浏览器存储权限。");
    }
  }
  const preview = useRef<HTMLCanvasElement>(null);
  const [images, store] = useState<Assets>();
  const [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [zoom, expand] = useState(false);
  const change = (v: Partial<Omit<Design, keyof Style>>) =>
    set((old) => ({ ...old, ...v }));
  useEffect(() => {
    let live = true;
    store(undefined);
    assets(p, pref.avatar).then((data) => {
      if (live) store(data);
    });
    return () => {
      live = false;
    };
  }, [p, pref.avatar]);
  useLayoutEffect(() => {
    if (preview.current)
      paint(preview.current, p, design, images || new Map(), 0.5);
  }, [p, design, images]);
  async function upload(file: File | undefined, kind: "background" | "custom") {
    if (!file || busy) return;
    fail("");
    wait(true);
    try {
      if (
        !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
        file.size > 10 * 1024 * 1024
      )
        throw Error();
      const img = await createImageBitmap(file);
      try {
        if (img.width * img.height > 32000000) throw Error();
        const c = document.createElement("canvas");
        const ratio = Math.min(
          1,
          3200 / Math.max(img.width, img.height),
          Math.sqrt(5600000 / (img.width * img.height)),
        );
        c.width =
          kind === "background"
            ? Math.max(1, Math.round(img.width * ratio))
            : 512;
        c.height =
          kind === "background"
            ? Math.max(1, Math.round(img.height * ratio))
            : 512;
        const ctx = c.getContext("2d")!;
        const z = Math.max(c.width / img.width, c.height / img.height);
        ctx.drawImage(
          img,
          kind === "background" ? 0 : (c.width - z * img.width) / 2,
          kind === "background" ? 0 : (c.height - z * img.height) / 2,
          kind === "background" ? c.width : z * img.width,
          kind === "background" ? c.height : z * img.height,
        );
        change(
          kind === "background"
            ? { background: c }
            : { custom: c, partner: "上传图片" },
        );
      } finally {
        img.close();
      }
    } catch {
      fail("无法载入，请选择 10 MB、3200 万像素以内的 PNG、JPEG 或 WebP。");
    } finally {
      wait(false);
    }
  }
  function download() {
    if (!images || busy) return;
    fail("");
    wait(true);
    try {
      const c = document.createElement("canvas");
      paint(c, p, design, images);
      c.toBlob((blob) => {
        wait(false);
        if (!blob) {
          fail("导出失败，请检查可用内存。");
          return;
        }
        const link = document.createElement("a");
        link.download = "maiPulse-B50.png";
        link.href = URL.createObjectURL(blob);
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      }, "image/png");
    } catch {
      wait(false);
      fail("无法导出，请重试。");
    }
  }
  return (
    <div className="bestStudio">
      <div className="studioGrid">
        <div>
          <button
            className="studioPreview"
            onClick={() => expand(true)}
            aria-label="放大预览"
          >
            <canvas ref={preview} aria-label="B50 成绩图预览" />
            <Maximize2 size={18} />
          </button>
          <small>
            2240 × {geometry(design).height} PNG · 缺少本地曲绘时显示 ID
          </small>
        </div>
        <div className="studioFields">
          <div className="studioHistory">
            <button
              disabled={!history.past.length}
              onClick={() => travel(false)}
            >
              <Undo2 size={15} />
              撤销样式
            </button>
            <button
              disabled={!history.future.length}
              onClick={() => travel(true)}
            >
              <Redo2 size={15} />
              重做
            </button>
            <button onClick={() => style(original)}>重置样式</button>
          </div>
          <div role="group" aria-label="选择模板">
            {templates.map((t, i) => (
              <button
                key={t.label}
                aria-pressed={design.theme === i}
                onClick={() => style({ theme: i })}
              >
                <i style={{ background: t.accent }} />
                {t.label}
              </button>
            ))}
          </div>
          <div>
            <button
              aria-pressed={design.night}
              onClick={() => style({ night: !design.night })}
            >
              深色底图
            </button>
            <button
              aria-pressed={design.anonymous}
              onClick={() => change({ anonymous: !design.anonymous })}
            >
              <EyeOff size={15} />
              匿名分享
            </button>
          </div>
          <label>
            姓名框
            <select
              value={design.frame}
              onChange={(e) => style({ frame: e.target.value })}
            >
              {["钛银", "直角", "胶囊"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <details className="studioLayout">
            <summary>
              排版与构图 · {design.columns} 列 ·{" "}
              {design.freshFirst ? "新曲" : "旧曲"}优先
            </summary>
            <div>
              {[5, 4].map((n) => (
                <button
                  key={n}
                  aria-pressed={design.columns === n}
                  onClick={() => style({ columns: n })}
                >
                  {n} 列
                </button>
              ))}
              <button
                aria-pressed={design.freshFirst}
                onClick={() => style({ freshFirst: !design.freshFirst })}
              >
                新曲在前
              </button>
            </div>
            {sliders.map(([k, min, max, title]) =>
              k === "card" || (design.background && !design.anonymous) ? (
                <label key={k}>
                  <span>{title}</span>
                  <input
                    type="range"
                    aria-label={title}
                    min={min}
                    max={max}
                    value={design[k]}
                    onChange={(e) => style({ [k]: +e.target.value }, k)}
                    onPointerDown={() => (dragging.current = "")}
                    onPointerUp={() => (dragging.current = "")}
                    onBlur={() => (dragging.current = "")}
                    onKeyUp={() => (dragging.current = "")}
                  />
                  <output>{design[k]}%</output>
                </label>
              ) : null,
            )}
            {!design.background && !design.anonymous && (
              <small>上传背景后可以调节缩放、焦点和背景强度。</small>
            )}
            <div>
              <button onClick={savePreset}>
                {preset ? "更新本机预设" : "保存本机预设"}
              </button>
              {preset && (
                <button onClick={() => style(preset)}>应用预设</button>
              )}
            </div>
            <small aria-live="polite">
              {preset === history.current ? "样式已保存。" : ""}
              仅保存配色、排版和构图参数，不含个人资料、图片或匿名开关。
            </small>
          </details>
          {design.anonymous ? (
            <p>
              匿名模式隐藏姓名、称号、搭档和自定义背景。成绩与 Rating 仍会显示。
            </p>
          ) : (
            <>
              <label>
                姓名
                <input
                  value={design.name}
                  maxLength={24}
                  onChange={(e) => change({ name: e.target.value })}
                />
              </label>
              <label>
                称号
                <input
                  value={design.title}
                  maxLength={40}
                  onChange={(e) => change({ title: e.target.value })}
                />
              </label>
              <label>
                搭档
                <select
                  value={design.partner}
                  onChange={(e) => change({ partner: e.target.value })}
                >
                  {[
                    "白龙",
                    ...(pref.avatar ? ["个人头像"] : []),
                    ...(design.custom ? ["上传图片"] : []),
                    "不显示",
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <div>
                {(["background", "custom"] as const).map((k) => (
                  <label className="studioFile" key={k}>
                    {design[k] ? <Check size={15} /> : <ImagePlus size={15} />}
                    {k === "background" ? "上传背景" : "上传搭档"}
                    <input
                      aria-label={k === "background" ? "上传背景" : "上传搭档"}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={busy}
                      onChange={(e) => {
                        void upload(e.target.files?.[0], k);
                        e.target.value = "";
                      }}
                    />
                  </label>
                ))}
                {(design.custom || design.background) && (
                  <button
                    onClick={() =>
                      change({
                        background: undefined,
                        custom: undefined,
                        partner:
                          design.partner === "上传图片"
                            ? "白龙"
                            : design.partner,
                      })
                    }
                  >
                    清除图片
                  </button>
                )}
              </div>
              <small>图片仅在此页处理，离开后清除。不会导出好友码。</small>
            </>
          )}
          <button
            className="studioExport"
            disabled={busy || !images}
            onClick={download}
          >
            <Download size={16} />
            {busy ? "正在处理…" : "导出高清 PNG"}
          </button>
          {error && <p role="alert">{error}</p>}
        </div>
      </div>
      {zoom && (
        <Modal title="B50 成绩图预览" onClose={() => expand(false)}>
          <div className="studioLarge">
            <canvas
              aria-label="高清预览"
              ref={(node) => {
                if (node) paint(node, p, design, images || new Map());
              }}
            />
          </div>
        </Modal>
      )}
    </div>
  );
}
