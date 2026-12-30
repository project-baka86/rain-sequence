import { artworkPath } from "../shared/artCache";
import { WorkspaceSync } from "./WorkspaceSync";
import { UploadLog } from "./History";
import { AccountPanel } from "./Auth";
import { useState, useEffect } from "react";
import {
  UserRound,
  UsersRound,
  Palette,
  ChartNoAxesCombined,
  Disc3,
  HardDrive,
  RefreshCw,
  ChevronRight,
  ArrowLeft,
  Search,
  Check,
  Camera,
  CloudUpload,
  Trash2,
  ChevronDown,
} from "lucide-react";
import { motion } from "motion/react";
import type { Source, Profile } from "../shared/model";
import { sources } from "../shared/model";
import { ArchiveSettings, sourceIds } from "./Dialogs";
import { Install } from "./Install";
import { ServerIcon, showcase, fmt } from "./ui";
import {
  portrait,
  usePrefs,
  scoreOrders,
  rates,
  mirrors,
  mirrorNames,
  type Prefs,
} from "./preferences";
import "./settings.css";
const groups = [
  [
    "account",
    "账号与数据",
    "切换档案、授权、导入与备份",
    UsersRound,
    "登录 注册 用户名 邮箱 GitHub 密码 落雪 水鱼 OAuth AstroDX 本地 导出 成绩 删除 上传",
  ],
  [
    "appearance",
    "外观与动效",
    "颜色模式、主题色和动效",
    Palette,
    "深色 浅色 跟随系统 减少动态效果 白龙 霜羽",
  ],
  ["profile", "个人资料", "头像、昵称与好友码", UserRound, "名牌 白龙 隐私"],
  [
    "scores",
    "成绩显示",
    "评级图标、精度与排序",
    ChartNoAxesCombined,
    "FC AP FS 同步 连击 标记 达成率 小数位 Rating Best 50 布局",
  ],
  [
    "player",
    "谱面播放器",
    "流速、镜像与谱面分析",
    Disc3,
    "默认播放速度 倍率 打击特效 统计信息 静音 RainCore 雷达 难点",
  ],
  [
    "cache",
    "缓存与应用",
    "离线资源、安装与版本",
    HardDrive,
    "曲绘 图片 清理 清除 PWA 核对 检查更新 服务端",
  ],
] as const;
function VersionCheck() {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState("");
  async function check() {
    setChecking(true);
    setResult("正在核对服务器版本…");
    try {
      const response = await fetch("/healthz", {
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (data?.ok !== true) throw Error();
      if (
        typeof data.version !== "string" ||
        !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(data.version)
      )
        setResult("服务正常，服务器未提供版本号。");
      else if (data.version === import.meta.env.VITE_APP_VERSION)
        setResult("当前页面与服务器版本一致。");
      else
        setResult(
          "服务器版本为 " +
            data.version +
            "，与当前页面不同。请保存操作后刷新页面。",
        );
    } catch {
      setResult("暂时无法核对版本，请检查网络后重试。");
    } finally {
      setChecking(false);
    }
  }
  return (
    <>
      <button className="preference" disabled={checking} onClick={check}>
        核对服务器版本
        <RefreshCw size={17} />
      </button>
      {result && <p role="status">{result}</p>}
    </>
  );
}
function CacheInfo() {
  const [status, set] = useState("正在统计…"),
    [count, total] = useState(0),
    [working, busy] = useState(false);
  async function measure(remove = false) {
    busy(true);
    try {
      if (!("caches" in window)) throw Error();
      let bytes = 0,
        n = 0;
      for (const key of (await caches.keys()).filter((k) =>
        k.startsWith("maipulse-"),
      )) {
        const cache = await caches.open(key);
        const images = (await cache.keys()).filter((r) => {
          const url = new URL(r.url);
          return (
            url.origin === location.origin &&
            !url.search &&
            artworkPath.test(url.pathname)
          );
        });
        // Keep memory bounded when the library has thousands of cached jackets.
        for (let i = 0; i < images.length; i += 8) {
          const sizes = await Promise.all(
            images.slice(i, i + 8).map(async (r) => {
              if (remove && (await cache.delete(r))) return null;
              const response = await cache.match(r);
              if (!response) return null;
              const length = Number(response.headers.get("content-length"));
              return length > 0 && !response.headers.has("content-encoding")
                ? length
                : (await response.blob()).size;
            }),
          );
          for (const size of sizes)
            if (size !== null) {
              bytes += size;
              n++;
            }
        }
      }
      total(n);
      set(n + " 张 · " + (bytes / 1048576).toFixed(2) + " MB");
    } catch {
      set("浏览器未开放缓存访问");
    } finally {
      busy(false);
    }
  }
  useEffect(() => {
    void measure();
  }, []);
  return (
    <>
      <div className="preference">
        图片缓存<b aria-live="polite">{status}</b>
      </div>
      <button
        className="preference"
        onClick={() => measure(true)}
        disabled={working || !count}
      >
        清除图片缓存
        <Trash2 size={17} />
      </button>
      <p>
        只清理按需下载的曲绘和徽章。内置评级图标、离线启动文件、成绩档案、收藏和账号连接都会保留。
      </p>
      <Install />
      <div className="plus">
        <details>
          <summary>隐私政策、使用协议与素材说明</summary>
          <p>
            仅上传本人或获授权的数据。请妥善保管令牌，禁止冒用身份或滥用查询服务。排行榜由玩家自愿公开，成绩未经官方核验。
          </p>
          <p>
            展示偏好、练习收藏与曲绘缓存留在浏览器。完整版使用 Cookie
            隔离访客档案和登录会话，服务器保存账号、密码摘要、设备信息、绑定邮箱、社交关系和上传记录。静态版仅在本机保存档案。发表谱面印象和回复后，所有访客均能看到用户名与正文。你可以删除自己的内容，删除主帖也会删除下方回复。
          </p>
          <p>
            上传记录保留至手动删除，可在上传记录中导出和删除。注销账号将清除站内账号与所属档案，已生成的备份依运营方轮换策略过期。请另行清除设备上的浏览器数据。
          </p>
          <p>
            授权、查询和上传会访问所选查分服务。曲绘与谱面由落雪、RainCore
            等提供。启用人机验证或邮件功能时会使用 Cloudflare Turnstile 或
            Resend。使用 GitHub 登录时，站点保存 GitHub 数字 ID
            和生成的用户名，授权令牌仅用于本次身份查询。统计参考
            CRITLOG，评级素材来自 maimai
            插件资源。音乐、图像与商标权利归原权利人。
          </p>
        </details>
      </div>
      <p>
        Quartz {import.meta.env.VITE_APP_VERSION} ·{" "}
        {showcase ? "静态预览" : "完整服务"}
      </p>
      {!showcase && <VersionCheck />}
    </>
  );
}
type Props = {
  profile: Profile;
  section: string;
  select: (s: string) => void;
  update: (p: Partial<Prefs>) => void;
  clearProfile: () => void;
  switchTo: (s: Source) => void;
  upload: () => void;
};
export function SettingsPage({
  profile: p,
  section,
  select,
  update,
  clearProfile,
  switchTo,
  upload,
}: Props) {
  const v = usePrefs();
  const [query, search] = useState(""),
    [error, fail] = useState("");
  const filtered = groups.filter((g) =>
    [g[1], g[2], g[4]]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const group = filtered.find((g) => g[0] === section) || filtered[0];
  const tab = group?.[0];
  const go = (s: string) => {
    search("");
    select(s);
  };
  const toggle = (key: keyof Prefs, title: string) => (
    <button
      className="preference"
      role="switch"
      aria-checked={!!v[key]}
      onClick={() => update({ [key]: !v[key] })}
    >
      {title}
      <span className={"switch " + (v[key] ? "on" : "")}>
        <i />
      </span>
    </button>
  );
  const choice = (
    key: keyof Prefs,
    title: string,
    items: readonly (string | number | boolean)[],
    names?: string[],
  ) => (
    <label className="preference">
      {title}
      <span className="prefSelect">
        <select
          aria-label={title}
          value={String(v[key])}
          onChange={(e) => update({ [key]: items[e.target.selectedIndex] })}
        >
          {items.map((x, i) => (
            <option value={String(x)} key={String(x)}>
              {names?.[i] ?? x}
            </option>
          ))}
        </select>
        <ChevronDown size={15} />
      </span>
    </label>
  );
  const name = v.name.trim() || p.name;
  const face = (
    <img
      alt="头像预览"
      src={portrait(p, v)}
      onError={(e) => {
        if (!e.currentTarget.src.endsWith("/dragon.webp"))
          e.currentTarget.src = "/dragon.webp";
      }}
    />
  );
  async function pickAvatar(file?: File) {
    if (!file) return;
    fail("");
    if (
      !/^image\/(png|jpeg|webp)$/.test(file.type) ||
      file.size > 8 * 1024 * 1024
    ) {
      fail("请选择 8 MB 以内的 PNG、JPEG 或 WebP 图片");
      return;
    }
    try {
      const img = await createImageBitmap(file),
        size = Math.min(img.width, img.height),
        c = document.createElement("canvas");
      c.width = c.height = 256;
      c.getContext("2d")!.drawImage(
        img,
        (img.width - size) / 2,
        (img.height - size) / 2,
        size,
        size,
        0,
        0,
        256,
        256,
      );
      img.close();
      update({ avatar: c.toDataURL("image/webp", 0.9) });
    } catch {
      fail("无法读取图片，请更换文件");
    }
  }
  return (
    <div className={"prefsLayout " + (section && group ? "inside" : "")}>
      <aside className="prefsSide">
        <button
          className="prefIdentity card"
          onClick={() => go("profile")}
          aria-label="编辑个人资料"
        >
          {face}
          <span>
            <strong>{name}</strong>
            <small>
              {p.source === "empty"
                ? "尚未载入成绩"
                : sources[p.source] + " · " + fmt(p.rating) + " RA"}
            </small>
          </span>
          <ChevronRight size={17} />
        </button>
        <div className="card prefList">
          <label className="prefSearch">
            <Search size={18} />
            <input
              type="search"
              placeholder="搜索设置"
              aria-label="搜索设置"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          {filtered.map(([id, title, summary, Icon]) => (
            <button
              key={id}
              aria-label={title}
              aria-current={id === tab ? "page" : undefined}
              onClick={() => go(id)}
            >
              <span className="prefGlyph">
                <Icon size={20} />
              </span>
              <span>
                <b>{title}</b>
                <small>{summary}</small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
          {!group && <p>没有找到相关设置</p>}
        </div>
      </aside>
      {group && (
        <motion.section
          className="card prefBody"
          key={tab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
        >
          <h2>
            <button aria-label="返回设置" onClick={() => go("")}>
              <ArrowLeft size={20} />
            </button>
            {group[1]}
          </h2>
          {tab === "account" && (
            <>
              <AccountPanel />
              <UploadLog />
              <WorkspaceSync />
              <div className="prefSources">
                {sourceIds.map((s) => (
                  <button key={s} onClick={() => switchTo(s)}>
                    <ServerIcon source={s} />
                    {sources[s]}
                    <ChevronRight size={16} />
                  </button>
                ))}
              </div>
              <button className="preference" onClick={upload}>
                导入或上传成绩
                <CloudUpload size={19} />
              </button>
              <ArchiveSettings profile={p} clearProfile={clearProfile} />
            </>
          )}
          {tab === "appearance" && (
            <>
              <div className="prefModes">
                {["light", "dark", "system"].map((s, i) => (
                  <button
                    aria-pressed={v.theme === s}
                    key={s}
                    onClick={() => update({ theme: s })}
                  >
                    <span className={"modePreview " + s}>
                      <i />
                      <i />
                      <i />
                    </span>
                    {["浅色", "深色", "跟随系统"][i]}
                  </button>
                ))}
              </div>
              <button
                className="dragonTheme"
                aria-pressed={v.accent === "dragon"}
                onClick={() =>
                  update({ accent: v.accent === "dragon" ? "blue" : "dragon" })
                }
              >
                <img src="/dragon.webp" alt="" />
                <span>
                  <strong>霜羽 · 白龙</strong>
                  <small>冰晶紫与月光银 · 深浅双色</small>
                </span>
                {v.accent === "dragon" ? <Check size={19} /> : "启用"}
              </button>
              <div className="preference swatches">
                主题色
                <span>
                  {[
                    ["blue", "钴蓝", "#245ce6"],
                    ["violet", "鸢尾紫", "#7552cb"],
                    ["teal", "松绿", "#007c76"],
                    ["rose", "玫瑰", "#b73b6c"],
                    [
                      "auto",
                      "随时间变色",
                      "conic-gradient(#245ce6,#b73b6c,#7552cb,#007c76,#245ce6)",
                    ],
                  ].map(([id, label, c]) => (
                    <button
                      aria-label={label}
                      title={label}
                      aria-pressed={v.accent === id}
                      style={{ background: c }}
                      key={id}
                      onClick={() => update({ accent: id })}
                    >
                      {v.accent === id && <Check size={17} />}
                    </button>
                  ))}
                </span>
              </div>
              <p>
                时间主题随本机时钟切换，凌晨鸢尾紫、上午松绿、下午钴蓝、夜间玫瑰。
              </p>
              {toggle("less", "减少动态效果")}
              <p>开启后减少页面过渡，并默认关闭播放器打击特效。</p>
            </>
          )}
          {tab === "profile" && (
            <>
              <div className="prefPlate">
                {face}
                <span>
                  <small>DX Rating · {fmt(p.rating)}</small>
                  <strong>{name}</strong>
                  <small>
                    {v.hideCode ? "已隐藏好友码" : p.code || "未提供好友码"}
                  </small>
                </span>
              </div>
              <label className="preference">
                显示昵称
                <input
                  type="text"
                  maxLength={22}
                  value={v.name}
                  placeholder={p.name}
                  onChange={(e) => update({ name: e.target.value })}
                />
              </label>
              <label className="preference avatarUpload">
                选择头像
                <Camera size={18} />
                <input
                  aria-label="选择头像"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    void pickAvatar(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              {error && <p role="alert">{error}</p>}
              {v.avatar ? (
                <button
                  className="preference"
                  onClick={() => update({ avatar: "" })}
                >
                  移除自定义头像
                  <Trash2 size={17} />
                </button>
              ) : (
                toggle("dragon", "优先使用白龙头像")
              )}
              {toggle("hideCode", "隐藏好友码")}
              <p>
                头像和昵称只用于本机各档案的名牌展示。清空昵称即可恢复原名，不会修改查分器账号。
              </p>
            </>
          )}
          {tab === "scores" && (
            <>
              {toggle("icons", "使用游戏成绩图标")}
              {toggle("marks", "显示连击和同步标记")}
              {choice(
                "digits",
                "达成率小数位",
                [2, 3, 4],
                ["2 位", "3 位", "4 位"],
              )}
              {choice("sort", "默认排序", scoreOrders)}
              {choice("grid", "Best 50 布局", [true, false], ["网格", "列表"])}
              <p>
                显示精度只影响页面上的数字。评级和 Rating 均使用原始成绩计算。
              </p>
            </>
          )}
          {tab === "player" && (
            <>
              <label className="preference speedPref">
                默认流速
                <input
                  type="range"
                  min={3}
                  max={9}
                  step=".5"
                  value={v.speed}
                  onChange={(e) => update({ speed: +e.target.value })}
                />
                <b>{v.speed.toFixed(1)}</b>
              </label>
              {choice(
                "rate",
                "默认播放速度",
                rates,
                rates.map((x) => x + "×"),
              )}
              {choice("mirror", "默认镜像", mirrors, mirrorNames)}
              {choice(
                "report",
                "默认分析页",
                [0, 1, 2, 3],
                ["物量", "技巧雷达", "谱面评价", "难点"],
              )}
              {toggle("stats", "显示统计信息")}
              {toggle("fx", "打击特效")}
              {toggle("mute", "默认静音")}
              <p>下次打开谱面时生效。缺少所选分析数据时，自动显示物量。</p>
            </>
          )}
          {tab === "cache" && <CacheInfo />}
        </motion.section>
      )}
    </div>
  );
}
