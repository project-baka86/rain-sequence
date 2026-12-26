import { batch, type Batch } from "../shared/uploads";
// Static preview only. Parse local archives on-device, without an upload or credentials.
import { createLibrary } from "../shared/library";
import type { Song, Score, Profile } from "../shared/model";
type Local = "adx" | "local";
let catalog: Promise<ReturnType<typeof createLibrary>> | undefined;
async function library() {
  if (!catalog)
    catalog = Promise.all([
      fetch("/api/songs.json").then((r) => r.json() as Promise<Song[]>),
      fetch("/api/config.json").then((r) => r.json()),
    ]).then(([songs, config]) => createLibrary(songs, config.version));
  try {
    return await catalog;
  } catch {
    catalog = undefined;
    throw Error("曲库加载失败，请稍后重试。");
  }
}
const key = (id: Local) => "maiPulse.profile." + id;
function read(id: Local): (Profile & { uploads?: Batch[] }) | undefined {
  const raw = localStorage.getItem(key(id));
  return raw ? JSON.parse(raw) : undefined;
}
function json(bytes: Uint8Array) {
  return JSON.parse(
    new TextDecoder(
      bytes[0] === 255 && bytes[1] === 254 ? "utf-16le" : "utf-8",
    ).decode(bytes),
  ) as unknown;
}
async function decode(file: File) {
  if (file.size > 8 * 1024 ** 2) throw Error("文件超过 8 MB。");
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    return json(bytes);
  } catch {}
  for (const fmt of ["gzip", "deflate", "deflate-raw"] as const) {
    try {
      const input = file
        .stream()
        .pipeThrough(new DecompressionStream(fmt))
        .getReader();
      const chunks: BlobPart[] = [];
      let n = 0;
      for (;;) {
        const { done, value } = await input.read();
        if (done) break;
        n += value.byteLength;
        if (n > 32 * 1024 ** 2) {
          await input.cancel();
          throw RangeError();
        }
        chunks.push(value);
      }
      return json(new Uint8Array(await new Blob(chunks).arrayBuffer()));
    } catch (err) {
      if (err instanceof RangeError) throw Error("解压后的文件超过 32 MB。");
    }
  }
  throw Error("无法识别文件。请选择未加密的 cache 或成绩 JSON。");
}
export async function localAction(
  path: string,
  body: unknown,
  remove: boolean,
) {
  const [route, query] = path.split("?"),
    [action, source] = route.split("/");
  const id = action === "query" ? (body as { source: string }).source : source;
  if (id !== "local" && id !== "adx")
    throw Error("展示版只支持浏览器本地档案。");
  if (remove) {
    localStorage.removeItem(key(id));
    return { ok: true };
  }
  if (action === "query") {
    const p = read(id);
    if (!p) throw Error("还没有此档案，请先导入成绩。");
    return p;
  }
  if (action !== "import" || !(body instanceof File))
    throw Error("请选择成绩文件。");
  const db = await library();
  const { scores, preview } = db.parseScores(await decode(body));
  if (preview.adx && id !== "adx")
    throw Error("检测到 AstroDX cache，请选择 AstroDX。");
  const params = new URLSearchParams(query);
  if (params.get("confirm") !== "1") return preview;
  const old = read(id);
  const profile = db.mergeArchive(
    id,
    scores,
    params.get("name")?.trim().slice(0, 30) || "",
    old,
  );
  try {
    localStorage.setItem(
      key(id),
      JSON.stringify({
        ...profile,
        uploads: [
          batch(
            id,
            scores,
            old?.scores ?? [],
            profile.updated,
            profile.rating - (old?.rating || 0),
          ),
          ...(old?.uploads || []),
        ],
      }),
    );
  } catch {
    throw Error("浏览器空间不足或无法写入。原档案未修改。");
  }
  return {
    profile,
    at: profile.updated,
    message: "已在本机合并 " + scores.length + " 条成绩",
  };
}
export function exportProfile(p: Profile) {
  const scores = p.scores.map((s: Score) => ({
    id: s.id,
    level_index: s.index,
    type: s.type,
    achievements: s.achievement,
    dx_score: s.dx,
    fc: s.fc,
    fs: s.fs,
    ...{
      [s.timeSource === "upload"
        ? "upload_time"
        : s.timeSource === "last"
          ? "last_played_time"
          : "play_time"]: s.time,
    },
    play_count: s.playCount,
  }));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ name: p.name, scores })], {
      type: "application/json",
    }),
  );
  a.download = p.source + "-scores.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

export function uploads() {
  return [
    ...(read("local")?.uploads || []),
    ...(read("adx")?.uploads || []),
  ].sort((a, b) => b.at.localeCompare(a.at));
}

export function removeUpload(id: string, at: string) {
  if (id !== "adx" && id !== "local") return;
  const p = read(id);
  if (p)
    localStorage.setItem(
      key(id),
      JSON.stringify({ ...p, uploads: p.uploads?.filter((x) => x.at !== at) }),
    );
}
