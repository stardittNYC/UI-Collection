import type { FluidDepthStop, FluidDepthZone, FluidLevelTheme } from "./types";

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

export function expDamp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export function jumpDuration(distance: number, viewportHeight: number): number {
  const span = Math.max(1, 2.5 * viewportHeight);
  return 1.15 * (0.4 + 0.6 * Math.min(1, distance / span));
}

export type FluidMetrics = {
  scrollY: number;
  docH: number;
  vh: number;
  navOffset: number;
  maxScroll: number;
  scrollP: number;
  trackTop: number;
  trackBottomInset: number;
  trackHeight: number;
};

const TRACK_VERTICAL_INSET = 24;

export function readMetrics(navOffset: number, scrollY: number): FluidMetrics {
  const vh = window.innerHeight;
  const docH = Math.max(
    document.documentElement.scrollHeight,
    document.body.scrollHeight,
    vh,
  );
  const maxScroll = Math.max(1, docH - vh);
  const y = clamp(scrollY, 0, maxScroll);
  const scrollP = y / maxScroll;
  const trackTop = Math.max(0, navOffset) + TRACK_VERTICAL_INSET;
  const trackBottomInset = TRACK_VERTICAL_INSET;
  const trackHeight = Math.max(1, vh - trackTop - trackBottomInset);

  return {
    scrollY: y,
    docH,
    vh,
    navOffset,
    maxScroll,
    scrollP,
    trackTop,
    trackBottomInset,
    trackHeight,
  };
}

export function scrollFromTrackY(clientY: number, metrics: FluidMetrics): number {
  const ratio = clamp((clientY - metrics.trackTop) / metrics.trackHeight, 0, 1);
  return ratio * metrics.maxScroll;
}

export function sectionRatio(sectionTop: number, metrics: FluidMetrics): number {
  const jumpY = Math.max(0, sectionTop - metrics.navOffset);
  return clamp(jumpY / metrics.maxScroll, 0, 1);
}

const DARK_DEPTH_STOPS: FluidDepthStop[] = [
  { t: 0.0, r: 103, g: 232, b: 249 }, // Surface Cyan (#67e8f9)
  { t: 0.45, r: 14, g: 116, b: 144 }, // Twilight Teal (#0e7490)
  { t: 0.78, r: 10, g: 37, b: 64 },   // Deep Navy (#0a2540)
  { t: 1.0, r: 5, g: 15, b: 29 },     // Abyssal Blue (#050f1d)
];

const LIGHT_DEPTH_STOPS: FluidDepthStop[] = [
  { t: 0.0, r: 6, g: 182, b: 212 },   // Glacial Aqua (#06b6d4)
  { t: 0.45, r: 14, g: 116, b: 144 }, // Coastal Teal (#0e7490)
  { t: 0.78, r: 22, g: 78, b: 99 },  // Pelagic Slate (#164e63)
  { t: 1.0, r: 12, g: 34, b: 56 },    // Abyssal Indigo (#0c2238)
];

export type RgbColor = {
  r: number;
  g: number;
  b: number;
  css: string;
};

export function getDepthColor(progress: number, theme: FluidLevelTheme): RgbColor {
  const p = clamp(progress, 0, 1);
  const stops = theme === "light" ? LIGHT_DEPTH_STOPS : DARK_DEPTH_STOPS;
  let a = stops[0];
  let b = stops[stops.length - 1];

  for (let i = 0; i < stops.length - 1; i++) {
    if (p >= stops[i].t && p <= stops[i + 1].t) {
      a = stops[i];
      b = stops[i + 1];
      break;
    }
  }

  const localT = clamp((p - a.t) / Math.max(0.001, b.t - a.t), 0, 1);
  const r = Math.round(lerp(a.r, b.r, localT));
  const g = Math.round(lerp(a.g, b.g, localT));
  const bl = Math.round(lerp(a.b, b.b, localT));

  return { r, g, b: bl, css: `rgb(${r}, ${g}, ${bl})` };
}

export function getDepthZone(progress: number): FluidDepthZone {
  const p = clamp(progress, 0, 1);
  if (p < 0.25) return "SURFACE";
  if (p < 0.65) return "TWILIGHT";
  return "ABYSS";
}
