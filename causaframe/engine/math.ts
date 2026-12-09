import type { CameraKey, Vec3 } from "./types";

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function smootherstep(value: number): number {
  const x = clamp(value, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

export function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function scale(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}

export function lerp(a: Vec3, b: Vec3, u: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
}

export function length(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

export function finiteVec(a: Vec3): boolean {
  return a.every((n) => Number.isFinite(n));
}

/** Arc-length interpolation. `u` is eased so departures and arrivals settle. */
export function pointOnPolyline(points: Vec3[], u: number): Vec3 {
  if (points.length === 0) return [0, 0, 0];
  if (points.length === 1) return [...points[0]];
  const eased = smootherstep(u);
  const marks = [0];
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += length(sub(points[i], points[i - 1]));
    marks.push(total);
  }
  if (total < 1e-8) return [...points[0]];
  const dist = eased * total;
  let index = 1;
  while (index < marks.length - 1 && marks[index] < dist) index += 1;
  const span = marks[index] - marks[index - 1] || 1;
  const local = (dist - marks[index - 1]) / span;
  return lerp(points[index - 1], points[index], local);
}

/**
 * Piecewise smootherstep between camera keys.
 * The camera settles on each key instead of swinging past it.
 */
export function sampleCameraKeys(keys: CameraKey[], time: number): {
  position: Vec3;
  lookAt: Vec3;
  fov: number;
} {
  if (keys.length === 0) {
    return { position: [4, 3, 6], lookAt: [0, 0, 0], fov: 30 };
  }
  if (time <= keys[0].t) {
    return { position: [...keys[0].position], lookAt: [...keys[0].lookAt], fov: keys[0].fov };
  }
  const last = keys[keys.length - 1];
  if (time >= last.t) {
    return { position: [...last.position], lookAt: [...last.lookAt], fov: last.fov };
  }
  let index = 0;
  while (index < keys.length - 2 && keys[index + 1].t < time) index += 1;
  const a = keys[index];
  const b = keys[index + 1];
  const span = b.t - a.t || 1;
  const u = smootherstep((time - a.t) / span);
  return {
    position: lerp(a.position, b.position, u),
    lookAt: lerp(a.lookAt, b.lookAt, u),
    fov: a.fov + (b.fov - a.fov) * u,
  };
}

export function formatClock(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function slug(value: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return cleaned || "item";
}
