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
  return 1.25 * (0.4 + 0.6 * Math.min(1, distance / span));
}

export type RulerMetrics = {
  scrollY: number;
  docH: number;
  vh: number;
  navOffset: number;
  maxScroll: number;
  scrollP: number;
  base: number;
  span: number;
  needleY: number;
  drift: number;
};

export function readMetrics(navOffset: number, scrollY: number): RulerMetrics {
  const vh = window.innerHeight;
  const docH = Math.max(
    document.documentElement.scrollHeight,
    document.body.scrollHeight,
    vh,
  );
  const maxScroll = Math.max(1, docH - vh);
  const y = clamp(scrollY, 0, maxScroll);
  const scrollP = y / maxScroll;
  const base = navOffset + 12;
  const span = Math.max(1, vh - navOffset - 24);
  const needleY = base + scrollP * span;
  const drift = base - scrollP * (navOffset + 24);

  return {
    scrollY: y,
    docH,
    vh,
    navOffset,
    maxScroll,
    scrollP,
    base,
    span,
    needleY,
    drift,
  };
}

export function tickDocumentY(percent: number, docH: number): number {
  return (percent / 100) * docH;
}

export function tickRestY(percent: number, metrics: RulerMetrics): number {
  return tickDocumentY(percent, metrics.docH) - metrics.scrollY + metrics.drift;
}

export function tickZoomY(percent: number, metrics: RulerMetrics): number {
  return metrics.base + (percent / 100) * metrics.span;
}

export function mappedAnchorY(anchorTop: number, metrics: RulerMetrics): number {
  return metrics.base + (anchorTop / Math.max(1, metrics.docH)) * metrics.span;
}

export function scrollFromRailY(clientY: number, metrics: RulerMetrics): number {
  const progress = clamp((clientY - metrics.base) / metrics.span, 0, 1);
  return progress * metrics.maxScroll;
}
