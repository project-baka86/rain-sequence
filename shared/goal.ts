import { displayCombo, grade, type Score } from "./model.ts";

const thresholds: Record<string, number> = {
  S: 97,
  SS: 99,
  SSS: 100,
  "SSS+": 100.5,
  将: 100,
  霸: 80,
};
export function goalStatus(target: string, s?: Score) {
  const minimum = thresholds[target];
  if (!s) return { ok: false, detail: "暂无记录", priority: Infinity };
  const ok =
    typeof minimum === "number"
      ? s.achievement >= minimum
      : ["极", "FC"].includes(target)
        ? !!s.fc
        : ["神", "AP"].includes(target)
          ? s.fc.startsWith("ap")
          : s.fs.startsWith("fsd");
  const gap = minimum - s.achievement;
  const detail =
    typeof minimum === "number"
      ? ok
        ? grade(s.achievement)
        : "差 " + gap.toFixed(4) + "%"
      : ["舞舞", "FDX"].includes(target)
        ? displayCombo(s.fs) || "无同步"
        : displayCombo(s.fc) || "无连击";
  return {
    ok,
    detail,
    priority: ok
      ? Infinity
      : typeof minimum === "number"
        ? gap
        : 101 - s.achievement,
  };
}
export function tint(mode: string, s?: Score, ok?: boolean) {
  if (!s) return ["未知", "empty"];
  if (mode === "目标") return ok ? ["达标", "jade"] : ["待练", "rose"];
  if (mode === "同步")
    return [
      displayCombo(s.fs) || "未同步",
      s.fs.startsWith("fsd") ? "sky" : s.fs ? "jade" : "muted",
    ];
  if (mode === "连击")
    return [
      displayCombo(s.fc) || "未 FC",
      s.fc.startsWith("ap") ? "gold" : s.fc ? "jade" : "muted",
    ];
  return [
    grade(s.achievement),
    s.achievement >= 100.5
      ? "gold"
      : s.achievement >= 100
        ? "violet"
        : s.achievement >= 99
          ? "sky"
          : s.achievement >= 97
            ? "jade"
            : "muted",
  ];
}
