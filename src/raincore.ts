// RainCore reports are remote JSON. Keep usable sections when optional data is incomplete.
function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
const entries = (value: unknown) =>
  Array.isArray(value) ? value.map(record) : [];
const finite = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n);
const count = (n: unknown) =>
  finite(n) && Number.isSafeInteger(n) && n >= 0 ? n : undefined;
const label = (s: unknown) => (typeof s === "string" ? s.trim() : "");
function axes(value: unknown) {
  return entries(value).flatMap(({ label: name, score }) =>
    label(name) && finite(score) ? [{ label: label(name), score }] : [],
  );
}

export function readAnalysis(value: unknown) {
  const a = record(value);
  const totalNotes = count(a.totalNotes);
  if (!totalNotes) return null;
  const tag = record(a.difficultyTag);
  return {
    totalNotes,
    playableNotes: count(a.playableNotes),
    tapCount: count(a.tapCount),
    holdCount: count(a.holdCount),
    slideCount: count(a.slideCount),
    touchCount: count(a.touchCount),
    breakCount: count(a.breakCount),
    exCount: count(a.exCount),
    peakMeasure: count(a.peakMeasure),
    peakMeasureNotes: count(a.peakMeasureNotes),
    minBpm: finite(a.minBpm) ? a.minBpm : undefined,
    maxBpm: finite(a.maxBpm) ? a.maxBpm : undefined,
    divisorChanges: count(a.divisorChanges),
    radarAxes: axes(a.radarAxes),
    evaluationAxes: axes(a.evaluationAxes),
    patterns: entries(a.patterns).flatMap((p) => {
      const measure = count(p.measure);
      if (measure == null || !label(p.label)) return [];
      return [
        {
          label: label(p.label),
          measure,
          beat: finite(p.beat) ? p.beat : NaN,
          details: label(p.details),
          id: label(p.id),
        },
      ];
    }),
    difficultyTag: finite(tag.estimatedLevel)
      ? {
          estimatedLevel: tag.estimatedLevel,
          label: label(tag.label),
          actualLevel: finite(tag.actualLevel) ? tag.actualLevel : undefined,
          deviation: finite(tag.deviation) ? tag.deviation : undefined,
          topFeatures: entries(tag.topFeatures).flatMap((f) =>
            label(f.name) && label(f.label) && finite(f.value)
              ? [{ label: label(f.label), name: label(f.name), value: f.value }]
              : [],
          ),
        }
      : undefined,
  };
}
export type Analysis = NonNullable<ReturnType<typeof readAnalysis>>;
