import { useState } from "react";
import { workspace, type Workspace } from "../shared/workspace";
import { readPrefs } from "./preferences";
import { request, showcase } from "./ui";
const key = "maipulse.workspace.backup";
function current() {
  const { theme, accent } = readPrefs();
  return workspace({
    theme,
    accent,
    favorites: JSON.parse(localStorage.getItem("favorites") || "[]"),
    dashboard: (localStorage.getItem("dashboard") || "1110").padEnd(5, "1"),
  });
}
type Copy = { at: number; data: Workspace };
function historyList(): Copy[] {
  try {
    return JSON.parse(localStorage.getItem(key) || "[]").filter(
      (x: Copy) => workspace(x.data) && Number.isFinite(x.at),
    );
  } catch {
    return [];
  }
}
export function checkpoint() {
  try {
    if (localStorage.getItem("maipulse.autosave") !== "1") return;
    const data = current(),
      list = historyList();
    if (data && JSON.stringify(data) !== JSON.stringify(list[0]?.data))
      localStorage.setItem(
        key,
        JSON.stringify([{ at: Date.now(), data }, ...list].slice(0, 5)),
      );
  } catch {}
}
export function WorkspaceSync() {
  const [msg, say] = useState(""),
    [auto, toggle] = useState(
      localStorage.getItem("maipulse.autosave") === "1",
    ),
    [cloud, set] = useState<Copy>();
  function restore(copy: Copy) {
    const data = workspace(copy.data);
    if (!data || !confirm("覆盖本机主题、首页布局与练习收藏，并刷新页面？"))
      return;
    checkpoint();
    try {
      localStorage.setItem(
        "maipulse.preferences",
        JSON.stringify({
          ...readPrefs(),
          theme: data.theme,
          accent: data.accent,
        }),
      );
      localStorage.setItem("dashboard", data.dashboard);
      localStorage.setItem("favorites", JSON.stringify(data.favorites));
      location.reload();
    } catch {
      say("本机存储空间不足，请检查后重试");
    }
  }
  async function sync(action: string) {
    if (
      action === "save" &&
      !confirm("使用当前主题、首页布局和练习收藏覆盖账号云端副本？")
    )
      return;
    if (action === "delete" && !confirm("删除账号中的配置副本？")) return;
    try {
      const copy = await request<Copy | null>("workspace", {
        action,
        data: action === "save" ? current() : undefined,
      });
      set(copy || undefined);
      say(
        action === "delete"
          ? "已删除云端副本"
          : copy
            ? "云端副本已就绪"
            : "账户还没有配置备份",
      );
    } catch (e) {
      say((e as Error).message);
    }
  }
  function show(copy: Copy) {
    return (
      <button key={copy.at} onClick={() => restore(copy)}>
        恢复 · {new Date(copy.at).toLocaleString()} ·{" "}
        {copy.data.favorites.length} 首
      </button>
    );
  }
  return (
    <details className="plus">
      <summary>配置备份与跨设备恢复</summary>
      <p>
        仅包含主题、首页布局与练习收藏。换设备时登录同一账号，读取云端后确认恢复。
      </p>
      {showcase ? (
        <p>静态预览仅支持本机备份。</p>
      ) : (
        <>
          <button onClick={() => sync("save")}>备份到账号</button>
          <button onClick={() => sync("read")}>读取云端</button>
          {cloud && (
            <div>
              {show(cloud)}
              <button onClick={() => sync("delete")}>删除云端副本</button>
            </div>
          )}
        </>
      )}
      <p role="status">{msg}</p>
      <label>
        <input
          type="checkbox"
          checked={auto}
          onChange={(e) => {
            localStorage.setItem(
              "maipulse.autosave",
              e.target.checked ? "1" : "0",
            );
            toggle(e.target.checked);
            checkpoint();
          }}
        />
        变更前自动备份到本机，保留最近 5 份
      </label>
      <p>同一浏览器的使用者可见本机备份。</p>
      {historyList().map(show)}
      {historyList().length > 0 && (
        <button
          onClick={() => {
            if (confirm("清除本机配置备份？")) {
              localStorage.removeItem(key);
              say("本机备份已清除 " + new Date().toLocaleTimeString());
            }
          }}
        >
          清除本机备份
        </button>
      )}
    </details>
  );
}
