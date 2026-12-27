import { difficulties, grade, type Score } from "./model.ts";

function cell(value: string | number) {
  if (typeof value === "number") return String(value);
  // A quoted spreadsheet field can still execute a formula.
  const safe = /^[\s\u0000-\u001f]*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function scoreCsv(rows: readonly Score[]) {
  const header =
    "曲目 ID,曲名,谱面,难度,等级,定数,达成率 (%),评级,Rating,DX 分数,连击,同步,游玩次数,时间类型,时间";
  const lines = rows.map((s) =>
    [
      s.id,
      s.title,
      s.type === "dx" ? "DX" : "SD",
      difficulties[s.index] ?? "",
      s.level,
      s.ds,
      s.achievement.toFixed(4),
      grade(s.achievement),
      s.ra,
      s.dx,
      s.fc,
      s.fs,
      s.playCount ?? "",
      !s.time
        ? ""
        : s.timeSource === "upload"
          ? "上传"
          : s.timeSource === "last"
            ? "最后游玩"
            : s.timeSource === "play"
              ? "游玩"
              : "未标明",
      s.time ?? "",
    ]
      .map(cell)
      .join(","),
  );
  return "\ufeff" + [header, ...lines].join("\r\n") + "\r\n";
}
