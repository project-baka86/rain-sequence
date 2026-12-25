import { useState, useEffect, useRef } from "react";
import { request, showcase } from "./ui";
import { difficulties } from "../shared/model";
import "./plus.css";
type Me = {
  id: string;
  name: string;
  admin: boolean;
  mail: boolean;
  email: string;
  api: boolean;
  share: number;
  bio: string;
  devices: { current: number; agent: string; id: number; expires: number }[];
  friends: { name: string; received: number; sent: number; bio: string }[];
};
type Site = { notice: string; closed: boolean; captcha: string; mail: boolean };
type Admin = Site & {
  recent: { at: string; name: string }[];
  upstream: Record<string, { time: string; status: number }>;
  errors: number;
  uptime: number;
  rss: number;
  count: number;
  users: { id: string; name: string; blocked: number }[];
};
type Duel = {
  title: string;
  index: number;
  type: string;
  you: number;
  other: number;
};
export function SiteBanner() {
  const [notice, set] = useState("");
  useEffect(() => {
    if (!showcase)
      request<Site>("site")
        .then((v) => set(v.notice))
        .catch(() => {});
  }, []);
  return notice ? (
    <div className="siteAccount" role="status">
      {notice}
    </div>
  ) : null;
}
export function Captcha() {
  const node = useRef<HTMLDivElement>(null);
  const [text, set] = useState("");
  useEffect(() => {
    if (showcase) return;
    let live = true;
    request<Site>("site")
      .then((s) => {
        if (!live || !node.current) return;
        if (s.closed) set("当前暂停注册");
        else if (s.captcha) {
          const load = () => {
            const api = (
              window as Window & {
                turnstile?: { render: (e: HTMLElement, v: object) => void };
              }
            ).turnstile;
            if (node.current && live && api)
              api.render(node.current, {
                sitekey: s.captcha,
                size: "flexible",
              });
          };
          if ("turnstile" in window) load();
          else {
            const script = document.createElement("script");
            script.src =
              "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
            script.onload = load;
            script.onerror = () => set("人机验证加载失败");
            document.head.append(script);
          }
        }
      })
      .catch(() => set("暂时无法读取注册状态"));
    return () => {
      live = false;
    };
  }, []);
  return (
    <>
      <div ref={node} />
      {text && <small>{text}</small>}
    </>
  );
}
export function Recovery() {
  const [open, toggle] = useState(false),
    [status, set] = useState(""),
    [email, mail] = useState(""),
    [code, pin] = useState(""),
    [next, change] = useState("");
  async function send(reset: boolean) {
    try {
      await request("security/" + (reset ? "reset" : "recover"), {
        email,
        code,
        next,
      });
      set(
        reset
          ? "密码已重置，请重新登录"
          : "如果邮箱已绑定，将收到 10 分钟内有效的验证码。",
      );
      change("");
    } catch (e) {
      set((e as Error).message);
    }
  }
  return (
    <div className="plus">
      <button onClick={() => toggle(!open)}>忘记密码</button>
      {open && (
        <>
          <input
            placeholder="已绑定邮箱"
            type="email"
            value={email}
            onChange={(e) => mail(e.target.value)}
          />
          <button onClick={() => send(false)}>发送验证码</button>
          <input
            placeholder="邮件验证码"
            value={code}
            onChange={(e) => pin(e.target.value)}
          />
          <input
            type="password"
            autoComplete="new-password"
            placeholder="新密码，至少 10 位"
            value={next}
            onChange={(e) => change(e.target.value)}
          />
          <button onClick={() => send(true)}>重置密码</button>
          <p role="status">{status}</p>
        </>
      )}
    </div>
  );
}
function AdminPanel() {
  const [a, set] = useState<Admin>(),
    [notice, edit] = useState(""),
    [closed, stop] = useState(false),
    [query, find] = useState(""),
    [msg, status] = useState("");
  async function send(action: string, id?: string, block?: boolean) {
    try {
      const data = await request<Admin>("admin", {
        action,
        id,
        block,
        query,
        notice,
        closed,
      });
      set(data);
      edit(data.notice);
      stop(data.closed);
      status(action === "site" ? "已保存" : "");
    } catch (e) {
      status((e as Error).message);
    }
  }
  useEffect(() => {
    send("read");
  }, []);
  return (
    <div>
      {msg}
      {a && (
        <>
          <p>
            {a.count} 个账号 · 运行 {Math.floor(a.uptime / 60)} 分钟 · 内存{" "}
            {a.rss} MB · 服务错误 {a.errors} 次
          </p>
          <details>
            <summary>上游最近响应与服务异常</summary>
            <button onClick={() => send("read")}>刷新</button>
            {["水鱼", "落雪"].map((k) => (
              <p key={k}>
                {k} ·{" "}
                {a.upstream[k]
                  ? (a.upstream[k].status || "连接失败") +
                    " / " +
                    new Date(a.upstream[k].time).toLocaleString()
                  : "暂无请求"}
              </p>
            ))}
            {a.recent.map((x, i) => (
              <p key={i}>
                {new Date(x.at).toLocaleString()} · {x.name}
              </p>
            ))}
          </details>
          <p>
            邮件 {a.mail ? "已配置" : "未配置"} · Turnstile{" "}
            {a.captcha ? "已配置" : "未配置"}
          </p>
          <input
            value={notice}
            placeholder="站点公告"
            maxLength={300}
            onChange={(e) => edit(e.target.value)}
          />
          <label>
            <input
              type="checkbox"
              checked={closed}
              onChange={(e) => stop(e.target.checked)}
            />{" "}
            暂停注册
          </label>
          <button onClick={() => send("site")}>保存站点设置</button>
          <input
            placeholder="按用户名查询"
            value={query}
            onChange={(e) => find(e.target.value)}
          />
          <button onClick={() => send("read")}>查询用户</button>
          {a.users.map((u) => (
            <div className="preference" key={u.id}>
              {u.name}
              <button
                onClick={() => {
                  if (
                    confirm((u.blocked ? "解封" : "封禁") + " " + u.name + "？")
                  )
                    send("block", u.id, !u.blocked);
                }}
              >
                {u.blocked ? "解封" : "封禁"}
              </button>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
export function Community() {
  const [u, set] = useState<Me>(),
    [status, tell] = useState(""),
    [password, pw] = useState(""),
    [next, change] = useState(""),
    [email, mail] = useState(""),
    [code, pin] = useState(""),
    [bio, edit] = useState(""),
    [share, consent] = useState(false),
    [friend, find] = useState(""),
    [board, rank] = useState<{ name: string; rating: number; bio: string }[]>(),
    [duel, versus] = useState<Duel[]>(),
    [token, key] = useState(""),
    [panel, tab] = useState("");
  async function refresh() {
    try {
      const m = await request<Me>("me");
      set(m);
      edit(m.bio);
      consent(!!m.share);
    } catch (e) {
      tell((e as Error).message);
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  async function send(path: string, body: object = {}) {
    try {
      if (path === "battle") {
        versus(await request<Duel[]>("battle", body));
        return;
      }
      if (path === "board") {
        rank(await request("board"));
        return;
      }
      const r = await request<{ token?: string }>("security/" + path, body);
      if (path === "password" || path === "delete") {
        if (path === "delete") localStorage.removeItem("archive");
        localStorage.setItem("mai-account-change", String(Date.now()));
        location.replace("#login");
        location.reload();
        return;
      }
      pw("");
      key(r.token || "");
      pin("");
      versus(undefined);
      rank(undefined);
      tell(path === "bind" ? "验证码已发送" : "已保存");
      await refresh();
    } catch (e) {
      tell((e as Error).message);
    }
  }
  const pass = (
    <input
      type="password"
      placeholder="当前密码"
      autoComplete="current-password"
      value={password}
      onChange={(e) => pw(e.target.value)}
    />
  );
  return (
    <div className="plus">
      {u && (
        <>
          {[
            "账号安全",
            "个人空间",
            "好友对战",
            "开放 API",
            ...(u.admin ? ["管理后台"] : []),
          ].map((x) => (
            <button
              key={x}
              aria-pressed={x === panel}
              onClick={() => {
                tab(x === panel ? "" : x);
                pw("");
                change("");
                key("");
                tell("");
              }}
            >
              {x}
            </button>
          ))}
          {panel === "账号安全" && (
            <section>
              <p>账号 ID（用于配置管理员）</p>
              <code>{u.id}</code>
              {pass}
              <input
                placeholder="新密码，至少 10 位"
                type="password"
                autoComplete="new-password"
                value={next}
                onChange={(e) => change(e.target.value)}
              />
              <button onClick={() => send("password", { password, next })}>
                修改密码并退出所有设备
              </button>
              {u.mail ? (
                <>
                  <p>已验证邮箱 · {u.email || "尚未绑定"}</p>
                  <input
                    type="email"
                    placeholder="新邮箱"
                    value={email}
                    onChange={(e) => mail(e.target.value)}
                  />
                  <button onClick={() => send("bind", { email, password })}>
                    发送验证码
                  </button>
                  <input
                    placeholder="邮箱验证码"
                    value={code}
                    onChange={(e) => pin(e.target.value)}
                  />
                  <button onClick={() => send("verify", { code })}>
                    确认绑定
                  </button>
                </>
              ) : (
                <p>本站未配置邮件验证和找回服务。</p>
              )}
              <h3>登录设备</h3>
              {u.devices.map((d) => (
                <div key={d.id}>
                  <small>
                    {d.agent || "未知设备"} ·{" "}
                    {new Date(d.expires).toLocaleDateString()} 到期
                  </small>
                  {d.current ? (
                    "当前设备"
                  ) : (
                    <button onClick={() => send("revoke", { device: d.id })}>
                      退出此设备
                    </button>
                  )}
                </div>
              ))}
              <button
                className="danger"
                onClick={() => {
                  const confirm = prompt(
                    "将删除账号、档案、历史、好友关系与密钥。备份按保留策略到期。请输入用户名确认注销",
                  );
                  if (confirm === u.name) send("delete", { password, confirm });
                }}
              >
                注销账号
              </button>
            </section>
          )}
          {panel === "个人空间" && (
            <section>
              <h3>{u.name}</h3>
              <input
                placeholder="好友可见签名"
                value={bio}
                maxLength={80}
                onChange={(e) => edit(e.target.value)}
              />
              <label>
                <input
                  type="checkbox"
                  checked={share}
                  onChange={(e) => consent(e.target.checked)}
                />{" "}
                在站内排行榜公开用户名、签名和本地 Rating
              </label>
              <button onClick={() => send("profile", { bio, share })}>
                保存资料
              </button>
              <button onClick={() => send("board")}>查看排行榜</button>
              {board && <p>自报成绩 · 前 100 名 · {board.length} 人</p>}
              {board?.map((r, i) => (
                <p key={r.name}>
                  {i + 1}. {r.name}　{r.rating} RA　{r.bio}
                </p>
              ))}
            </section>
          )}
          {panel === "好友对战" && (
            <section>
              <p>互加后双方可比较本地档案共同谱面的最佳达成率。</p>
              <input
                placeholder="好友用户名"
                value={friend}
                onChange={(e) => find(e.target.value)}
              />
              <button onClick={() => send("friend", { name: friend })}>
                添加好友
              </button>
              {u.friends.map((f) => (
                <div key={f.name}>
                  {f.name} · {f.bio}{" "}
                  {f.sent && f.received ? (
                    <button onClick={() => send("battle", { name: f.name })}>
                      对战
                    </button>
                  ) : f.received ? (
                    <button onClick={() => send("friend", { name: f.name })}>
                      接受
                    </button>
                  ) : (
                    "等待接受"
                  )}
                  <button onClick={() => send("remove", { name: f.name })}>
                    移除
                  </button>
                </div>
              ))}
              {duel && (
                <>
                  <p>
                    {duel.length} 张共同谱面 · 我胜{" "}
                    {duel.filter((x) => x.you > x.other).length} · 平{" "}
                    {duel.filter((x) => x.you === x.other).length}
                  </p>
                  {duel.map((x, i) => (
                    <p key={i}>
                      {x.title} {x.type} {difficulties[x.index]} · {x.you}% /{" "}
                      {x.other}%
                    </p>
                  ))}
                </>
              )}
            </section>
          )}
          {panel === "开放 API" && (
            <section>
              <p>
                插件只读接口 GET /api/v1/scores/local 或 adx，使用
                Authorization: Bearer 密钥。重新生成将使原密钥失效。
              </p>
              {pass}
              <button onClick={() => send("key", { password })}>
                生成只读密钥
              </button>
              {u.api && <button onClick={() => send("unkey")}>撤销密钥</button>}
              {token && <code>{token}（仅显示一次）</code>}
            </section>
          )}
          {panel === "管理后台" && <AdminPanel />}
        </>
      )}
      {status && <p role="status">{status}</p>}
    </div>
  );
}
