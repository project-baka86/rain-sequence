import { useEffect, useState } from "react";
import { Download, CheckCircle2 } from "lucide-react";
import { Modal } from "./ui";
type InstallPrompt = Event & {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
};
let promptEvent: InstallPrompt | undefined;
const standalone = matchMedia("(display-mode: standalone)");
const isApp = () =>
  standalone.matches ||
  Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
let installed = isApp();
const changed = () => window.dispatchEvent(new Event("mai-install"));
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  promptEvent = event as InstallPrompt;
  changed();
});
window.addEventListener("appinstalled", () => {
  installed = true;
  promptEvent = undefined;
  changed();
});
standalone.addEventListener("change", () => {
  installed = isApp();
  changed();
});
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .catch(() => {});
  });
}
export function Install({ compact = false }: { compact?: boolean }) {
  const [ready, setReady] = useState(Boolean(promptEvent)),
    [done, setDone] = useState(installed),
    [help, open] = useState(false);
  useEffect(() => {
    const sync = () => {
      setReady(!!promptEvent);
      setDone(installed);
    };
    window.addEventListener("mai-install", sync);
    return () => window.removeEventListener("mai-install", sync);
  }, []);
  if (done)
    return compact ? null : (
      <div className="preference">
        已安装 maiPulse
        <CheckCircle2 size={18} />
      </div>
    );
  const install = async () => {
    const event = promptEvent;
    if (!event) {
      open(true);
      return;
    }
    promptEvent = undefined;
    changed();
    try {
      const choice = await event.prompt();
      if (choice?.outcome === "accepted") open(false);
    } catch {
      open(true);
    }
  };
  const apple =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const guide = (
    <div className="installGuide">
      <img src="/app-192.png" width={52} height={52} alt="" />
      <div>
        <b>maiPulse</b>
        <p>
          {apple
            ? "用 Safari 打开此页，点「分享」→「添加到主屏幕」，启用「作为网页 App 打开」，再点「添加」。"
            : "在 Chrome 或 Edge 的浏览器菜单中选择「安装 maiPulse」或「添加到主屏幕」。若在应用内浏览器中，请先用系统浏览器打开。"}
        </p>
        <small>
          {location.hostname.endsWith(".workers.dev")
            ? "临时网址失效后应用会停止更新，请先导出本地成绩。"
            : "联网时可查询在线成绩和播放谱面。"}
        </small>
      </div>
    </div>
  );
  return (
    <>
      <button
        className={compact ? "iconBtn installAction" : "preference"}
        aria-label="安装应用"
        title={ready ? "安装应用" : "如何安装应用"}
        onClick={install}
      >
        {!compact && "安装应用"}
        <Download size={19} />
      </button>
      {help &&
        (compact ? (
          <Modal title="安装应用" onClose={() => open(false)}>
            {guide}
          </Modal>
        ) : (
          guide
        ))}
    </>
  );
}
