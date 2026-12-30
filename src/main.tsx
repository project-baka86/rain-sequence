import { validCatalog } from "../shared/catalogCheck";
import { checkpoint } from "./WorkspaceSync";

import { FlaskConical } from "lucide-react";
const Space = lazy(() => import("./Space").then((m) => ({ default: m.Space })));
const Coach = lazy(() => import("./Coach"));
const Lab = lazy(() => import("./Lab").then((m) => ({ default: m.Lab })));
import { SiteBanner } from "./Community";
import { AuthPage, AccountLink } from "./Auth";
import {
  Component,
  lazy,
  Suspense,
  useState,
  useEffect,
  useRef,
  useLayoutEffect,
  useMemo,
} from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import {
  LayoutGrid,
  Music4,
  Trophy,
  Library,
  CloudUpload,
  Moon,
  Sun,
  Settings as Cog,
  Search,
  LoaderCircle,
  Check,
  UsersRound,
  CirclePlay,
  UserRoundSearch,
  CircleAlert,
  ArrowUp,
} from "lucide-react";
import type { Profile, Source, Song } from "../shared/model";
import { sources } from "../shared/model";
import { Menu, ServerIcon, request, showcase, reduced } from "./ui";
import type { Details } from "./ui";
import { viewed } from "./Reports";
import "./plus.css";
import { Overview, Detail, Scores, Library as SongList } from "./Pages";
import { sourceIds, Query, Upload } from "./Dialogs";
import { QuickSearch, SavedContext } from "./discovery";
import "@fontsource-variable/exo-2/wght-italic.css";
import "@fontsource-variable/manrope/index.css";
import "./styles.css";
import "./polish.css";
import "./metal.css";
import { Preferences, readPrefs, type Prefs } from "./preferences";
import { SettingsPage } from "./SettingsPage";
import { Install } from "./Install";
import { ChartPlayer } from "./ChartPlayer";
import "./lab.css";
import "./frost.css";
import "./dark.css";
const pages = [
  "成绩总览",
  "成绩查询",
  "Best 50",
  "曲目库",
  "谱面预览",
  "实验室",
];
const icons = [LayoutGrid, Music4, Trophy, Library, CirclePlay, FlaskConical];
const hashes = [
  "overview",
  "scores",
  "best",
  "songs",
  "preview",
  "settings",
  "login",
  "register",
  "lab",
  "space",
  "train",
];
const current = () =>
  Math.max(0, hashes.indexOf(location.hash.slice(1).split("?")[0]));
const mode = () =>
  current() === 4
    ? location.hash.split("?")[1] || ""
    : new URLSearchParams(location.hash.split("?")[1]).get("show") || "";
