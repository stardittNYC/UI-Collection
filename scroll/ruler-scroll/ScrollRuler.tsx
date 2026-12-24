"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type Lenis from "lenis";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  clamp,
  easeInOutCubic,
  easeOutExpo,
  expDamp,
  jumpDuration,
  lerp,
  mappedAnchorY,
  power3Out,
  readMetrics,
  scrollFromRailY,
  smoothstep,
  tickRestY,
  tickZoomY,
  type RulerMetrics,
} from "./motion";
import { useLenis } from "./SmoothScrollProvider";
import "./scroll-ruler.css";
import type { ScrollRulerMode, ScrollRulerProps } from "./types";

gsap.registerPlugin(ScrollTrigger);

const TICK_COUNT = 101;
const INTRO_DURATION = 1;
const INTRO_STAGGER = 0.01;
const APPROACH_PX = 240;
const FLIP_PX = 200;
const LETTER_STAGGER = 0.16;
const ARC_PX = 28;
const QUEUE_SIZE = 16;
const RIDE_SIZE = 20;
const ACTIVE_SIZE = 34;
const PILE_SIZE = 16;

type SectionMeasure = {
  id: string;
  label: string;
  top: number;
};

type LetterMetric = {
  width: number;
  offset: number;
};

type LabelRuntime = {
  opacity: number;
  flash: number;
  idleFor: number;
  snapFrom: number | null;
  snapTo: number | null;
  snapT: number;
  snapLocked: number | null;
};

type Pose = {
  y: number;
  drawY: number;
  size: number;
  opacity: number;
  rotation: number;
  flipP: number;
  riding: boolean;
  shift: number;
};

type LabelBox = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

function detectMode(): ScrollRulerMode {
  if (typeof window === "undefined") return "pending";
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) return "reduced";
  const wide = window.matchMedia("(min-width: 1024px)").matches;
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (wide && fine) return "interactive";
  return "native";
}

function measureSections(sections: ScrollRulerProps["sections"]): SectionMeasure[] {
  return sections.map((section) => {
    const el = document.getElementById(section.id);
    const top = el ? el.getBoundingClientRect().top + window.scrollY : 0;
    return { ...section, top };
  });
}

