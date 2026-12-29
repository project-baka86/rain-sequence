import { Community, Captcha, Recovery } from "./Community";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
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
          <UserRound size={19} />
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
            <fieldset disabled={showcase || busy}>
              <label>
                用户名
                <span>
                  <UserRound size={18} />
                  <input
                    name="username"
                    placeholder="3–24 个字符"
                    value={name}
                    onChange={(e) => rename(e.target.value)}
                    required
                    autoComplete="username"
                    minLength={3}
                    maxLength={24}
                  />
                </span>
              </label>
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
              {register && <Captcha key={attempt} />}
              <button type="submit" className="primary">
                {register ? "创建账号" : "登录"}
                {busy ? (
                  <LoaderCircle className="spin" size={18} />
                ) : (
                  <ArrowRight size={18} />
                )}
              </button>
            </fieldset>
          </form>
          <small>游客档案单独保留，登录后不会自动合并。</small>
          {!register && !showcase && <Recovery />}
          <a href="#overview" className="authGuest">
            以游客身份浏览
          </a>
        </div>
      </motion.div>
    </main>
  );
}
