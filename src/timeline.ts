import { tempoLine } from "../shared/tempo";
import { rhythm } from "../shared/research";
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
  const source = {
    duration,
    events: chart.notes.map((n) => ({
      time: (n.timingMs - offset) / 1000,
      type: n.type,
      lane: n.position,
    })),
  };
  const density = rhythm(source);
  const bpmAt = (seconds: number) =>
    timing.bpmAtBeat(timing.beatFromMs(seconds * 1000 + offset));
  const tempo = tempoLine(
    duration,
    bpmAt(0),
    [...(chart.bpmEvents || [])]
      .sort((a, b) => a.timing - b.timing)
      .map(({ timing: beat, bpm }) => ({
        time: (timing.msFromBeat(beat) - offset) / 1000,
        bpm,
      })),
  );
  return {
    bpmAt,
    tempo,
    chart,
    duration,
    density,
    source,
    secondsAt: (beat: number) => (timing.msFromBeat(beat) - offset) / 1000,
    beat: (seconds: number) => timing.beatFromMs(seconds * 1000 + offset),
  };
}
