import { Community, Captcha, Recovery } from "./Community";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  Mail,
  KeyRound,
  EyeOff,
  LockKeyhole,
  UserRound,
  LoaderCircle,
  LogOut,
} from "lucide-react";
import { motion } from "motion/react";
import { request, showcase } from "./ui";
import "./auth.css";
type Session = { name: string | null };
function restart() {
  try {
    localStorage.removeItem("archive");
    localStorage.setItem("mai-account-change", String(Date.now()));
  } catch {
    /* Reload even if storage is unavailable. */
  }
  location.replace(
    location.pathname + location.search + "#settings?show=account",
  );
  location.reload();
}
function Avatar({ name }: { name: string }) {
  return (
    <b className="quartzAvatar" aria-hidden="true">
      {Array.from(name.replace(/^gh_/, ""))[0]?.toUpperCase() || "Q"}
    </b>
  );
}
export function AccountLink() {
  const [session, set] = useState<Session>();
  useEffect(() => {
    if (!showcase)
      request<Session>("account")
        .then(set)
        .catch(() => set({ name: null }));
  }, []);
  if (showcase) return null;
  const name = session?.name;
  return (
    <a
      className="accountLink"
      title={name ? "账号设置 · " + name : "登录 / 注册"}
      aria-label={name ? "账号设置 · " + name : "登录 / 注册"}
      href={name ? "#settings?show=account" : "#login"}
    >
      {name ? <Avatar name={name} /> : <UserRound size={20} />}
      <span>{name || "登录"}</span>
    </a>
  );
}
export function AccountPanel() {
  const [user, set] = useState<Session>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    if (!showcase)
      request<Session>("account")
        .then(set)
        .catch(() => fail("账号服务暂时不可用"));
  }, []);
  async function logout() {
    wait(true);
    try {
      await request("account/logout", {});
      restart();
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  return (
    <>
      <div className="siteAccount">
        <span>
          {user?.name ? <Avatar name={user.name} /> : <UserRound size={19} />}
          {user?.name || "游客模式"}
        </span>
        {user?.name ? (
          <button disabled={busy} onClick={logout}>
            <LogOut size={16} />
            退出登录
          </button>
        ) : (
          <a href="#login">
            登录 / 注册
            <ArrowRight size={15} />
          </a>
        )}
      </div>
      {user?.name && <Community />}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export function AuthPage({ register }: { register: boolean }) {
  const [attempt, retry] = useState(0);
  const [name, rename] = useState(""),
    [password, change] = useState(""),
    [confirm, repeat] = useState(""),
    [visible, show] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [site, config] = useState<{
      mail: boolean;
      github: boolean;
      closed: boolean;
    }>(),
    [email, mail] = useState(""),
    [code, pin] = useState(""),
    [notice, tell] = useState(""),
    [sending, send] = useState(false);
  useEffect(() => {
    if (showcase) return;
    const github = new URLSearchParams(location.hash.split("?")[1]).get(
      "github",
    );
    if (github) {
      history.replaceState(null, "", "#login");
      if (github === "success")
        request<Session>("account")
          .then((s) =>
            s.name ? restart() : fail("未建立会话，请检查浏览器 Cookie。"),
          )
          .catch(() => fail("无法读取登录状态"));
      else
        fail(
          github === "expired"
            ? "授权已过期，请重新登录。"
            : github === "cancelled"
              ? "已取消 GitHub 授权。"
              : github === "closed"
                ? "暂时关闭注册。"
                : "GitHub 登录失败，请重试或联系站点管理员。",
        );
    }
    request<NonNullable<typeof site>>("site")
      .then(config)
      .catch(() => fail("无法读取登录选项，请刷新重试。"));
  }, []);
  async function alternate(button: HTMLButtonElement, github: boolean) {
    const captcha = new FormData(button.form!).get("cf-turnstile-response");
    send(true);
    fail("");
    tell("");
    try {
      if (github) {
        const result = await request<{ url: string }>("account/github/start", {
          captcha,
        });
        location.assign(result.url);
        return;
      }
      await request("account/code", { email, captcha });
      tell("请查收邮件，验证码 10 分钟内有效。60 秒后可重发。");
    } catch (e) {
      fail((e as Error).message);
    } finally {
      send(false);
      retry((n) => n + 1);
    }
  }
  const title = register ? "创建账号" : "欢迎回来";
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (showcase || busy) return;
    if (register && password !== confirm) {
      fail("两次输入的密码不一致。");
      return;
    }
    const captcha = new FormData(e.currentTarget as HTMLFormElement).get(
      "cf-turnstile-response",
    );
    wait(true);
    fail("");
    try {
      await request<Session>(register ? "account/register" : "account/login", {
        name,
        ...(register && site?.mail ? { email, code } : {}),
        password,
        captcha,
      });
      restart();
    } catch (e) {
      fail((e as Error).message);
      wait(false);
      retry((n) => n + 1);
    }
  }
  return (
    <main className="authShell">
      <motion.div
        className="authFrame card"
        initial={{ y: 10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
      >
        <div className="authArtwork">
          <div className="authWordmark">
            <img src="/nether-quartz.png" width={32} height={32} alt="" />
            <img className="quartzWord" src="/logo.svg" alt="Quartz" />
          </div>
        </div>
        <div className="authForm">
          <a className="authReturn" href="#overview">
            <ArrowLeft size={16} />
            返回总览
          </a>
          <h1>{title}</h1>
          <p>
            {showcase
              ? "静态预览仅展示界面。登录和注册需要完整服务。"
              : "使用 Quartz 账号，在不同设备访问本地和 AstroDX 档案。"}
          </p>
          <div className="authTabs">
            {["登录", "注册"].map((text, i) => (
              <a
                key={text}
                href={i ? "#register" : "#login"}
                aria-current={register === !!i ? "page" : undefined}
              >
                {text}
              </a>
            ))}
          </div>
          <form onSubmit={submit}>
            <fieldset
              disabled={showcase || busy || sending || (register && !site)}
            >
              <label>
                {register ? "昵称（用户名）" : "邮箱或用户名"}
                <span>
                  <UserRound size={18} />
                  <input
                    name="username"
                    placeholder={
                      register ? "3–24 个字符" : "输入已验证邮箱或用户名"
                    }
                    autoCapitalize="none"
                    spellCheck={false}
                    value={name}
                    onChange={(e) => rename(e.target.value)}
                    required
                    autoComplete="username"
                    minLength={3}
                    maxLength={register ? 24 : 254}
                  />
                </span>
              </label>
              {register && site?.mail && (
                <>
                  <label>
                    邮箱
                    <span>
                      <Mail size={18} />
                      <input
                        name="email"
                        type="email"
                        required
                        autoComplete="email"
                        placeholder="用于登录和找回密码"
                        value={email}
                        onChange={(e) => {
                          mail(e.target.value);
                          pin("");
                          tell("");
                        }}
                      />
                    </span>
                  </label>
                  <label>
                    邮箱验证码
                    <span>
                      <KeyRound size={18} />
                      <input
                        name="code"
                        required
                        autoComplete="one-time-code"
                        placeholder="邮件验证码"
                        value={code}
                        onChange={(e) => pin(e.target.value)}
                      />
                      <button
                        type="button"
                        className="sendCode"
                        disabled={!email}
                        onClick={(e) => alternate(e.currentTarget, false)}
                      >
                        发送验证码
                      </button>
                    </span>
                  </label>
                  {notice && <small role="status">{notice}</small>}
                </>
              )}
              <label>
                密码
                <span>
                  <LockKeyhole size={18} />
                  <input
                    name="password"
                    placeholder="至少 10 个字符"
                    value={password}
                    onChange={(e) => change(e.target.value)}
                    required
                    type={visible ? "text" : "password"}
                    autoComplete={
                      register ? "new-password" : "current-password"
                    }
                    minLength={10}
                    maxLength={128}
                  />
                  <button
                    type="button"
                    aria-label={visible ? "隐藏密码" : "显示密码"}
                    onClick={() => show(!visible)}
                  >
                    {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </span>
              </label>
              {register && (
                <label>
                  确认密码
                  <span>
                    <LockKeyhole size={18} />
                    <input
                      name="confirmation"
                      placeholder="再次输入密码"
                      type={visible ? "text" : "password"}
                      value={confirm}
                      onChange={(e) => repeat(e.target.value)}
                      required
                      autoComplete="new-password"
                      minLength={10}
                      maxLength={128}
                    />
                  </span>
                </label>
              )}
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              {(register || site?.github) && <Captcha key={attempt} />}
              <button
                type="submit"
                disabled={register && site?.closed}
                className="primary"
              >
                {register ? "创建账号" : "登录"}
                {busy ? (
                  <LoaderCircle className="spin" size={18} />
                ) : (
                  <ArrowRight size={18} />
                )}
              </button>
              {site?.github && (
                <button
                  className="githubLogin"
                  type="button"
                  onClick={(e) => alternate(e.currentTarget, true)}
                >
                  使用 GitHub 登录 <ArrowRight size={17} />
                </button>
              )}
            </fieldset>
          </form>
          <small>
            游客档案单独保留。
            {site?.github && "首次使用 GitHub 将创建独立账号。"}
          </small>
          {!register && site?.mail && <Recovery />}
          <a href="#overview" className="authGuest">
            以游客身份浏览
          </a>
        </div>
      </motion.div>
    </main>
  );
}