function scrollToY(
  lenis: Lenis | null,
  target: number,
  options: { duration?: number; lerp?: number; immediate?: boolean },
) {
  const y = Math.max(0, target);
  if (lenis) {
    if (options.immediate) {
      lenis.scrollTo(y, { immediate: true, force: true });
      return;
    }
    if (options.lerp != null) {
      lenis.scrollTo(y, { lerp: options.lerp, force: true });
      return;
    }
    lenis.scrollTo(y, {
      duration: options.duration ?? 1.25,
      easing: easeOutExpo,
      force: true,
    });
    return;
  }

  if (options.immediate || options.lerp != null) {
    window.scrollTo({ top: y, behavior: "auto" });
    return;
  }

  const start = window.scrollY;
  const delta = y - start;
  const duration = (options.duration ?? 1.25) * 1000;
  const started = performance.now();

  const step = (now: number) => {
    const t = clamp((now - started) / duration, 0, 1);
    window.scrollTo(0, start + delta * easeOutExpo(t));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function ScrollRuler({
  sections,
  side = "right",
  navOffset = 48,
  railWidth = 60,
  showOdometer = true,
  enableVelocityStretch = true,
  enableHoverZoom = true,
  lenis: lenisProp,
}: ScrollRulerProps) {
  const contextLenis = useLenis();
  const lenis = lenisProp === undefined ? contextLenis : lenisProp;

  const [mode, setMode] = useState<ScrollRulerMode>("pending");
  const rootRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const pctRefs = useRef<(HTMLDivElement | null)[]>([]);
  const needleRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const bracketRef = useRef<HTMLDivElement>(null);
  const odoRef = useRef<HTMLDivElement>(null);
  const digitRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const labelRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const letterRefs = useRef<(HTMLSpanElement | null)[][]>([]);
  const poolTopRef = useRef<HTMLDivElement>(null);
  const poolBottomRef = useRef<HTMLDivElement>(null);

  const lenisRef = useRef(lenis);
  const sectionsRef = useRef(sections);
  const navOffsetRef = useRef(navOffset);
  const flagsRef = useRef({ showOdometer, enableVelocityStretch, enableHoverZoom, side });

  lenisRef.current = lenis;
  sectionsRef.current = sections;
  navOffsetRef.current = navOffset;
  flagsRef.current = { showOdometer, enableVelocityStretch, enableHoverZoom, side };

  const percents = useMemo(() => Array.from({ length: TICK_COUNT }, (_, i) => i), []);
  const majorPercents = useMemo(
    () => percents.filter((pct) => pct % 5 === 0),
    [percents],
  );

  useEffect(() => {
    const update = () => setMode(detectMode());
    update();
    const queries = [
      window.matchMedia("(prefers-reduced-motion: reduce)"),
      window.matchMedia("(min-width: 1024px)"),
      window.matchMedia("(hover: hover) and (pointer: fine)"),
    ];
    queries.forEach((query) => query.addEventListener("change", update));
    window.addEventListener("resize", update);
    return () => {
      queries.forEach((query) => query.removeEventListener("change", update));
      window.removeEventListener("resize", update);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (mode === "interactive") {
      root.classList.add("scroll-ruler-active");
    } else {
      root.classList.remove("scroll-ruler-active");
    }
    return () => root.classList.remove("scroll-ruler-active");
  }, [mode]);

  useEffect(() => {
    if (mode !== "interactive") return;

    const rail = railRef.current;
    if (!rail) return;

    let metrics = readMetrics(navOffsetRef.current, window.scrollY);
    let measured = measureSections(sectionsRef.current);
    let letterMetrics: LetterMetric[][] = sectionsRef.current.map((section) =>
      section.label.split("").map(() => ({ width: 10, offset: 0 })),
    );

    const measureLetters = () => {
      letterMetrics = sectionsRef.current.map((section, sectionIndex) => {
        const letters = letterRefs.current[sectionIndex] ?? [];
        let offset = 0;
        return section.label.split("").map((_, letterIndex) => {
          const node = letters[letterIndex];
          const width = node?.offsetWidth || 10;
          const metric = { width, offset };
          offset += width;
          return metric;
        });
      });
    };

    const refresh = () => {
      measured = measureSections(sectionsRef.current);
      metrics = readMetrics(navOffsetRef.current, lenisRef.current?.scroll ?? window.scrollY);
      measureLetters();
      ScrollTrigger.refresh();
    };

    refresh();
    const fontsReady = document.fonts?.ready.then(() => {
      measureLetters();
    });

    const resizeObserver = new ResizeObserver(() => refresh());
    resizeObserver.observe(document.body);
    window.addEventListener("resize", refresh);

    let lastTime = performance.now();
    let lastScroll = metrics.scrollY;
    let smoothSpeed = 0;
    let zoom = 0;
    let zoomTarget = 0;
    let hoverTimer = 0;
    let pointerInside = false;
    let pointerY = metrics.vh / 2;
    let dragging = false;
    let pointerDown = false;
    let pointerStartY = 0;
    let pointerMoved = 0;
    let hoveredLabel = -1;
    const introStarted = performance.now();

    const labelState: LabelRuntime[] = sectionsRef.current.map(() => ({
      opacity: 0.35,
      flash: 0,
      idleFor: 0,
      snapFrom: null,
      snapTo: null,
      snapT: 0,
      snapLocked: null,
    }));

    const clearHoverTimer = () => {
      if (hoverTimer) {
        window.clearTimeout(hoverTimer);
        hoverTimer = 0;
      }
    };

    const scheduleZoom = (next: number) => {
      if (!flagsRef.current.enableHoverZoom && next === 1 && !dragging) return;
      clearHoverTimer();
      hoverTimer = window.setTimeout(() => {
        zoomTarget = next;
        hoverTimer = 0;
      }, 150);
    };

    const onPointerEnter = () => {
      pointerInside = true;
      scheduleZoom(1);
    };

    const onPointerLeave = () => {
      pointerInside = false;
      if (!dragging) scheduleZoom(0);
    };

    const onPointerMove = (event: PointerEvent) => {
      const rect = rail.getBoundingClientRect();
      pointerY = event.clientY - rect.top;
      if (!pointerDown) return;
      pointerMoved = Math.max(pointerMoved, Math.abs(event.clientY - pointerStartY));
      if (pointerMoved > 4) {
        dragging = true;
        zoomTarget = 1;
        const next = scrollFromRailY(event.clientY, metrics);
        scrollToY(lenisRef.current, next, { lerp: 0.18 });
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      pointerDown = true;
      dragging = false;
      pointerMoved = 0;
      pointerStartY = event.clientY;
      rail.setPointerCapture(event.pointerId);
      zoomTarget = 1;
    };

    const onPointerUp = (event: PointerEvent) => {
      if (!pointerDown) return;
      pointerDown = false;
      if (rail.hasPointerCapture(event.pointerId)) {
        rail.releasePointerCapture(event.pointerId);
      }
      if (!dragging && pointerMoved <= 4) {
        const target = scrollFromRailY(event.clientY, metrics);
        const distance = Math.abs(target - metrics.scrollY);
        scrollToY(lenisRef.current, target, {
          duration: jumpDuration(distance, metrics.vh),
        });
      }
      dragging = false;
      if (!pointerInside) scheduleZoom(0);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const current = metrics.scrollY;
      let next = current;
      if (event.key === "ArrowDown") next = current + metrics.vh * 0.08;
      else if (event.key === "ArrowUp") next = current - metrics.vh * 0.08;
      else if (event.key === "PageDown") next = current + metrics.vh * 0.9;
      else if (event.key === "PageUp") next = current - metrics.vh * 0.9;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = metrics.maxScroll;
      else return;
      event.preventDefault();
      scrollToY(lenisRef.current, clamp(next, 0, metrics.maxScroll), { duration: 0.45 });
    };

    rail.addEventListener("pointerenter", onPointerEnter);
    rail.addEventListener("pointerleave", onPointerLeave);
    rail.addEventListener("pointermove", onPointerMove);
    rail.addEventListener("pointerdown", onPointerDown);
    rail.addEventListener("pointerup", onPointerUp);
    rail.addEventListener("pointercancel", onPointerUp);
    rail.addEventListener("keydown", onKeyDown);

    const labelCleanups: Array<() => void> = [];
    labelRefs.current.forEach((node, index) => {
      if (!node) return;
      const enter = () => {
        hoveredLabel = index;
      };
      const leave = () => {
        if (hoveredLabel === index) hoveredLabel = -1;
      };
      const click = (event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        const section = measured[index];
        if (!section) return;
        const target = Math.max(0, section.top - navOffsetRef.current);
        scrollToY(lenisRef.current, target, { duration: 1.25 });
        labelState[index].flash = 0.35;
        labelState[index].snapLocked = null;
        labelState[index].snapFrom = null;
        labelState[index].snapTo = null;
      };
      node.addEventListener("pointerenter", enter);
      node.addEventListener("pointerleave", leave);
      node.addEventListener("click", click);
      labelCleanups.push(() => {
        node.removeEventListener("pointerenter", enter);
        node.removeEventListener("pointerleave", leave);
        node.removeEventListener("click", click);
      });
    });

    const computePoses = (
      current: RulerMetrics,
      speed: number,
      dt: number,
      zoomEased: number,
    ): Pose[] => {
      const count = measured.length;
      const flipLine = current.vh * 0.12;
      const poses: Pose[] = [];

      let active = 0;
      for (let i = 0; i < count; i += 1) {
        if (measured[i].top - current.scrollY <= flipLine) active = i;
      }

      const pileCount = active;
      const pileStart = current.navOffset + 28;
      const activeY = pileStart + pileCount * 20 + 26;

      const upcoming: number[] = [];
      for (let i = active + 1; i < count; i += 1) {
        const viewY = measured[i].top - current.scrollY;
        const enterDist = viewY - current.vh;
        if (enterDist >= APPROACH_PX) upcoming.push(i);
      }

      for (let i = 0; i < count; i += 1) {
        const viewY = measured[i].top - current.scrollY;
        const state = labelState[i];
        let flipP = 0;

        const flipSpan = Math.max(FLIP_PX, flipLine - current.navOffset);
        if (i < active) {
          flipP = 1;
        } else {
          flipP = clamp((flipLine - viewY) / flipSpan, 0, 1);
          if (viewY <= current.navOffset + 6) flipP = 1;
          if (i === 0 && current.scrollY < 8) flipP = 1;
        }

        if (state.snapLocked != null) {
          if (speed > 40 && Math.abs(flipP - state.snapLocked) > 0.12) {
            state.snapLocked = null;
          } else {
            flipP = state.snapLocked;
          }
        }

        if (state.snapFrom != null && state.snapTo != null) {
          state.snapT = clamp(state.snapT + dt / 0.7, 0, 1);
          flipP = lerp(state.snapFrom, state.snapTo, easeInOutCubic(state.snapT));
          if (state.snapT >= 1) {
            state.snapLocked = state.snapTo;
            state.snapFrom = null;
            state.snapTo = null;
          }
        } else if (state.snapLocked == null && flipP > 0.02 && flipP < 0.98) {
          if (speed < 30) state.idleFor += dt;
          else state.idleFor = 0;
          if (state.idleFor >= 0.4) {
            state.snapFrom = flipP;
            state.snapTo = flipP >= 0.5 ? 1 : 0;
            state.snapT = 0;
            state.idleFor = 0;
          }
        } else {
          state.idleFor = 0;
        }

        const enterDist = viewY - current.vh;
        const approachP =
          i <= active ? 1 : clamp(1 - enterDist / APPROACH_PX, 0, 1);
        const upcomingIndex = upcoming.indexOf(i);
        const queueFromBottom =
          upcomingIndex === -1 ? 0 : upcoming.length - 1 - upcomingIndex;
        const queueY = current.vh - 36 - queueFromBottom * 20;
        const queueCeiling =
          upcoming.length > 0
            ? current.vh - 36 - upcoming.length * 20 - 10
            : current.vh - 52;
        const rideY = clamp(viewY, flipLine, Math.min(current.vh - 52, queueCeiling));

        let y = rideY;
        let size = RIDE_SIZE;
        let opacity = 0.35;
        let rotation = -90;
        let riding = false;
        let shift = 0;

        if (i < active) {
          y = pileStart + i * 20;
          size = PILE_SIZE;
          opacity = 0.55;
          rotation = 0;
        } else if (i === active || flipP > 0) {
          const pileY = i === active ? activeY : pileStart + i * 20;
          y = lerp(rideY, pileY, easeInOutCubic(flipP));
          size = lerp(RIDE_SIZE, i === active ? ACTIVE_SIZE : PILE_SIZE, flipP);
          opacity = lerp(0.35, i === active ? 1 : 0.55, flipP);
          rotation = lerp(-90, 0, flipP);
          riding = flipP < 0.98;
        } else if (approachP > 0) {
          const lift = easeInOutCubic(clamp(approachP / 0.62, 0, 1));
          const spin = easeInOutCubic(clamp((approachP - 0.58) / 0.42, 0, 1));
          y = lerp(queueY, rideY, lift);
          size = lerp(QUEUE_SIZE, RIDE_SIZE, approachP);
          opacity = 0.35;
          rotation = lerp(0, -90, spin);
          riding = spin > 0.35;
          shift = lerp(52, 0, spin);
        } else {
          y = queueY;
          size = QUEUE_SIZE;
          opacity = 0.35;
          rotation = 0;
          shift = 52;
        }

        if (zoomEased > 0.001) {
          const zoomY = mappedAnchorY(measured[i].top, current);
          y = lerp(y, zoomY, zoomEased);
          size = lerp(size, 16, zoomEased);
          opacity = lerp(opacity, 0.85, zoomEased);
          rotation = lerp(rotation, 0, zoomEased);
          flipP = lerp(flipP, 1, zoomEased);
          riding = riding && zoomEased < 0.5;
          shift = lerp(shift, 0, zoomEased);
        }

        poses.push({ y, drawY: y, size, opacity, rotation, flipP, riding, shift });
      }

      const wordHalf = (index: number, pose: Pose) => {
        const width = (letterMetrics[index] ?? []).reduce((sum, item) => sum + item.width, 0);
        const radians = (Math.abs(pose.rotation) * Math.PI) / 180;
        const height = pose.size * 1.15;
        return (Math.abs(width * Math.sin(radians)) + Math.abs(height * Math.cos(radians))) / 2 + 2;
      };

      poses.forEach((pose, index) => {
        const half = wordHalf(index, pose);
        const queuedBelow = poses.some(
          (other, otherIndex) =>
            otherIndex > index && Math.abs(other.rotation) < 20 && other.y > current.vh - 120,
        );
        const floor = queuedBelow ? current.vh - 36 - 28 : current.vh - 16;
        pose.y = clamp(pose.y, current.navOffset + half + 8, floor - half);
      });

      const order = poses
        .map((pose, index) => ({ pose, index }))
        .sort((a, b) => a.pose.y - b.pose.y);
      for (let i = 1; i < order.length; i += 1) {
        const prev = order[i - 1];
        const next = order[i];
        const prevHalf = wordHalf(prev.index, prev.pose);
        const nextHalf = wordHalf(next.index, next.pose);
        const gap = prevHalf + nextHalf + 10;
        if (next.pose.y - prev.pose.y < gap) {
          next.pose.y = prev.pose.y + gap;
        }
      }

      poses.forEach((pose, index) => {
        const half = wordHalf(index, pose);
        pose.y = clamp(pose.y, half + 8, current.vh - half - 16);
      });

      return poses;
    };

    const tick = () => {
      const now = performance.now();
      const dt = clamp((now - lastTime) / 1000, 0.001, 0.05);
      lastTime = now;

      const scrollY = lenisRef.current?.animatedScroll ?? lenisRef.current?.scroll ?? window.scrollY;
      metrics = readMetrics(navOffsetRef.current, scrollY);
      const instantSpeed = Math.abs(scrollY - lastScroll) / dt;
      lastScroll = scrollY;
      smoothSpeed = expDamp(smoothSpeed, instantSpeed, 6, dt);
      const velocity = clamp(smoothSpeed / 3000, 0, 1);

      zoom = expDamp(zoom, zoomTarget, 10, dt);
      const zoomEased = easeInOutCubic(zoom);
      const introElapsed = (now - introStarted) / 1000;
      const poses = computePoses(metrics, instantSpeed, dt, zoomEased);

      const visualRect = (index: number): LabelBox | null => {
        const node = labelRefs.current[index];
        if (!node) return null;
        if (node.classList.contains("is-flipping")) {
          const letters = (letterRefs.current[index] ?? []).filter(Boolean) as HTMLSpanElement[];
          if (letters.length > 0) {
            let left = Infinity;
            let top = Infinity;
            let right = -Infinity;
            let bottom = -Infinity;
            for (const letter of letters) {
              const rect = letter.getBoundingClientRect();
              left = Math.min(left, rect.left);
              top = Math.min(top, rect.top);
              right = Math.max(right, rect.right);
              bottom = Math.max(bottom, rect.bottom);
            }
            return { left, top, right, bottom };
          }
        }
        const rect = node.getBoundingClientRect();
        return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
      };

      const paintLabel = (index: number, pose: Pose) => {
        const node = labelRefs.current[index];
        const state = labelState[index];
        if (!node || !state) return;
        const hoverTarget = hoveredLabel === index ? 1 : pose.opacity;
        state.opacity = expDamp(state.opacity, hoverTarget, 1 / 0.08, dt);
        if (state.flash > 0) state.flash = Math.max(0, state.flash - dt);
        const flashMix = state.flash > 0 ? state.flash / 0.35 : 0;
        node.style.opacity = String(state.opacity);
        node.style.color =
          flashMix > 0
            ? `color-mix(in srgb, var(--ruler-accent-ink) ${Math.round(flashMix * 100)}%, var(--ruler-ink-strong))`
            : "var(--ruler-ink-strong)";
      };

      const placeLabel = (index: number, pose: Pose) => {
        const node = labelRefs.current[index];
        if (!node) return;

        node.style.fontSize = `${pose.size}px`;

        const letters = letterRefs.current[index] ?? [];
        const metricsForLetters = letterMetrics[index] ?? [];
        const flipping = pose.flipP > 0.001 && pose.flipP < 0.999 && Math.abs(pose.rotation) > 1;
        const totalWidth = metricsForLetters.reduce((sum, item) => sum + item.width, 0);
        const shiftX = flagsRef.current.side === "right" ? -pose.shift : pose.shift;

        if (flipping) {
          node.classList.add("is-flipping");
          node.style.width = `${Math.max(totalWidth, pose.size)}px`;
          node.style.height = `${Math.max(totalWidth, pose.size)}px`;
          node.style.transform = `translate3d(${shiftX}px, ${pose.drawY}px, 0) translateY(-50%)`;
          const letterCount = letters.length;
          const span = 1 + LETTER_STAGGER * Math.max(0, letterCount - 1);
          letters.forEach((letter, letterIndex) => {
            if (!letter) return;
            const local = clamp(pose.flipP * span - letterIndex * LETTER_STAGGER, 0, 1);
            const t = easeInOutCubic(local);
            const metric = metricsForLetters[letterIndex] ?? { width: 10, offset: 0 };
            const verticalY = metric.offset + metric.width / 2 - totalWidth / 2;
            const horizontalX =
              flagsRef.current.side === "right"
                ? -(totalWidth - metric.offset - metric.width)
                : metric.offset;
            const arc = ARC_PX * 4 * t * (1 - t);
            const inward = flagsRef.current.side === "right" ? -arc : arc;
            const x = lerp(0, horizontalX, t) + inward;
            const y = lerp(verticalY, 0, t);
            const rotation = lerp(-90, 0, t);
            letter.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${rotation}deg)`;
          });
        } else {
          node.classList.remove("is-flipping");
          node.style.width = "";
          node.style.height = "";
          node.style.transform = `translate3d(${shiftX}px, ${pose.drawY}px, 0) translateY(-50%) rotate(${pose.rotation}deg)`;
          letters.forEach((letter) => {
            if (!letter) return;
            letter.style.transform = "none";
          });
        }
      };

      const centerLabel = (index: number, pose: Pose) => {
        pose.drawY = pose.y;
        placeLabel(index, pose);
        const rect = visualRect(index);
        if (!rect) return;
        const center = (rect.top + rect.bottom) / 2;
        pose.drawY += pose.y - center;
        placeLabel(index, pose);
      };

      poses.forEach((pose, index) => {
        paintLabel(index, pose);
        centerLabel(index, pose);
      });

      const shiftLabel = (index: number, pose: Pose, dy: number) => {
        if (Math.abs(dy) < 0.4) return;
        pose.y += dy;
        pose.drawY += dy;
        placeLabel(index, pose);
      };

      for (let pass = 0; pass < 8; pass += 1) {
        let moved = false;
        for (let i = 0; i < poses.length; i += 1) {
          const pose = poses[i];
          const rect = visualRect(i);
          if (!pose || !rect) continue;
          let dy = 0;
          if (rect.bottom > metrics.vh - 14) dy -= rect.bottom - (metrics.vh - 14);
          if (rect.top + dy < metrics.navOffset + 6) dy += metrics.navOffset + 6 - (rect.top + dy);
          if (dy !== 0) {
            shiftLabel(i, pose, dy);
            moved = true;
          }
        }

        const boxes = poses.map((_, index) => visualRect(index));
        for (let i = 0; i < boxes.length; i += 1) {
          const upper = boxes[i];
          const upperPose = poses[i];
          if (!upper || !upperPose) continue;
          for (let j = i + 1; j < boxes.length; j += 1) {
            const currentUpper = boxes[i];
            const lower = boxes[j];
            const lowerPose = poses[j];
            if (!currentUpper || !lower || !lowerPose) continue;
            const overlapLeft = currentUpper;
            const overlapX = Math.min(overlapLeft.right, lower.right) - Math.max(overlapLeft.left, lower.left);
            const overlapY = Math.min(overlapLeft.bottom, lower.bottom) - Math.max(overlapLeft.top, lower.top);
            if (overlapX <= 1 || overlapY <= 1) continue;

            const firstIsUpper = upperPose.y <= lowerPose.y;
            const topIndex = firstIsUpper ? i : j;
            const bottomIndex = firstIsUpper ? j : i;
            const topBox = firstIsUpper ? overlapLeft : lower;
            const bottomBox = firstIsUpper ? lower : overlapLeft;
            const bottomPose = poses[bottomIndex];
            const topPose = poses[topIndex];
            if (!bottomPose || !topPose) continue;
            const gap = 10;
            const push = topBox.bottom + gap - bottomBox.top;
            if (push <= 0) continue;
            const roomBelow = metrics.vh - 14 - bottomBox.bottom;
            if (roomBelow >= push) {
              shiftLabel(bottomIndex, bottomPose, push);
            } else {
              if (roomBelow > 0) shiftLabel(bottomIndex, bottomPose, roomBelow);
              shiftLabel(topIndex, topPose, -(push - Math.max(0, roomBelow)));
            }
            moved = true;
            boxes[topIndex] = visualRect(topIndex);
            boxes[bottomIndex] = visualRect(bottomIndex);
          }
        }
        if (!moved) break;
      }

      const ridingYs = poses.filter((pose) => pose.riding).map((pose) => pose.y);

      for (let pct = 0; pct < TICK_COUNT; pct += 1) {
        const tickNode = tickRefs.current[pct];
        if (!tickNode) continue;
        const restY = tickRestY(pct, metrics);
        const zoomY = tickZoomY(pct, metrics);
        const y = lerp(restY, zoomY, zoomEased);
        const major = pct % 5 === 0;
        const targetOpacity = major ? 0.8 : 0.4;
        const introT = power3Out((introElapsed - pct * INTRO_STAGGER) / INTRO_DURATION);
        const dist = Math.abs(y - metrics.needleY);
        const falloff = dist < 180 ? smoothstep(1 - dist / 180) : 0;
        const stretchK = flagsRef.current.enableVelocityStretch
          ? velocity * falloff * falloff
          : 0;
        const scaleX = introT * (1 + 0.6 * stretchK);
        const opacity = introT * clamp(targetOpacity + 0.6 * stretchK, 0, 1);

        tickNode.style.transform = `translate3d(0, ${y}px, 0) scaleX(${scaleX})`;
        tickNode.style.opacity = String(opacity);

        if (major) {
          const pctNode = pctRefs.current[pct / 5];
          if (pctNode) {
            let pctOpacity = 0.5 * introT;
            for (const rideY of ridingYs) {
              if (Math.abs(y - rideY) < 24) {
                pctOpacity *= clamp(Math.abs(y - rideY) / 24, 0, 1);
              }
            }
            if (Math.abs(y - metrics.needleY) < 22) {
              pctOpacity *= clamp(Math.abs(y - metrics.needleY) / 22, 0, 1);
            }
            pctNode.style.transform = `translate3d(0, ${y}px, 0) translateY(-50%)`;
            pctNode.style.opacity = String(pctOpacity * (1 - zoomEased * 0.05));
          }
        }
      }

      const needleOpacity = clamp(metrics.scrollP / 0.03, 0, 1);
      if (needleRef.current) {
        needleRef.current.style.transform = `translate3d(0, ${metrics.needleY}px, 0)`;
        needleRef.current.style.opacity = String(needleOpacity);
      }

      if (ghostRef.current) {
        const ghostOpacity = pointerInside || dragging ? (zoom > 0.92 ? 1 : 0.2 + 0.8 * zoom) : 0;
        ghostRef.current.style.transform = `translate3d(0, ${pointerY}px, 0)`;
        ghostRef.current.style.opacity = String(ghostOpacity);
      }

      if (bracketRef.current) {
        const top = metrics.base + (metrics.scrollY / Math.max(1, metrics.docH)) * metrics.span;
        const height = (metrics.vh / Math.max(1, metrics.docH)) * metrics.span;
        bracketRef.current.style.transform = `translate3d(0, ${top}px, 0)`;
        bracketRef.current.style.height = `${Math.max(8, height)}px`;
        bracketRef.current.style.opacity = String(zoom);
      }

      const percent = Math.round(metrics.scrollP * 100);
      const digits = String(percent).padStart(3, "0");
      if (odoRef.current && flagsRef.current.showOdometer) {
        const nearBottom = metrics.vh - metrics.needleY < 26;
        const odoY = nearBottom ? metrics.needleY - 14 : metrics.needleY + 4;
        odoRef.current.style.transform = `translate3d(0, ${odoY}px, 0)`;
        odoRef.current.style.opacity = String(needleOpacity);
        digits.split("").forEach((digit, index) => {
          const strip = digitRefs.current[index];
          if (strip) strip.style.transform = `translate3d(0, ${-Number(digit)}em, 0)`;
        });
      } else if (odoRef.current) {
        odoRef.current.style.opacity = "0";
      }

      rail.setAttribute("aria-valuenow", String(percent));

      if (poolTopRef.current) {
        const pileVisible = poses.some((_, index) => index <= 0 || poses[index].flipP > 0.4);
        poolTopRef.current.style.top = `${navOffsetRef.current + 8}px`;
        poolTopRef.current.style.opacity = pileVisible ? "0.9" : "0";
      }
      if (poolBottomRef.current) {
        poolBottomRef.current.style.opacity = "0.85";
      }
    };

    gsap.ticker.add(tick);
    void fontsReady;

    return () => {
      gsap.ticker.remove(tick);
      clearHoverTimer();
      resizeObserver.disconnect();
      window.removeEventListener("resize", refresh);
      rail.removeEventListener("pointerenter", onPointerEnter);
      rail.removeEventListener("pointerleave", onPointerLeave);
      rail.removeEventListener("pointermove", onPointerMove);
      rail.removeEventListener("pointerdown", onPointerDown);
      rail.removeEventListener("pointerup", onPointerUp);
      rail.removeEventListener("pointercancel", onPointerUp);
      rail.removeEventListener("keydown", onKeyDown);
      labelCleanups.forEach((fn) => fn());
    };
  }, [mode, sections]);

  const rootStyle = {
    "--ruler-width": `${railWidth}px`,
    "--ruler-nav": `${navOffset}px`,
  } as CSSProperties;

  if (mode === "pending" || mode === "native") {
    return null;
  }

  if (mode === "reduced") {
    return (
      <nav className="scroll-ruler__reduced" aria-label="Page sections" style={rootStyle}>
        {sections.map((section) => (
          <a key={section.id} href={`#${section.id}`}>
            {section.label}
          </a>
        ))}
      </nav>
    );
  }

  return (
    <div
      ref={rootRef}
      className="scroll-ruler"
      data-side={side}
      style={rootStyle}
    >
      <div
        ref={railRef}
        className="scroll-ruler__rail"
        role="scrollbar"
        aria-label="Page position"
        aria-controls="page-scroll"
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
        tabIndex={0}
      >
        <div className="scroll-ruler__frost" />
        <div ref={bracketRef} className="scroll-ruler__bracket" />
        {percents.map((pct) => (
          <div
            key={pct}
            ref={(node) => {
              tickRefs.current[pct] = node;
            }}
            className={`scroll-ruler__tick ${pct % 5 === 0 ? "scroll-ruler__tick--major" : "scroll-ruler__tick--minor"}`}
          />
        ))}
        {majorPercents.map((pct, index) => (
          <div
            key={`pct-${pct}`}
            ref={(node) => {
              pctRefs.current[index] = node;
            }}
            className="scroll-ruler__pct"
          >
            {String(pct).padStart(2, "0")}
          </div>
        ))}
        <div ref={ghostRef} className="scroll-ruler__ghost" />
        <div ref={needleRef} className="scroll-ruler__needle" />
        {showOdometer ? (
          <div ref={odoRef} className="scroll-ruler__odometer" aria-hidden="true">
            {[0, 1, 2].map((digit) => (
              <span key={digit} className="scroll-ruler__digit">
                <span
                  className="scroll-ruler__digit-strip"
                  ref={(node) => {
                    digitRefs.current[digit] = node;
                  }}
                >
                  {Array.from({ length: 10 }, (_, n) => (
                    <span key={n}>{n}</span>
                  ))}
                </span>
              </span>
            ))}
            <span className="scroll-ruler__pct-sign">%</span>
          </div>
        ) : null}
      </div>

      <div className="scroll-ruler__labels">
        <div ref={poolTopRef} className="scroll-ruler__pool scroll-ruler__pool--top" />
        <div ref={poolBottomRef} className="scroll-ruler__pool scroll-ruler__pool--bottom" />
        {sections.map((section, sectionIndex) => (
          <button
            key={section.id}
            type="button"
            className="scroll-ruler__label"
            ref={(node) => {
              labelRefs.current[sectionIndex] = node;
            }}
            aria-label={`Jump to ${section.label}`}
          >
            {section.label.split("").map((letter, letterIndex) => (
              <span
                key={`${section.id}-${letterIndex}`}
                className="scroll-ruler__letter"
                ref={(node) => {
                  if (!letterRefs.current[sectionIndex]) {
                    letterRefs.current[sectionIndex] = [];
                  }
                  letterRefs.current[sectionIndex][letterIndex] = node;
                }}
              >
                {letter === " " ? "\u00A0" : letter}
              </span>
            ))}
          </button>
        ))}
      </div>
    </div>
  );
}
