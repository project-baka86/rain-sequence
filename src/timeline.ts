import {
  parseSimaiChart,
  TimingTimeline,
} from "../vendor/maimai-chart-engine/src";
import type { ChartDifficulty } from "../vendor/maimai-chart-engine/src";

export function timeline(raw: string, diff: number) {
  const chart = parseSimaiChart(raw, diff as ChartDifficulty);
  if (chart.difficulty !== diff || !chart.notes.length || !(chart.bpm > 0))
    throw Error("没有匹配的谱面");
  const timing = TimingTimeline.fromChart(chart);
  // The engine prepends a measure. The media clock starts at the song's first sample.
  const offset = 240000 / chart.bpm - (chart.firstMs ?? 0);
  const duration = (timing.msFromBeat(chart.measures * 4) - offset) / 1000;
  if (!Number.isFinite(duration) || duration <= 0) throw Error("谱面时长无效");
  const density = Array<number>(100).fill(0);
  for (const n of chart.notes) {
    const bin = Math.floor((n.timingMs - offset) / (10 * duration));
    density[Math.max(0, Math.min(99, bin))]++;
  }
  return {
    chart,
    duration,
    density,
    secondsAt: (beat: number) => (timing.msFromBeat(beat) - offset) / 1000,
    beat: (seconds: number) => timing.beatFromMs(seconds * 1000 + offset),
  };
}
