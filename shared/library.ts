import { readStamp, preferredStamp, stampKind } from "./scoreTime.ts";
import { rating, normalize, scoreKey, byRating, timeOf } from "./model.ts";
import type { Score, Song, ChartType, Profile, Preview } from "./model.ts";

export class InputError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
type Row = Record<string, unknown>;
const object = (x: unknown): x is Row =>
  x !== null && typeof x === "object" && !Array.isArray(x);
const num = (x: unknown) =>
  typeof x === "number"
    ? x
    : typeof x === "string" && x.trim()
      ? Number(x)
      : NaN;
export function createLibrary(songs: Song[], newVersion: number) {
  const byId = new Map(songs.map((s) => [s.id, s]));
  const titles = new Map<string, Song[]>();
  for (const song of songs) {
    const name = normalize(song.title);
    titles.set(name, [...(titles.get(name) || []), song]);
  }

  function findSong(name: string, id: number, type?: ChartType) {
    if (id > 0) return byId.get(id);
    const candidates = (titles.get(normalize(name)) || []).filter(
      (song) => !type || song.difficulties[type].length,
    );
    if (candidates.length === 1) return candidates[0];
  }
  function makeScore(
    song: Song,
    type: ChartType,
    index: number,
    achievement: number,
    options: Partial<
      Pick<
        Score,
        "fc" | "fs" | "dx" | "ra" | "time" | "timeSource" | "ds" | "playCount"
      >
    > = {},
  ): Score {
    const chart = song.difficulties[type].find((d) => d.difficulty === index);
    if (!chart) throw new InputError("谱面不存在");
    const ds = options.ds || chart.level_value;
    return {
      id: song.id,
      title: song.title,
      type,
      index,
      level: chart.level,
      ds,
      achievement,
      dx: options.dx || 0,
      fc: options.fc || "",
      fs: options.fs || "",
      ra: Math.floor(options.ra ?? rating(ds, achievement)),
      time: options.time,
      timeSource: options.timeSource,
      playCount: options.playCount,
      isNew: chart.version >= newVersion && chart.version < newVersion + 1000,
    };
  }
  function bestScores(rows: Score[]) {
    const unique = new Map<string, Score>();
    for (const s of rows) {
      const key = scoreKey(s),
        prev = unique.get(key);
      if (!prev) {
        unique.set(key, s);
        continue;
      }
      const best = prev.achievement > s.achievement ? prev : s;
      const higher = (a: string, b: string, order: string[]) =>
        order.indexOf(a) > order.indexOf(b) ? a : b;
      unique.set(key, {
        ...best,
        // Keep the timestamp attached to the winning achievement, even on reimport.
        ...(prev.achievement === s.achievement ? preferredStamp(prev, s) : {}),
        // Cumulative counters can recur across uploads. Never add snapshots.
        playCount:
          s.playCount == null
            ? prev.playCount
            : Math.max(s.playCount, prev.playCount ?? 0),
        dx: Math.max(s.dx, prev.dx),
        fc: higher(prev.fc, s.fc, ["fc", "fcp", "ap", "app"]),
        fs: higher(prev.fs, s.fs, ["sync", "fs", "fsp", "fsd", "fsdp"]),
      });
    }
    return [...unique.values()].sort(
      (a, b) => timeOf(b) - timeOf(a) || byRating(a, b),
    );
  }
  function profile(
    base: Pick<Profile, "source" | "name" | "code" | "scores"> &
      Partial<Profile>,
  ): Profile {
    const ranked = base.scores
      .filter((s) => s.id < 100000)
      .map((s) =>
        base.source === "adx"
          ? {
              ...s,
              isNew:
                byId
                  .get(s.id)
                  ?.difficulties[s.type].find((d) => d.difficulty === s.index)
                  ?.jp === "MAGiCAL",
            }
          : s,
      )
      .sort(byRating);
    const old = base.old ?? ranked.filter((s) => !s.isNew).slice(0, 35);
    const fresh = base.fresh ?? ranked.filter((s) => s.isNew).slice(0, 15);
    const sum = (rows: Score[]) => rows.reduce((n, s) => n + s.ra, 0);
    const oldTotal = base.oldTotal ?? sum(old),
      newTotal = base.newTotal ?? sum(fresh);
    const rating = base.rating ?? oldTotal + newTotal;
    return {
      updated: new Date().toISOString(),
      recent: [],
      trend: [],
      ...base,
      old,
      fresh,
      oldTotal,
      newTotal,
      rating,
    };
  }
  function marker(title: string) {
    const found = title.match(/^\s*\[(DX|ST|SD)\]|\[(DX|ST|SD)\]\s*$/i);
    const tag = (found?.[1] || found?.[2])?.toUpperCase();
    return {
      name: (found ? title.replace(found[0], "") : title).trim(),
      type: tag === "DX" ? "dx" : tag ? "standard" : undefined,
    };
  }
  function adxCombo(stats: Row) {
    if (!(
      num(stats.totalNotesCount) > 0 &&
      num(stats.maxCombo) === num(stats.totalNotesCount)
    ))
      return "";
    if (stats.goodCount !== 0) return "fc";
    if (stats.greatCount !== 0) return "fcp";
    return stats.perfectCount === 0 ? "app" : "ap";
  }
  function award(raw: unknown, allowed: string[]) {
    if (raw != null && typeof raw !== "string")
      throw new InputError("FC 或 FS 标记无效");
    const value = (raw ?? "")
      .toLowerCase()
      .replace("fdx", "fsd")
      .replace("+", "p");
    if (value && !allowed.includes(value))
      throw new InputError("FC 或 FS 标记无效");
    return value;
  }
  function readScore(row: Row, adx = false, remote = false) {
    if (
      row.musicId != null &&
      row.level != null &&
      row.achievement != null &&
      row.playCount != null &&
      row.level_index == null
    ) {
      // Cabinet exports use ten-thousandths of a percentage point.
      const id = num(row.musicId);
      row = {
        ...row,
        id,
        type:
          id > 10000 && id < 20000 ? "dx" : id < 10000 ? "standard" : row.type,
        index: row.level,
        achievements: num(row.achievement) / 10000,
        dx: row.deluxscoreMax ?? 0,
        fc: ["", "fc", "fcp", "ap", "app"][num(row.comboStatus)] ?? "",
        fs: ["", "fs", "fsp", "fsd", "fsdp", "sync"][num(row.syncStatus)] ?? "",
      };
    }
    const title = row.song_name ?? row.title ?? "";
    if (typeof title !== "string" && typeof title !== "number")
      throw new InputError("曲名格式无效");
    const { name, type: hint } = marker(String(title));
    const index = num(row.level_index ?? row.index);
    const value = num(
      row.achievements ?? row.achievement ?? row.achievementRate,
    );
    if (!Number.isInteger(index) || index < 0 || index > 4)
      throw new InputError("难度无效");
    if (!(value >= 0 && value <= 101))
      throw new InputError("达成率应在 0 至 101 之间");
    let id = num(row.song_id ?? row.id);
    if (row.type != null && typeof row.type !== "string")
      throw new InputError("谱面类型无效");
    const tag = (row.type ?? hint ?? "").toLowerCase();
    if (tag && !["dx", "sd", "standard", "st"].includes(tag))
      throw new InputError("谱面类型无效");
    if (
      !adx &&
      (row.song_id !== undefined || row.id !== undefined) &&
      (!Number.isSafeInteger(id) || id <= 0)
    )
      throw new InputError("曲目 ID 无效");
    let type: ChartType | undefined =
      tag === "dx" ? "dx" : tag ? "standard" : undefined;
    if (id > 10000 && id < 20000) {
      id -= 10000;
      type = type || "dx";
    }
    const song = findSong(name, id, type);
    if (!song) throw new InputError("未匹配到曲目");
    if (!type) {
      const matching = (["dx", "standard"] as const).filter((t) =>
        song.difficulties[t].some((c) => c.difficulty === index),
      );
      if (matching.length === 2) {
        const exact = matching.filter(
          (t) =>
            song.difficulties[t].find((c) => c.difficulty === index)
              ?.level_value === num(row.value ?? row.ds),
        );
        if (exact.length !== 1) throw new InputError("需标明 DX 或 SD");
        type = exact[0];
      } else type = matching[0];
    }
    if (!type) throw new InputError("没有此难度");
    const dx = num(row.dx_score ?? row.dxScore ?? row.dx ?? 0);
    if (!Number.isInteger(dx) || dx < 0 || dx > 99999)
      throw new InputError("DX 分数无效");
    const count = num(row.play_count ?? row.playCount ?? row.pc);
    const ra = num(row.ra ?? row.dx_rating),
      ds = num(row.ds);
    return makeScore(song, type, index, Math.round(value * 1e4) / 1e4, {
      dx,
      playCount: Number.isSafeInteger(count) && count >= 0 ? count : undefined,
      fc: adx ? adxCombo(row) : award(row.fc, ["fc", "fcp", "ap", "app"]),
      fs: award(row.fs, ["sync", "fs", "fsp", "fsd", "fsdp"]),
      ...readStamp(row),
      ra: remote && Number.isFinite(ra) ? ra : undefined,
      ds: remote && Number.isFinite(ds) ? ds : undefined,
    });
  }
  function parseScores(payload: unknown): {
    preview: Preview;
    scores: Score[];
  } {
    const metadata =
      object(payload) && object(payload.level_metadata)
        ? payload.level_metadata
        : undefined;
    const cabinet =
      object(payload) &&
      (Array.isArray(payload.userMusicDetailList) ||
        Array.isArray(payload.userMusicList));
    const history =
      object(payload) &&
      Array.isArray(payload.items) &&
      typeof payload.at === "string" &&
      typeof payload.source === "string" &&
      !payload.scores &&
      !payload.records &&
      !metadata &&
      !cabinet;
    const format = history
      ? "Quartz 上传记录"
      : metadata
        ? "AstroDX cache"
        : cabinet
          ? "机台明细 JSON"
          : object(payload) && Array.isArray(payload.records)
            ? "水鱼 JSON"
            : "成绩 JSON";
    const rows: Row[] = [];
    if (metadata) {
      for (const entry of Object.values(metadata)) {
        if (!object(entry) || !Array.isArray(entry.difficulties)) continue;
        for (const d of entry.difficulties) {
          if (
            !object(d) ||
            !object(d.stats) ||
            num(d.stats.achievementRate) === 0
          )
            continue;
          rows.push({
            ...d.stats,
            playCount: d.stats.playCount ?? d.playCount,
            title: entry.title,
            index: num(d.id) - 2,
            value: d.value,
          });
        }
      }
    } else {
      const array = Array.isArray(payload)
        ? payload
        : object(payload)
          ? (payload.scores ??
            payload.records ??
            payload.userMusicDetailList ??
            payload.userMusicList ??
            (history ? payload.items : payload.data))
          : null;
      if (!Array.isArray(array))
        throw new InputError("没有找到成绩列表，请查看格式示例。");
      for (const row of array) {
        if (object(row) && Array.isArray(row.userMusicDetailList)) {
          for (const d of row.userMusicDetailList)
            rows.push(object(d) ? d : {});
        } else rows.push(object(row) ? row : {});
      }
    }
    if (!rows.length) throw new InputError("文件中没有游玩成绩。");
    if (rows.length > 20000)
      throw new InputError("单次最多支持 20,000 条成绩。");
    const items: Score[] = [],
      failures: string[] = [];
    const reasons = new Map<string, number>();
    for (const [position, row] of rows.entries()) {
      try {
        const score = readScore(row, !!metadata);
        // Batch JSON stores a normalized ISO timestamp next to its provenance.
        if (history && score.time) {
          const source = row.timeSource;
          score.timeSource =
            source === "last" || source === "play" || source === "upload"
              ? source
              : undefined;
        }
        items.push(score);
      } catch (error) {
        if (!(error instanceof InputError)) throw error;
        reasons.set(error.message, (reasons.get(error.message) ?? 0) + 1);
        if (failures.length < 6) {
          const label = [row.title, row.song_name, row.song_id, row.id, row.musicId]
            .find((v) => (typeof v === "string" && v.trim()) || typeof v === "number");
          failures.push(
            `第 ${position + 1} 条 · ${String(label ?? "未知曲目").slice(0, 55)} · ${error.message}`,
          );
        }
      }
    }
    if (!items.length) throw new InputError("没有可导入的成绩。" + failures[0]);
    const scores = bestScores(items);
    const timeCounts = { play: 0, last: 0, upload: 0, unknown: 0, missing: 0 };
    for (const score of scores) timeCounts[stampKind(score)]++;
    return {
      preview: {
        format,
        timeCounts,
        adx: !!metadata || (history && payload.source === "adx"),
        count: scores.length,
        duplicates: items.length - scores.length,
        skipped: rows.length - items.length,
        failures,
        skipReasons: Array.from(reasons, ([reason, count]) => ({ reason, count })),
        items: scores.slice(0, 3),
      },
      scores,
    };
  }
  function mergeArchive(
    source: "local" | "adx",
    rows: Score[],
    name: string,
    previous?: Profile,
  ) {
    const scores = bestScores([...(previous?.scores || []), ...rows]);
    const result = profile({
      source,
      name:
        name || previous?.name || (source === "adx" ? "AstroDX" : "本地玩家"),
      code: "",
      scores,
    });
    const date = result.updated.slice(0, 10);
    result.trend = [
      ...(previous?.trend || []).filter((p) => p.date !== date),
      { date, total: result.rating },
    ].slice(-365);
    return result;
  }
  return {
    byId,
    findSong,
    makeScore,
    profile,
    bestScores,
    readScore,
    parseScores,
    mergeArchive,
  };
}