const initial = (() => {
  try {
    return localStorage.getItem("archive");
  } catch {
    return null;
  }
})();
function rememberArchive(source?: "local" | "adx") {
  try {
    if (source) localStorage.setItem("archive", source);
    else localStorage.removeItem("archive");
  } catch {
    /* Storage may be blocked. The API action already succeeded. */
  }
}
function favorites(): number[] {
  try {
    const list = JSON.parse(localStorage.getItem("favorites") || "[]");
    return Array.isArray(list) ? list.filter(Number.isInteger) : [];
  } catch {
    return [];
  }
}
function App() {
  const [page, select] = useState(current),
    [filter, setFilter] = useState(mode),
    [prefs, setPrefs] = useState(readPrefs),
    [systemDark, setSystemDark] = useState(
      matchMedia("(prefers-color-scheme: dark)").matches,
    );
  const standalonePage = page === 6 || page === 7 || page === 9;
  const started = useRef(false);
  const night = prefs.theme === "system" ? systemDark : prefs.theme === "dark";
  const less = prefs.less;
  function update(patch: Partial<Prefs>) {
    const next = { ...prefs, ...patch };
    try {
      if (patch.accent || patch.theme) checkpoint();
      localStorage.setItem("maipulse.preferences", JSON.stringify(next));
      localStorage.setItem("best", next.grid ? "grid" : "list");
      setPrefs(next);
    } catch {
      notify("保存失败，请检查浏览器存储空间");
    }
  }
  const dark = (v: boolean) => update({ theme: v ? "dark" : "light" });
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const sync = () => setSystemDark(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  useLayoutEffect(() => {
    const apply = () => {
      const h = new Date().getHours();
      document.documentElement.dataset.accent =
        prefs.accent === "auto"
          ? h < 6
            ? "violet"
            : h < 12
              ? "teal"
              : h < 18
                ? "blue"
                : "rose"
          : prefs.accent;
    };
    apply();
    if (prefs.accent === "auto") {
      const timer = setInterval(apply, 60000);
      return () => clearInterval(timer);
    }
  }, [prefs.accent]);
  const [pendingArchive, restore] = useState<"local" | "adx">();
  const [profile, display] = useState<Profile>(),
    [source, choose] = useState<Source>(
      initial === "adx" || initial === "local"
        ? initial
        : showcase
          ? "local"
          : "lxns",
    );
  const [baseCatalog, load] = useState<Song[]>([]),
    [canCode, enable] = useState(false),
    [saved, save] = useState(favorites);
  const [catalogError, setCatalogError] = useState(false);
  const pendingCatalog = useRef(false);
  async function fetchCatalog() {
    if (pendingCatalog.current) return;
    pendingCatalog.current = true;
    setCatalogError(false);
    try {
      const data = await request<Song[]>("songs");
      if (!validCatalog(data)) throw Error("曲库数据不完整");
      load(data);
    } catch {
      setCatalogError(true);
    } finally {
      pendingCatalog.current = false;
    }
  }
  useEffect(() => {
    if (!catalogError || standalonePage) return;
    const retry = () => void fetchCatalog();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [catalogError, standalonePage]);
  const [aliases, setAliases] = useState(new Map<number, string[]>());
  useEffect(() => {
    if (showcase || standalonePage) return;
    let generation = 0;
    async function sync() {
      const current = ++generation;
      try {
        const data = await request<{
          rows: { accepted: boolean; songId: number; alias: string }[];
        }>("aliases");
        if (current !== generation) return;
        const next = new Map<number, string[]>();
        for (const row of data.rows)
          if (row.accepted)
            next.set(row.songId, [...(next.get(row.songId) || []), row.alias]);
        setAliases(next);
      } catch {
        /* Built-in aliases remain available offline. */
      }
    }
    void sync();
    window.addEventListener("aliases-changed", sync);
    window.addEventListener("focus", sync);
    return () => {
      generation++;
      window.removeEventListener("aliases-changed", sync);
      window.removeEventListener("focus", sync);
    };
  }, [standalonePage]);
  const catalog = useMemo(
    () =>
      aliases.size
        ? baseCatalog.map((s) =>
            aliases.has(s.id)
              ? {
                  ...s,
                  aliases: [
                    ...new Set([...(s.aliases || []), ...aliases.get(s.id)!]),
                  ],
                }
              : s,
          )
        : baseCatalog,
    [baseCatalog, aliases],
  );
  const [modal, open] = useState(""),
    [detail, inspect] = useState<Details>(),
    [message, toast] = useState(""),
    [busy, wait] = useState(false),
    [raised, scroll] = useState(false);
  const timer = useRef(0),
    sequence = useRef(0);
  const notify = (msg: string) => {
    toast(msg);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => toast(""), 3000);
  };
  const close = () => open("");
  const go = (index: number, show = "") => {
    if (index === 4 && index === page) return;
    const hash =
      hashes[index] + (show ? "?show=" + encodeURIComponent(show) : "");
    if (location.hash !== "#" + hash) history.pushState(null, "", "#" + hash);
    open("");
    inspect(undefined);
    select(index);
    setFilter(show);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  useEffect(() => {
    if (
      page > 3 ||
      modal ||
      detail ||
      busy ||
      !matchMedia("(pointer: coarse)").matches
    )
      return;
    let start: Touch | undefined;
    function begin(e: TouchEvent) {
      start = undefined;
      if (
        e.touches.length !== 1 ||
        !(e.target instanceof Element) ||
        !e.target.closest("main") ||
        e.target.closest(
          "button,a,input,textarea,select,dialog,summary,canvas,svg,[role=slider],[role=button]",
        )
      )
        return;
      for (
        let el: Element | null = e.target;
        el && el !== document.body;
        el = el.parentElement
      )
        if (
          el.scrollWidth > el.clientWidth + 2 &&
          /scroll|auto/.test(getComputedStyle(el).overflowX)
        )
          return;
      const t = e.touches[0];
      if (t.clientX > 32 && t.clientX < innerWidth - 32) start = t;
    }
    function end(e: TouchEvent) {
      const t = e.changedTouches[0],
        s = start;
      start = undefined;
      if (
        !s ||
        !t ||
        t.identifier !== s.identifier ||
        document.querySelector("dialog[open]")
      )
        return;
      const dx = t.clientX - s.clientX;
      if (Math.abs(dx) > 100 && Math.abs(t.clientY - s.clientY) < 40) {
        const next = page - Math.sign(dx);
        if (next >= 0 && next < 4) go(next);
      }
    }
    window.addEventListener("touchstart", begin, { passive: true });
    window.addEventListener("touchend", end);
    return () => {
      window.removeEventListener("touchstart", begin);
      window.removeEventListener("touchend", end);
    };
  }, [page, modal, detail, busy]);
  function present(p: Profile, stay = false, fallback?: "local" | "adx") {
    restore(fallback);
    if (p.source !== "empty") viewed.set(p.source, p);
    display(p);
    close();
    if (p.source === "adx" || p.source === "local") rememberArchive(p.source);
    else if (!fallback) rememberArchive();
    choose(
      fallback ??
        (p.source === "empty" ? (showcase ? "local" : "lxns") : p.source),
    );
    if (!stay) go(0);
  }
  function clearProfile(stay = false, pending?: "local" | "adx") {
    sequence.current++;
    wait(false);
    present(
      {
        source: "empty",
        name: "未选择档案",
        code: "",
        updated: "",
        scores: [],
        recent: [],
        old: [],
        fresh: [],
        trend: [],
        rating: 0,
        oldTotal: 0,
        newTotal: 0,
      },
      stay,
      pending,
    );
  }
  async function lookup(
    id: string,
    mode: string,
    token?: string,
    s: Source = source,
    stay = false,
  ) {
    const run = ++sequence.current;
    wait(true);
    try {
      const data = await request<Profile>(
        "query",
        { source: s, id, mode },
        token,
      );
      if (run === sequence.current) {
        present(data, stay || page === 10);
        if (!stay) notify("已切换至 " + data.name);
      }
    } finally {
      if (run === sequence.current) wait(false);
    }
  }
  useEffect(() => {
    if (
      page > 2 ||
      modal ||
      busy ||
      !profile ||
      !(
        profile.source === "local" ||
        profile.source === "adx" ||
        profile.source === "empty"
      )
    )
      return;
    const source = profile.source;
    let origin: Touch | undefined;
    function cancel() {
      origin = undefined;
    }
    function begin(e: TouchEvent) {
      origin =
        scrollY <= 0 &&
        e.touches.length === 1 &&
        !document.querySelector("dialog[open]")
          ? e.touches[0]
          : undefined;
    }
    function refresh(e: TouchEvent) {
      const start = origin;
      cancel();
      const end = e.changedTouches[0];
      if (
        !start ||
        !end ||
        start.identifier !== end.identifier ||
        e.touches.length ||
        scrollY > 0 ||
        document.querySelector("dialog[open]")
      )
        return;
      const dy = end.clientY - start.clientY;
      if (dy <= 110 || dy <= Math.abs(end.clientX - start.clientX)) return;
      if (pendingArchive) {
        void loadArchive(pendingArchive);
      } else if (source === "empty") {
        return;
      } else {
        const pending = lookup("", "", undefined, source, true);
        const run = sequence.current;
        void pending.then(
          () => {
            if (run === sequence.current) notify("成绩已刷新");
          },
          (e) => {
            if (run === sequence.current) notify(e.message);
          },
        );
      }
    }
    window.addEventListener("touchstart", begin, { passive: true });
    window.addEventListener("touchend", refresh);
    window.addEventListener("touchcancel", cancel);
    return () => {
      window.removeEventListener("touchstart", begin);
      window.removeEventListener("touchend", refresh);
      window.removeEventListener("touchcancel", cancel);
    };
  }, [page, profile, modal, busy, pendingArchive]);
  async function loadArchive(s: "local" | "adx") {
    const pending = lookup("", "", undefined, s, true);
    const run = sequence.current;
    try {
      await pending;
    } catch (e) {
      if (run !== sequence.current) return;
      const missing = /暂无存档|还没有此档案/.test((e as Error).message);
      if (missing) {
        restore(undefined);
        rememberArchive();
        if (profile) notify((e as Error).message);
      } else restore(s);
      if (!profile) clearProfile(true, missing ? undefined : s);
      else if (!missing) notify("档案仍无法读取，请稍后重试。");
    }
  }
  async function switchTo(s: Source) {
    choose(s);
    if (s === "lxns" || s === "df") {
      open("query");
      return;
    }
    try {
      await lookup("", "", undefined, s, page === 10);
    } catch (e) {
      if (/暂无存档|还没有此档案/.test((e as Error).message)) open("upload");
      else notify((e as Error).message);
    }
  }
  useEffect(() => {
    if (standalonePage || started.current) return;
    started.current = true;
    const returned = new URLSearchParams(location.hash.split("?")[1]);
    const via = returned.get("auth"),
      result = returned.get("result");
    if (!showcase && (via === "lxns" || via === "df") && result) {
      history.replaceState(null, "", "#overview");
      const reconnect = async (msg: string) => {
        clearProfile(true);
        choose(via);
        open("query");
        notify(msg);
      };
      if (result === "read" || result === "write") {
        lookup("", "oauth", undefined, via)
          .then(() => {
            if (result === "write") open("upload");
          })
          .catch((e) => reconnect((e as Error).message));
      } else
        void reconnect(
          result === "denied"
            ? "已取消授权"
            : result === "scope"
              ? "未获得所需权限"
              : result === "invalid"
                ? "授权请求无效或已过期"
                : "授权失败，请检查应用配置",
        );
    } else if (initial === "adx" || initial === "local")
      void loadArchive(initial);
    else clearProfile(true);
    void fetchCatalog();
    request<{ friendCode: boolean }>("config")
      .then((r) => enable(r.friendCode))
      .catch(() => {});
  }, [standalonePage]);
  useEffect(() => {
    const change = () => {
      close();
      inspect(undefined);
      select(current());
      setFilter(mode());
      window.scrollTo({ top: 0 });
    };
    const shortcut = (e: KeyboardEvent) => {
      if ([6, 7, 9].includes(current()) || e.defaultPrevented || e.repeat)
        return;
      if (
        document.querySelector("dialog[open]") ||
        e.isComposing ||
        !(e.target instanceof Element) ||
        e.target.matches("input,textarea,select") ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      )
        return;
      if (
        !e.altKey &&
        ((!e.ctrlKey && !e.metaKey && e.key === "/") ||
          ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k"))
      ) {
        e.preventDefault();
        open("find");
      }
    };
    const ripple = (e: PointerEvent) => {
      const btn = (e.target as HTMLElement).closest("button");
      if (!btn || btn.disabled || reduced() || e.button !== 0) return;
      const rect = btn.getBoundingClientRect(),
        size = Math.max(rect.width, rect.height) * 2;
      btn.style.setProperty("--rx", e.clientX - rect.left - size / 2 + "px");
      btn.style.setProperty("--ry", e.clientY - rect.top - size / 2 + "px");
      btn.style.setProperty("--rs", size + "px");
      btn.classList.remove("water");
      void btn.offsetWidth;
      btn.classList.add("water");
    };
    function track() {
      scroll(window.scrollY > 380);
    }
    window.addEventListener("scroll", track, { passive: true });
    window.addEventListener("hashchange", change);
    window.addEventListener("keydown", shortcut);
    window.addEventListener("pointerdown", ripple);
    return () => {
      window.removeEventListener("scroll", track);
      window.removeEventListener("hashchange", change);
      window.removeEventListener("keydown", shortcut);
      window.removeEventListener("pointerdown", ripple);
    };
  }, []);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = night ? "dark" : "light";
    document
      .querySelector("meta[name=theme-color]")
      ?.setAttribute("content", night ? "#171b22" : "#dce2ea");
    document.documentElement.classList.toggle("less", less);
    try {
      localStorage.setItem("theme", night ? "dark" : "light");
      localStorage.setItem("reduce", less ? "1" : "0");
    } catch {
      /* Keep in-memory preferences for this visit. */
    }
  }, [night, less]);
  function changeTheme(btn: HTMLButtonElement) {
    if (!document.startViewTransition || reduced()) {
      dark(!night);
      return;
    }
    const rect = btn.getBoundingClientRect(),
      x = rect.left + rect.width / 2,
      y = rect.top + rect.height / 2,
      end = Math.hypot(
        Math.max(x, innerWidth - x),
        Math.max(y, innerHeight - y),
      );
    const transition = document.startViewTransition(() =>
      flushSync(() => dark(!night)),
    );
    transition.ready
      .then(() =>
        document.documentElement.animate(
          {
            clipPath: [0, end].map(
              (r) => "circle(" + r + "px at " + x + "px " + y + "px)",
            ),
          },
          {
            duration: 470,
            easing: "cubic-bezier(.22,.72,.16,1)",
            pseudoElement: "::view-transition-new(root)",
          },
        ),
      )
      .catch(() => {});
  }
  function toggle(id: number) {
    const list = saved.includes(id)
      ? saved.filter((v) => v !== id)
      : [id, ...saved];
    try {
      checkpoint();
      localStorage.setItem("favorites", JSON.stringify(list));
      save(list);
      notify(list.includes(id) ? "已加入练习清单" : "已取消收藏");
    } catch {
      notify("无法保存，请检查浏览器存储权限。");
    }
  }
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === "mai-account-change") location.reload();
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  if (page === 9)
    return (
      <Preferences.Provider value={prefs}>
        <Suspense fallback={<p>正在加载玩家空间…</p>}>
          <Space token={filter} />
        </Suspense>
      </Preferences.Provider>
    );
  if (page === 6 || page === 7)
    return (
      <MotionConfig reducedMotion={less ? "always" : "user"}>
        <AuthPage key={page} register={page === 7} />
      </MotionConfig>
    );
  const needsCatalog = [3, 4, 10].includes(page);
  const catalogStatus =
    !catalog.length &&
    (catalogError ? (
      <div className="catalogStatus" role="alert">
        <CircleAlert size={18} />
        曲库暂时无法加载
        <button className="textButton" onClick={fetchCatalog}>
          重试加载曲库
        </button>
      </div>
    ) : (
      <div className="catalogStatus" role="status">
        <LoaderCircle size={18} className="spin" />
        正在加载曲库…
      </div>
    ));
  const showSearch = page === 0 || page === 2;
  return (
    <Preferences.Provider value={prefs}>
      <MotionConfig reducedMotion={less ? "always" : "user"}>
        <SavedContext.Provider value={{ saved, toggle }}>
          <header>
            <div className="topbar wrap">
              <button
                className="logo"
                aria-label="Quartz 首页"
                onClick={() => go(0)}
              >
                <img src="/nether-quartz.png" width={32} height={32} alt="" />
                <img className="quartzWord" src="/logo.svg" alt="Quartz" />
              </button>
              <nav aria-label="主导航">
                {pages.map((label, slot) => {
                  const i = slot === 5 ? 8 : slot;
                  const Icon = icons[slot];
                  return (
                    <button
                      key={label}
                      onClick={() => go(i)}
                      className={i === page ? "active" : ""}
                      aria-current={i === page ? "page" : undefined}
                    >
                      {i === page && (
                        <motion.i
                          className="navHighlight"
                          layoutId="nav"
                          transition={{
                            type: "spring",
                            stiffness: 460,
                            damping: 34,
                          }}
                        />
                      )}
                      <Icon size={19} strokeWidth={i === page ? 2.35 : 2} />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="tools">
                <AccountLink />
                <Install compact />
                <button
                  className="iconBtn"
                  aria-label={night ? "浅色模式" : "深色模式"}
                  title="切换主题"
                  onClick={(e) => changeTheme(e.currentTarget)}
                >
                  <motion.span
                    key={String(night)}
                    initial={{ rotate: -95, scale: 0.5 }}
                    animate={{ rotate: 0, scale: 1 }}
                  >
                    {night ? <Sun /> : <Moon />}
                  </motion.span>
                </button>
                <button
                  className="iconBtn settingsBtn"
                  title="偏好设置"
                  aria-label="偏好设置"
                  aria-current={page === 5 ? "page" : undefined}
                  onClick={() => go(5)}
                >
                  <Cog />
                </button>
                <button
                  className="primary upload"
                  aria-label="上传成绩"
                  onClick={() => open("upload")}
                >
                  <CloudUpload size={20} />
                  上传成绩
                </button>
              </div>
            </div>
          </header>
          <main className="wrap">
            <SiteBanner />
            <div className={"pageBar " + (showSearch ? "withSearch" : "")}>
              <div className="pageHeading">
                <h1>
                  {page === 10
                    ? "训练中心"
                    : page === 5
                      ? "设置"
                      : pages[page === 8 ? 5 : page]}
                </h1>
                {profile &&
                  profile.source !== "empty" &&
                  (page < 4 || page === 10) && (
                    <span className="dataBadge">
                      <i />
                      {sources[profile.source]}
                    </span>
                  )}
              </div>
              <div className="actionBar">
                {showSearch && (
                  <button
                    type="button"
                    className="quickOpen"
                    onClick={() => open("find")}
                    aria-label="快速搜索"
                  >
                    <Search size={19} />
                    搜索曲名、别名或 ID <kbd>/</kbd>
                  </button>
                )}
                {page === 5 ? (
                  <button className="textButton" onClick={() => go(0)}>
                    返回总览
                  </button>
                ) : page === 4 ? (
                  <button
                    className="primary changeMusic"
                    onClick={() => open("find")}
                  >
                    <Search size={18} />
                    切换曲目
                  </button>
                ) : (
                  <Menu
                    cls="servers"
                    label={
                      <>
                        {busy ? (
                          <LoaderCircle size={18} className="spin" />
                        ) : showcase ? (
                          <UsersRound size={18} />
                        ) : (
                          <UserRoundSearch size={18} />
                        )}
                        {showcase ? "切换档案" : "查询玩家"}
                      </>
                    }
                    value={profile?.source || ""}
                    onPick={(s) =>
                      s === "account" ? go(5, "account") : switchTo(s as Source)
                    }
                    items={[
                      [
                        "account",
                        <>
                          <UsersRound size={18} />
                          账号与登录
                        </>,
                      ],
                      ...sourceIds.map((s): [string, React.ReactNode] => [
                        s,
                        <>
                          <ServerIcon source={s} />
                          {sources[s]}
                        </>,
                      ]),
                    ]}
                  />
                )}
              </div>
            </div>
            {pendingArchive && profile?.source === "empty" && (
              <div className="catalogStatus" role="status">
                {sources[pendingArchive]}暂时无法读取。请检查连接后重试。
                <button
                  className="textButton"
                  disabled={busy}
                  onClick={() => loadArchive(pendingArchive)}
                >
                  {busy ? "正在读取档案…" : "重新读取档案"}
                </button>
              </div>
            )}
            {profile &&
              (catalogError || needsCatalog) &&
              modal !== "find" &&
              catalogStatus}
            {!profile ? (
              <div className="skeleton" aria-label="正在加载成绩" role="status">
                <i />
                <i />
                <i />
              </div>
            ) : profile.source === "empty" && (page < 3 || page === 10) ? (
              <section className="card archiveStart">
                <h2>选择成绩档案</h2>
                <p>
                  {showcase
                    ? "在此设备导入成绩，查看 Best 50 和练习建议。"
                    : "查询已有成绩，或导入文件建立档案。登录后可跨设备使用本地和 AstroDX 档案。"}
                </p>
                <div>
                  {sourceIds.map((s) => (
                    <button
                      type="button"
                      key={s}
                      disabled={busy}
                      aria-label={"打开" + sources[s]}
                      onClick={() => switchTo(s)}
                    >
                      <ServerIcon source={s} />
                      {sources[s]}
                    </button>
                  ))}
                </div>
                <button
                  className="primary"
                  onClick={() => {
                    choose("local");
                    open("upload");
                  }}
                >
                  <CloudUpload size={18} />
                  导入成绩文件
                </button>
                <button className="textButton" onClick={() => go(3)}>
                  浏览曲目库
                </button>
              </section>
            ) : (
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={
                    page +
                    profile.updated +
                    (page >= 4 && page !== 8 ? "" : filter)
                  }
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6, transition: { duration: 0.1 } }}
                  transition={{ duration: 0.36, ease: [0.2, 0.85, 0.2, 1] }}
                >
                  {needsCatalog && !catalog.length ? null : page === 10 ? (
                    <Suspense fallback={<p>正在生成训练方案…</p>}>
                      <Coach
                        upload={() => open("upload")}
                        p={profile}
                        catalog={catalog}
                        inspect={inspect}
                      />
                    </Suspense>
                  ) : page === 8 ? (
                    <Suspense fallback={<p>正在加载实验室…</p>}>
                      <Lab
                        p={profile}
                        catalog={catalog}
                        inspect={inspect}
                        initial={filter}
                      />
                    </Suspense>
                  ) : page === 5 ? (
                    <SettingsPage
                      profile={profile}
                      section={filter}
                      select={(s) => go(5, s)}
                      update={update}
                      clearProfile={() => {
                        viewed.clear();
                        return clearProfile();
                      }}
                      switchTo={switchTo}
                      upload={() => open("upload")}
                    />
                  ) : page === 4 ? (
                    <ChartPlayer
                      catalog={catalog}
                      search={filter}
                      find={() => open("find")}
                    />
                  ) : page === 0 ? (
                    <Overview
                      catalog={catalog}
                      profile={profile}
                      inspect={inspect}
                      notify={notify}
                      onAll={() => go(1, "recent")}
                      onBest={(fresh) => go(2, fresh ? "fresh" : "")}
                      onGrade={(grade) => go(1, grade)}
                    />
                  ) : page === 3 ? (
                    <SongList
                      profile={profile}
                      catalog={catalog}
                      inspect={inspect}
                    />
                  ) : (
                    <Scores
                      profile={profile}
                      inspect={inspect}
                      best={page === 2}
                      initial={filter}
                      catalog={catalog}
                      onGrid={(grid) => update({ grid })}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            )}
            <footer>
              Quartz <span>·</span> 舞萌 DX 查分器
              {showcase && (
                <>
                  <span>·</span>本机预览
                </>
              )}
            </footer>
          </main>
          {profile && modal === "find" && (
            <QuickSearch
              catalogStatus={catalogStatus}
              playing={page === 4}
              catalog={catalog}
              profile={profile}
              inspect={inspect}
              onClose={close}
            />
          )}
          {modal === "upload" && (
            <Upload
              initial={source}
              onClose={close}
              done={(msg, p) => {
                close();
                if (p) present(p, page === 10);
                notify(msg);
              }}
            />
          )}
          {modal === "query" && (
            <Query
              source={source}
              initial=""
              lookup={lookup}
              onClose={close}
              canCode={canCode}
              reason=""
            />
          )}
          {detail && profile && (
            <Detail
              data={detail}
              catalog={catalog}
              profile={profile}
              onClose={() => inspect(undefined)}
            />
          )}
          <AnimatePresence>
            {raised && (
              <motion.button
                key="top"
                className="toTop"
                aria-label="回到顶部"
                onClick={() =>
                  window.scrollTo({
                    top: 0,
                    behavior: reduced() ? "instant" : "smooth",
                  })
                }
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0 }}
              >
                <ArrowUp />
              </motion.button>
            )}
            {message && (
              <motion.div
                role="status"
                key={message}
                className="snack"
                initial={{ y: 28, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 22, opacity: 0 }}
              >
                <Check size={17} />
                {message}
              </motion.div>
            )}
          </AnimatePresence>
        </SavedContext.Provider>
      </MotionConfig>
    </Preferences.Provider>
  );
}
class AppBoundary extends Component<{ children: React.ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="card archiveStart" role="alert">
        <h2>页面加载失败</h2>
        <p>
          请检查网络后重新加载。如果刚提交过成绩，请先查看上传记录，避免重复上传。
        </p>
        <button className="primary" onClick={() => location.reload()}>
          重新加载
        </button>
        <a className="textButton" href="/">
          返回首页
        </a>
      </main>
    );
  }
}
createRoot(document.getElementById("root")!).render(
  <AppBoundary>
    <App />
  </AppBoundary>,
);
