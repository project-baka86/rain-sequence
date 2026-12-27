/** Seconds are already mapped through TimingTimeline and the chart offset. */
export function tempoLine(
  duration: number,
  initial: number,
  events: { time: number; bpm: number }[],
) {
  const points = [{ time: 0, bpm: initial }];
  for (const { time, bpm } of events) {
    if (
      !Number.isFinite(time) ||
      !Number.isFinite(bpm) ||
      bpm <= 0 ||
      time < 0 ||
      time >= duration
    )
      continue;
    if (time === points.at(-1)!.time) points.pop();
    if (points.at(-1)?.bpm !== bpm) points.push({ time, bpm });
  }
  let min = Infinity,
    max = 0;
  for (const p of points) {
    min = Math.min(min, p.bpm);
    max = Math.max(max, p.bpm);
  }
  if (min === max) return { path: "", min, max };
  const y = (v: number) => +(40 - (34 * (v - min)) / (max - min)).toFixed(2);
  const path = ["M0 " + y(points[0].bpm)];
  for (const point of points.slice(1))
    path.push(
      "H" + ((1000 * point.time) / duration).toFixed(2) + "V" + y(point.bpm),
    );
  return { path: path.join("") + "H1000", min, max };
}
