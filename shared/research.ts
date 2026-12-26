export type DensitySource = {
  duration: number;
  events: { time: number; type: string }[];
};
export function profileSegments(source: DensitySource, step: 2 | 5 | 10) {
  const { duration, events } = source;
  if (!Number.isFinite(duration) || duration < 0.2 || duration > 7200)
    return [];
  // Merge a sub-second tail to avoid inflating density at the chart boundary.
  const count = Math.max(
    1,
    Math.floor(duration / step) + (duration % step >= 1 ? 1 : 0),
  );
  const sections = Array.from({ length: count }, (_, i) => ({
    from: i * step,
    to: i === count - 1 ? duration : (i + 1) * step,
    total: 0,
    slide: 0,
    hold: 0,
    touch: 0,
    tap: 0,
    rate: 0,
  }));
  for (const { time, type } of events) {
    if (
      !Number.isFinite(time) ||
      time < 0 ||
      time >= duration ||
      type.includes("hold-end")
    )
      continue;
    const row = sections[Math.min(count - 1, Math.floor(time / step))];
    if (type === "slide") row.slide++;
    else if (type.startsWith("touch")) row.touch++;
    else if (type.startsWith("hold-start")) row.hold++;
    else row.tap++;
    row.total++;
  }
  for (const row of sections) row.rate = row.total / (row.to - row.from);
  return sections;
}

export function rhythm(source: DensitySource) {
  const { duration, events } = source;
  if (!Number.isFinite(duration) || duration <= 0) return [];
  const density = Array<number>(Math.min(100, Math.ceil(duration))).fill(0);
  for (const { time, type } of events) {
    if (
      !Number.isFinite(time) ||
      time < 0 ||
      time >= duration ||
      type.includes("hold-end")
    )
      continue;
    density[
      Math.min(
        density.length - 1,
        Math.floor((time / duration) * density.length),
      )
    ]++;
  }
  return density;
}
