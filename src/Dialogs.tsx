import { stampLabels } from "../shared/scoreTime";
import { coachStorageKey } from "./PracticeRoute";
import { scoreTimestamp, stamp } from "../shared/uploads";
import { Access, useLinks, Connections } from "./access";

import { useState, useRef } from "react";
import {
  UploadCloud,
  Download,
  FileCheck2,
  LoaderCircle,
  Trash2,
  CheckCircle2,
  KeyRound,
  Search,
  CloudUpload,
} from "lucide-react";
import { showcase, Modal, ServerIcon, request, Level } from "./ui";
import { sources } from "../shared/model";
import type { Profile, Preview, Source } from "../shared/model";
export const sourceIds: Source[] = showcase
  ? ["local", "adx"]
  : (Object.keys(sources) as Source[]);
const tokenName = (source: Source) =>
  source === "lxns" ? "个人 API 密钥" : "成绩导入 Token";
function Token({
  source,
  value,
  change,
}: {
  source: Source;
  value: string;
  change: (text: string) => void;
}) {
  return (
    <label className="field">
      {sources[source]}
      {tokenName(source)}
      <input
        type="password"
        autoComplete="off"
        placeholder={"请输入" + tokenName(source)}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
      <small>
        仅用于本次请求，不保存凭据。
        <a
          target="_blank"
          rel="noreferrer"
          href={
            source === "lxns"
              ? "https://maimai.lxns.net/"
              : "https://www.diving-fish.com/maimaidx/prober/"
          }
        >
          前往{sources[source]}获取 ↗
        </a>
      </small>
    </label>
  );
}
export function Upload({
  initial,
  onClose,
  done,
}: {
  initial: Source;
  onClose: () => void;
  done: (msg: string, p?: Profile) => void;
}) {
  const [source, set] = useState<Source>(initial),
    [preview, show] = useState<Preview & { file: File; target: Source }>(),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [name, rename] = useState(""),
    [token, enter] = useState(""),
    [drag, setDrag] = useState(false);
  const session = useLinks();
  const linked = session.links[source];
  const grant = linked?.write ? linked.connection : undefined;
  const input = useRef<HTMLInputElement>(null);
  const adx = source === "adx",
    remote = source === "df" || source === "lxns";
  function reset() {
    show(undefined);
    fail("");
    enter("");
    rename("");
  }
  function change(s: Source) {
    if (busy || s === source) return;
    reset();
    set(s);
  }
  async function read(input?: File | "example") {
    if (!input || busy) return;
    fail("");
    wait(true);
    try {
      let file: File;
      if (input === "example") {
        const filename = adx ? "adx-example.json" : "example.json";
        try {
          const res = await fetch("/" + filename, {
            signal: AbortSignal.timeout(15000),
          });
          if (!res.ok) throw Error();
          file = new File([await res.blob()], filename);
        } catch {
          throw Error("无法读取示例，请重试。");
        }
      } else file = input;
      const target = file.name.toLowerCase() === "cache" ? "adx" : source;
      if (target !== source) change(target);
      if (file.size > 8388608) throw Error("文件超过 8 MB。");
      const data = await request<Preview>("import/" + target, file);
      show({ ...data, file, target });
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function save() {
    if (busy || !preview || preview.target !== source) return;
    fail("");
    wait(true);
    try {
      const result = await request<{
        message: string;
        at: string;
        profile?: Profile;
      }>(
        "import/" + source + "?confirm=1&name=" + encodeURIComponent(name),
        preview.file,
        token,
        false,
        grant,
      );
      done(result.message + " · " + stamp(result.at), result.profile);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <Modal
      title="上传成绩"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="steps"
        aria-label={preview ? "第 2 步，核对成绩" : "第 1 步，选择文件"}
      >
        <span className="current">
          {preview ? <CheckCircle2 size={17} /> : <b>1</b>}选择文件
        </span>
        <i />
        <span className={preview ? "current" : ""}>
          <b>2</b>核对成绩
        </span>
      </div>
      <div className="sourceGrid">
        {sourceIds.map((s) => (
          <button
            className={s === source ? "selected" : ""}
            aria-pressed={s === source}
            key={s}
            disabled={busy}
            onClick={() => change(s)}
          >
            <ServerIcon source={s} />
            {sources[s]}
          </button>
        ))}
      </div>
      {!preview && remote && (
        <Access session={session} source={source} busy={busy} />
      )}
      {!preview ? (
        <>
          <button
            className={"drop " + (drag ? "drag" : "")}
            disabled={busy}
            onClick={() => input.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              read(e.dataTransfer.files[0]);
            }}
          >
            {busy ? <LoaderCircle className="spin" /> : <UploadCloud />}
            <strong>{busy ? "正在识别成绩…" : "点击选择文件或拖放至此"}</strong>
            <small>
              {adx
                ? "未加密的 cache、JSON、gzip、Deflate"
                : "落雪或水鱼成绩 JSON"}{" "}
              · 最大 8 MB
            </small>
          </button>
          <input
            hidden
            ref={input}
            type="file"
            disabled={busy}
            aria-label="成绩文件"
            onChange={(e) => {
              read(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <p>
            {showcase
              ? (adx
                  ? "选择 AstroDX 数据目录里的未加密 cache 文件。"
                  : "支持落雪和水鱼导出的成绩 JSON。") +
                "文件仅在本机解析，成绩保存在此浏览器中。"
              : adx
                ? "在 AstroDX 的游戏数据目录中找到 cache 文件。成绩将写入独立的 AstroDX 档案。"
                : remote
                  ? "请上传自己的街机成绩。解析完成后可核对内容，再确认写入" +
                    sources[source] +
                    "。"
                  : "成绩保存在此服务上，与当前浏览器绑定。合并时会保留各项最佳成绩。"}
          </p>
          <div className="between">
            <a
              href={adx ? "/adx-example.json" : "/example.json"}
              download
              className="textButton"
            >
              <Download size={16} />
              下载格式示例
            </a>
            {showcase ? (
              <button
                className="textButton"
                disabled={busy}
                onClick={() => read("example")}
              >
                试用示例文件 →
              </button>
            ) : (
              !adx && (
                <button
                  className="textButton"
                  disabled={busy}
                  onClick={() => change("adx")}
                >
                  导入 AstroDX →
                </button>
              )
            )}
          </div>
        </>
      ) : (
        <>
          <div className="fileInfo">
            <FileCheck2 />
            <div>
              <b>{preview.file.name}</b>
              <small>
                {preview.format} · 可导入 {preview.count} 张谱面 · 跳过{" "}
                {preview.skipped} 条
                {preview.duplicates
                  ? " · 同谱重复 " + preview.duplicates + " 条，已合并取最佳"
                  : ""}
              </small>
            </div>
            <button className="textButton" disabled={busy} onClick={reset}>
              重选
            </button>
          </div>
          {preview.timeCounts && (
            <div className="importTimes" role="status">
              <b>文件中的时间来源</b>
              <span>
                {(Object.keys(stampLabels) as (keyof typeof stampLabels)[])
                  .filter((key) => preview.timeCounts![key] > 0)
                  .map(
                    (key) =>
                      stampLabels[key] + " " + preview.timeCounts![key] + " 张",
                  )
                  .join(" · ")}
              </span>
              {(preview.timeCounts.upload > 0 ||
                preview.timeCounts.missing > 0) && (
                <small>仅有上传时间或缺少时间的谱面不计入游玩时段统计。</small>
              )}
            </div>
          )}
          {preview.count > preview.items.length && (
            <small>预览前 {preview.items.length} 条成绩</small>
          )}
          <div className="preview">
            {preview.items.map((s) => (
              <div key={s.id + s.type + s.index}>
                <b>{s.title}</b>
                <span className="importAch">{s.achievement.toFixed(4)}%</span>
                <span className="importChart">
                  <Level s={s} />
                  {s.type === "dx" ? "DX" : "SD"} · #{s.id}
                  {s.playCount != null && <span>游玩 {s.playCount} 次</span>}
                </span>
                <small>{scoreTimestamp(s)}</small>
              </div>
            ))}
          </div>
          {preview.skipped > 0 && (
            <details className="skipDetails">
              <summary>查看跳过原因</summary>
              {preview.skipReasons?.map(({ reason, count }) => (
                <p key={reason}>{reason} · {count} 条</p>
              ))}
              {preview.skipped > preview.failures.length && (
                <b>仅列出前 {preview.failures.length} 条跳过的成绩</b>
              )}
              {preview.failures.map((s, i) => (
                <p key={i}>{s}</p>
              ))}
            </details>
          )}
          {remote && grant ? (
            <div className="tip">
              OAuth 上传至 {sources[source]} · {linked?.account}
            </div>
          ) : remote ? (
            <Token source={source} value={token} change={enter} />
          ) : (
            <label className="field">
              玩家昵称（选填）
              <input
                value={name}
                onChange={(e) => rename(e.target.value)}
                placeholder={adx ? "AstroDX" : "本地玩家"}
                maxLength={30}
              />
            </label>
          )}
          <p>
            {remote
              ? "确认后会将全部匹配成绩写入凭据所属的" +
                sources[source] +
                "账号。"
              : "合并到当前浏览器的" +
                sources[source] +
                "，同一谱面保留各项最佳成绩。"}
          </p>
          <button
            className="primary full"
            disabled={busy || (remote && !grant && !token.trim())}
            onClick={save}
          >
            {busy ? <LoaderCircle className="spin" /> : <CloudUpload />}确认上传{" "}
            {preview.count} 条
          </button>
        </>
      )}
      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
    </Modal>
  );
}
export function Query({
  source,
  initial,
  canCode,
  onClose,
  lookup,
  reason,
}: {
  source: Source;
  initial: string;
  canCode: boolean;
  onClose: () => void;
  lookup: (id: string, mode: string, token?: string) => Promise<void>;
  reason: string;
}) {
  const session = useLinks();
  const lx = source === "lxns";
  const [mode, pick] = useState(lx && !canCode ? "token" : "id"),
    [id, set] = useState(initial),
    [token, key] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState(reason);
  const personal = mode === "token";
  async function go(oauth = false) {
    wait(true);
    fail("");
    try {
      await lookup(
        oauth ? "" : id,
        oauth ? "oauth" : mode,
        !oauth && personal ? token : undefined,
      );
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <Modal
      title={"查询" + sources[source]}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <Access
        session={session}
        source={source}
        busy={busy}
        read={() => go(true)}
      />
      <div className="sourceGrid queryModes">
        {(!lx || canCode) && (
          <button
            className={mode === "id" ? "selected" : ""}
            onClick={() => pick("id")}
          >
            {lx ? "好友码" : "用户名"}
          </button>
        )}
        {!lx && (
          <button
            className={mode === "qq" ? "selected" : ""}
            onClick={() => pick("qq")}
          >
            QQ 号
          </button>
        )}
        {(!lx || canCode) && (
          <button
            className={personal ? "selected" : ""}
            onClick={() => pick("token")}
          >
            <KeyRound size={16} />
            我的成绩
          </button>
        )}
      </div>
      {lx && !canCode && !session.links[source]?.enabled && (
        <div className="tip">
          此站尚未配置落雪开发者密钥。使用个人 API 密钥可查询自己的完整成绩。
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        {personal ? (
          <Token source={source} value={token} change={key} />
        ) : (
          <label className="field">
            {lx ? "15 位好友码" : mode === "qq" ? "QQ 号" : "水鱼用户名"}
            <input autoFocus value={id} onChange={(e) => set(e.target.value)} />
          </label>
        )}
        {error && (
          <div role="alert" className="error">
            {error}
          </div>
        )}
        <button
          type="submit"
          className="primary full"
          disabled={busy || !(personal ? token : id).trim()}
        >
          {busy ? <LoaderCircle className="spin" /> : <Search />}查询成绩
        </button>
      </form>
    </Modal>
  );
}
export function ArchiveSettings({
  profile: p,
  demo,
}: {
  profile: Profile;
  demo: () => void;
}) {
  const [confirm, set] = useState(false),
    [error, fail] = useState("");
  const local = p.source === "adx" || p.source === "local";
  return (
    <>
      {!showcase && <Connections />}
      <div className="preference">
        当前档案{" "}
        <b>
          {p.name} · {p.source === "demo" ? "示例数据" : sources[p.source]}
        </b>
      </div>
      {local && (
        <>
          {showcase ? (
            <button
              className="preference"
              onClick={async () => {
                (await import("./preview")).exportProfile(p);
              }}
            >
              导出成绩 JSON
              <Download size={18} />
            </button>
          ) : (
            <a
              className="preference"
              href={"/api/archive/" + p.source}
              download
            >
              导出成绩 JSON
              <Download size={18} />
            </a>
          )}
          <button
            className="preference danger"
            onClick={async () => {
              if (!confirm) {
                set(true);
                return;
              }
              try {
                await request(
                  "archive/" + p.source,
                  undefined,
                  undefined,
                  true,
                );
                try {
                  const key = await coachStorageKey(p);
                  localStorage.removeItem(key);
                  localStorage.removeItem(key + ".recaps");
                } catch {
                  fail("已删除档案，本机训练数据未能清除。");
                  return;
                }
                demo();
              } catch (e) {
                fail((e as Error).message);
              }
            }}
          >
            {confirm ? "再次点击，删除档案和本机训练记录" : "删除当前档案"}
            <Trash2 size={18} />
          </button>
        </>
      )}
      {p.source !== "demo" && (
        <button className="textButton" onClick={demo}>
          返回示例数据
        </button>
      )}
      <p>
        {showcase
          ? "预览版使用本机存储，支持本地和 AstroDX 导入。清除浏览器数据或更换域名前，请先导出档案。"
          : "已登录时可跨设备访问本地和 AstroDX 档案。游客档案依赖当前浏览器的 Cookie，清除前请先导出备份。"}
      </p>
      {error && <p className="error">{error}</p>}
    </>
  );
}
