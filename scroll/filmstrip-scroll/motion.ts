export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

export function power3Out(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

export function expDamp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export function smoothstep(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

export function jumpDuration(distance: number, viewportHeight: number): number {
  const span = Math.max(1, 2.5 * viewportHeight);
  return 1.15 * (0.4 + 0.6 * Math.min(1, distance / span));
}

export type FilmstripMetrics = {
  scrollY: number;
  docH: number;
  vh: number;
  navOffset: number;
  maxScroll: number;
  scrollP: number;
  playheadY: number;
  inset: number;
  trackTop: number;
  trackHeight: number;
};

const PLAYHEAD_INSET = 10;

export function readMetrics(navOffset: number, scrollY: number): FilmstripMetrics {
  const vh = window.innerHeight;
  const docH = Math.max(
    document.documentElement.scrollHeight,
    document.body.scrollHeight,
    vh,
  );
  const maxScroll = Math.max(1, docH - vh);
  const y = clamp(scrollY, 0, maxScroll);
  const scrollP = y / maxScroll;
  const inset = PLAYHEAD_INSET;
  const trackTop = Math.max(0, navOffset);
  const trackHeight = Math.max(1, vh - trackTop);
  const playheadY =
    trackTop + inset + scrollP * Math.max(1, trackHeight - inset * 2);

  return {
    scrollY: y,
    docH,
    vh,
    navOffset,
    maxScroll,
    scrollP,
    playheadY,
    inset,
    trackTop,
    trackHeight,
  };
}

export function scrollFromRailY(clientY: number, metrics: FilmstripMetrics): number {
  const span = Math.max(1, metrics.trackHeight - metrics.inset * 2);
  const progress = clamp((clientY - metrics.trackTop - metrics.inset) / span, 0, 1);
  return progress * metrics.maxScroll;
}

export function slateCenterY(sectionTop: number, metrics: FilmstripMetrics): number {
  const jumpY = Math.max(0, sectionTop - metrics.navOffset);
  const progress = clamp(jumpY / metrics.maxScroll, 0, 1);
  return (
    metrics.trackTop +
    metrics.inset +
    progress * Math.max(1, metrics.trackHeight - metrics.inset * 2)
  );
}

export function frameIndex(progress: number, totalFrames: number): number {
  const frames = Math.max(1, totalFrames);
  return clamp(Math.round(progress * (frames - 1)) + 1, 1, frames);
}

export function padFrame(frame: number, totalFrames: number): string {
  const width = Math.max(3, String(Math.max(1, totalFrames)).length);
  return String(frame).padStart(width, "0");
}

export function sectionProgress(sectionTop: number, metrics: FilmstripMetrics): number {
  const jumpY = Math.max(0, sectionTop - metrics.navOffset);
  return clamp(jumpY / metrics.maxScroll, 0, 1);
}
