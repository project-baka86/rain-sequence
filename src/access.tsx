import { useEffect, useState } from "react";
import { ServerIcon, showcase, request } from "./ui";
import { sources } from "../shared/model";
import type { Source } from "../shared/model";
type Provider = "df" | "lxns";
type Link = {
  enabled: boolean;
  account?: string;
  write: boolean;
  connection?: string;
};
export function useLinks() {
  const [links, set] = useState<Partial<Record<Source, Link>>>({});
  const [error, fail] = useState("");
  useEffect(() => {
    if (showcase) return;
    const controller = new AbortController();
    request<Record<Provider, Link>>("oauth/status")
      .then((data) => {
        if (!controller.signal.aborted) set(data);
      })
      .catch(() => fail("暂时无法获取授权状态"));
    return () => controller.abort();
  }, []);
  async function connect(s: Source, write = false) {
    try {
      const { url } = await request<{ url: string }>(
        "oauth/" + s + "/start?access=" + (write ? "write" : "read"),
        {},
      );
      location.assign(url);
    } catch (e) {
      fail((e as Error).message);
    }
  }
  async function disconnect(s: Source) {
    try {
      await request("oauth/" + s, undefined, undefined, true);
      set((prev) => ({ ...prev, [s]: { enabled: true, write: false } }));
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return { links, connect, disconnect, error };
}
export function Access({
  session,
  source,
  read,
  busy,
}: {
  session: ReturnType<typeof useLinks>;
  source: Source;
  read?: () => void;
  busy: boolean;
}) {
  const link = session.links[source];
  if (showcase || source === "local" || source === "adx") return null;
  if (!link?.enabled)
    return (
      <small className="authHint">
        {session.error ||
          (link
            ? "此站尚未启用 " + sources[source] + " OAuth"
            : "正在检查授权…")}
      </small>
    );
  const ready = link.account && (read || link.write);
  return (
    <div className="oauthBox">
      <div>
        <ServerIcon source={source} />
        <b>{link.account || sources[source]}</b>
        <small>
          {link.account ? (link.write ? "读写授权" : "只读授权") : "OAuth"}
        </small>
      </div>
      {!ready && (
        <small>
          {read
            ? "前往查分器授权读取个人成绩。"
            : "上传需追加写入授权，完成后再选择文件。"}
        </small>
      )}
      <button
        className="primary full"
        disabled={busy}
        onClick={() =>
          ready && read ? read() : session.connect(source, !read)
        }
      >
        {ready && read
          ? "查询已授权账号"
          : ready
            ? "更换授权账号"
            : read
              ? "授权并查询"
              : "授权上传成绩"}
      </button>
      {session.error && <small role="alert">{session.error}</small>}
    </div>
  );
}
export function Connections() {
  const session = useLinks();
  return (
    <>
      {(["lxns", "df"] as const).map((s) => {
        const l = session.links[s];
        return l?.enabled ? (
          <div className="preference" key={s}>
            <span>
              {sources[s]} · {l.account || "未连接"}
            </span>
            {l.account ? (
              <button
                className="textButton"
                onClick={() => session.disconnect(s)}
              >
                断开连接
              </button>
            ) : (
              <button className="textButton" onClick={() => session.connect(s)}>
                授权查分
              </button>
            )}
          </div>
        ) : null;
      })}
      {session.error && <small role="alert">{session.error}</small>}
    </>
  );
}
