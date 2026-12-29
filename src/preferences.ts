import { createContext, useContext } from "react";
import type { Profile } from "../shared/model";
export const defaults = {
  theme: "light",
  accent: "blue",
  less: false,
  name: "",
  avatar: "",
  hideCode: false,
  dragon: false,
  icons: true,
  marks: true,
  digits: 4,
  sort: "时间",
  grid: true,
  speed: 6,
  rate: 1,
  mirror: "none",
  stats: true,
  fx: true,
  mute: false,
  report: 0,
};
export type Prefs = typeof defaults;
export const Preferences = createContext(defaults);
export const usePrefs = () => useContext(Preferences);
export function readPrefs(): Prefs {
  let stored: Partial<Prefs> = {};
  try {
    stored =
      JSON.parse(localStorage.getItem("maipulse.preferences") || "{}") || {};
    return {
      ...defaults,
      theme: localStorage.getItem("theme") === "dark" ? "dark" : "light",
      less: localStorage.getItem("reduce") === "1",
      ...stored,
      grid: localStorage.getItem("best") !== "list",
    };
  } catch {
    return defaults;
  }
}
export function portrait(p: Profile, v: Prefs) {
  return (
    v.avatar ||
    (!v.dragon && p.icon
      ? "https://assets2.lxns.net/maimai/icon/" + Number(p.icon) + ".png"
      : "/dragon.webp")
  );
}
export const scoreOrders = [
  "时间",
  "Rating",
  "达成率",
  "达成率升序",
  "定数",
  "DX 分数",
  "次数降序",
  "次数升序",
];
export const rates = [0.25, 0.5, 0.75, 1, 1.25, 1.5];
export const mirrors = ["none", "horizontal", "vertical", "rotate180"];
export const mirrorNames = ["关闭", "左右", "上下", "旋转 180°"];
