import { profile, InputError, bestScores } from "./charts.ts";
import { readScore } from "./import.ts";
import { difficulties, grade } from "../shared/model.ts";
import type { Point, Score } from "../shared/model.ts";

import { courseNames as ranks, divisionNames } from "../shared/model.ts";
const lx = "https://maimai.lxns.net/api/v0";
const df = "https://maimai.diving-fish.com/api/maimaidxprober";
const messages: Record<number, string> = {
  400: "请求未被接受，请检查玩家标识或成绩格式。",
  401: "认证失败，请检查密钥或 Token。",
  403: "对方未授权查询，或密钥缺少访问权限。",
  404: "找不到这位玩家，请核对账号和服务器。",
  429: "上游请求过于频繁，请稍后重试。",
};
type Auth = Record<string, string>;
export function tokenHeader(key: string, token?: string): Auth {
  if (!token || !/^[\x21-\x7e]{4,512}$/.test(token))
    throw new InputError("请提供有效的 " + key + "。");
  return { [key]: token };
}
export const upstream: Record<string, { time: string; status: number }> = {};
async function request(
  url: string,
  headers: Auth,
  body?: unknown,
  write = false,
) {
  const options: RequestInit = {
    headers: { ...headers, "Content-Type": "application/json" },
    redirect: "error",
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(13000),
  };
  let response: Response;
  try {
    response = await fetch(url, options);
    upstream[url.startsWith(lx) ? "落雪" : "水鱼"] = {
      time: new Date().toISOString(),
      status: response.status,
    };
  } catch {
    upstream[url.startsWith(lx) ? "落雪" : "水鱼"] = {
      time: new Date().toISOString(),
      status: 0,
    };
    throw new InputError(
      write
        ? "未收到上游确认，请先到目标服务器核对成绩。"
        : "暂时无法连接查分服务器，请稍后再试。",
      502,
    );
  }
  const data = await response.json().catch(() => null);
  if (
    !response.ok ||
    data?.success === false ||
    data?.error ||
    Number(data?.code) >= 400
  ) {
    const status = response.ok ? Number(data?.code) : response.status;
    throw new InputError(
      messages[status] || "查分服务器拒绝了请求，请检查权限或稍后重试。",
      messages[status] ? status : 502,
    );
  }
  if (url.startsWith(lx)) {
    if (data?.success !== true)
      throw new InputError("落雪未返回有效结果。", 502);
    return data.data;
  }
  if (!data && !(write && response.status === 204))
    throw new InputError("水鱼未返回有效结果。", 502);
  return data;
}
function scores(rows: unknown) {
  if (!Array.isArray(rows)) return [];
  const result: Score[] = [];
  for (const row of rows) {
    try {
      result.push(readScore(row, false, true));
    } catch {
      /* The local catalog can lack new charts or Utage scores. */
    }
  }
  return result;
}
function mismatch(before: number, after: number) {
  return before > after
    ? "有 " + (before - after) + " 条成绩未匹配到当前曲库，未列入下方列表。"
    : undefined;
}
export async function queryLx(
  identifier: string,
  personal?: string,
  bearer = false,
) {
  const token = process.env.LXNS_DEVELOPER_TOKEN;
  const auth = bearer
    ? { Authorization: "Bearer " + personal }
    : personal
      ? tokenHeader("X-User-Token", personal)
      : tokenHeader("Authorization", token);
  if (!personal && !/^\d{15}$/.test(identifier))
    throw new InputError("请输入 15 位好友码。");
  const url =
    lx + (personal ? "/user/maimai/player" : "/maimai/player/" + identifier);
  const player = await request(url, auth);
  const summary = {
    source: "lxns" as const,
    name: String(player.name),
    code: String(player.friend_code),
    updated: player.upload_time || new Date().toISOString(),
    icon: player.icon?.id,
    plate: player.name_plate?.id,
    rank: ranks[Number(player.course_rank)],
    className:
      player.class_rank == null
        ? undefined
        : divisionNames[Number(player.class_rank)],
    rating: player.rating,
  };
  if (personal) {
    const rows = await request(url + "/scores", auth);
    if (!Array.isArray(rows))
      throw new InputError("落雪成绩数据格式异常。", 502);
    const result = scores(rows);
    return profile({
      ...summary,
      scores: bestScores(result),
      notice: mismatch(rows.length, result.length),
    });
  }
  const b = await request(url + "/bests", auth);
  const [recent, history] = await Promise.all([
    request(url + "/recents", auth).catch(() => []),
    request(url + "/trend", auth).catch(() => []),
  ]);
  const old = scores(b.standard),
    fresh = scores(b.dx);
  const trend: Point[] = Array.isArray(history)
    ? history
        .filter((p) => Number.isFinite(p?.total) && Date.parse(p?.date))
        .map(({ date, total }) => ({ date, total }))
        .sort((a, b) => a.date.localeCompare(b.date))
    : [];
  return profile({
    ...summary,
    scores: bestScores([...old, ...fresh]),
    old,
    fresh,
    oldTotal: b.standard_total,
    newTotal: b.dx_total,
    recent: scores(recent),
    trend,
    notice:
      mismatch(b.standard.length + b.dx.length, old.length + fresh.length) ||
      "好友码查询展示落雪返回的 Best 50。查询自己的全部成绩请使用个人 API 密钥。",
  });
}
export async function queryDf(
  identifier: string,
  personal?: string,
  qq = false,
  bearer = false,
) {
  if (personal) {
    const player = await request(
      df + "/player/records",
      bearer
        ? { Authorization: "Bearer " + personal }
        : tokenHeader("Import-Token", personal),
    );
    const rows = player.records;
    if (!Array.isArray(rows))
      throw new InputError("水鱼成绩数据格式异常。", 502);
    const result = scores(rows);
    return profile({
      source: "df",
      rank: ranks[Number(player.additional_rating)],
      name: String(player.nickname || player.username || "水鱼玩家"),
      code: "",
      rating: player.rating,
      scores: bestScores(result),
      notice: mismatch(rows.length, result.length),
    });
  }
  if (
    !identifier ||
    identifier.length > 64 ||
    (qq && !/^\d{5,13}$/.test(identifier))
  )
    throw new InputError(qq ? "请输入正确的 QQ 号。" : "请输入水鱼用户名。");
  const headers: Auth = process.env.DF_DEVELOPER_TOKEN
    ? tokenHeader("developer-token", process.env.DF_DEVELOPER_TOKEN)
    : {};
  const player = await request(df + "/query/player", headers, {
    [qq ? "qq" : "username"]: identifier,
    b50: true,
  });
  if (!player.charts)
    throw new InputError("未获取到水鱼榜单，请确认用户名和隐私设置。", 404);
  const old = scores(player.charts.sd),
    fresh = scores(player.charts.dx);
  return profile({
    source: "df",
    rank: ranks[Number(player.additional_rating)],
    name: String(player.nickname || player.username || identifier),
    code: identifier,
    rating: player.rating,
    scores: bestScores([...old, ...fresh]),
    old,
    fresh,
    notice:
      mismatch(
        player.charts.sd.length + player.charts.dx.length,
        old.length + fresh.length,
      ) ||
      "公开查询展示水鱼返回的 Best 50。查询自己的全部成绩请使用成绩导入 Token。",
  });
}
export function exportRows(rows: Score[], local = true) {
  return rows.map((s) => ({
    id: s.id,
    type: s.type,
    level_index: s.index,
    achievements: s.achievement,
    ...(local && s.time
      ? {
          [s.timeSource === "upload"
            ? "upload_time"
            : s.timeSource === "last"
              ? "last_played_time"
              : "play_time"]: s.time,
        }
      : {}),
    ...(local && s.playCount != null ? { play_count: s.playCount } : {}),
    dx_score: s.dx,
    fc: s.fc || null,
    fs: s.fs || null,
  }));
}
export async function submit(
  source: "lxns" | "df",
  token: string,
  rows: Score[],
  bearer = false,
) {
  if (source === "lxns") {
    const changes = await request(
      lx + "/user/maimai/player/scores",
      bearer
        ? { Authorization: "Bearer " + token }
        : tokenHeader("X-User-Token", token),
      { scores: exportRows(rows, false) },
      true,
    );
    return Array.isArray(changes)
      ? "落雪返回 " + changes.length + " 条成绩变更。"
      : "落雪已接收上传请求。";
  }
  const body = rows.map((s) => ({
    song_id: s.id + (s.type === "dx" ? 10000 : 0),
    title: s.title,
    type: s.type === "dx" ? "DX" : "SD",
    level_index: s.index,
    level_label: difficulties[s.index],
    level: s.level,
    ds: s.ds,
    ra: s.ra,
    rate: grade(s.achievement).toLowerCase().replace("+", "p"),
    achievements: s.achievement,
    dxScore: s.dx,
    fs: s.fs,
    fc: s.fc,
  }));
  await request(
    df + "/player/update_records",
    bearer
      ? { Authorization: "Bearer " + token }
      : tokenHeader("Import-Token", token),
    body,
    true,
  );
  return "水鱼已接收上传请求，请重新查询核对成绩。";
}
