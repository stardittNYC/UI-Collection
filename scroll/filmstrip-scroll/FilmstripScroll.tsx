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
  easeOutExpo,
  expDamp,
  frameIndex,
  jumpDuration,
  lerp,
  padFrame,
  readMetrics,
  scrollFromRailY,
  slateCenterY,
  type FilmstripMetrics,
} from "./motion";
import { useLenis } from "./SmoothScrollProvider";
import "./filmstrip-scroll.css";
import type {
  FilmstripMode,
  FilmstripScrollProps,
  FilmstripTheme,
} from "./types";

gsap.registerPlugin(ScrollTrigger);

const FRAME_HEIGHT = 46;
const FRAME_GAP = 3;
const FRAME_STRIDE = FRAME_HEIGHT + FRAME_GAP;
const IDLE_RETURN_MS = 1100;
const EXPAND_LAMBDA = 11;
const NUMBER_LAMBDA = 14;

type SectionMeasure = {
  id: string;
  label: string;
  code: string;
  thumbnail?: string;
  top: number;
};

function detectMode(mobileBehavior: "line" | "hide"): FilmstripMode {
  if (typeof window === "undefined") return "pending";
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) return "reduced";
  const wide = window.matchMedia("(min-width: 1024px)").matches;
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (wide && fine) return "interactive";
  return mobileBehavior === "hide" ? "hidden" : "line";
}

function readTheme(): FilmstripTheme {
  const attr = document.documentElement.getAttribute("data-theme");
  return attr === "light" ? "light" : "dark";
}

function measureSections(sections: FilmstripScrollProps["sections"]): SectionMeasure[] {
  return sections.map((section) => {
    const el = document.getElementById(section.id);
    const top = el ? el.getBoundingClientRect().top + window.scrollY : 0;
    return {
      id: section.id,
      label: section.label,
      code: section.code ?? section.label,
      thumbnail: section.thumbnail,
      top,
    };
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
      duration: options.duration ?? 1.15,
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
  const duration = (options.duration ?? 1.15) * 1000;
  const started = performance.now();

  const step = (now: number) => {
    const t = clamp((now - started) / duration, 0, 1);
    window.scrollTo(0, start + delta * easeOutExpo(t));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function hash(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function drawGrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  seed: number,
  amount: number,
) {
  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const n = (hash(seed + i * 0.013) - 0.5) * amount;
    data[i] = clamp(data[i] + n, 0, 255);
    data[i + 1] = clamp(data[i + 1] + n, 0, 255);
    data[i + 2] = clamp(data[i + 2] + n, 0, 255);
  }
  ctx.putImageData(image, 0, 0);
}

function drawVignette(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strength: number,
) {
  const gradient = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    Math.min(width, height) * 0.18,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72,
  );
  gradient.addColorStop(0, "rgba(0,0,0,0)");
  gradient.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

function drawVenetian(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  seed: number,
  light: boolean,
) {
  const gap = 5 + Math.floor(hash(seed) * 3);
  ctx.save();
  ctx.globalAlpha = light ? 0.28 : 0.42;
  ctx.fillStyle = light ? "#f6f6f4" : "#f2f2ee";
  for (let y = -height; y < height * 2; y += gap) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y + height * 0.18);
    ctx.lineTo(width, y + height * 0.18 + 1.4);
    ctx.lineTo(0, y + 1.4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawArchitecture(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  seed: number,
  light: boolean,
) {
  const ink = light ? "#1a1a1d" : "#050507";
  const mid = light ? "#6a6a66" : "#2a2a2e";
  ctx.fillStyle = ink;
  const motif = Math.floor(hash(seed + 3) * 6);

  if (motif === 0) {
    let x = 0;
    while (x < width) {
      const w = 8 + hash(seed + x) * 16;
      const h = height * (0.28 + hash(seed + x + 9) * 0.5);
      ctx.fillRect(x, height - h, w - 1.5, h);
      ctx.fillStyle = mid;
      for (let wy = height - h + 4; wy < height - 4; wy += 5) {
        for (let wx = x + 2; wx < x + w - 4; wx += 4) {
          if (hash(seed + wx + wy) > 0.45) ctx.fillRect(wx, wy, 1.6, 2.2);
        }
      }
      ctx.fillStyle = ink;
      x += w;
    }
  } else if (motif === 1) {
    ctx.fillRect(width * 0.08, height * 0.18, width * 0.84, height * 0.82);
    ctx.fillStyle = light ? "#d8d8d4" : "#16161a";
    ctx.fillRect(width * 0.18, height * 0.28, width * 0.22, height * 0.5);
    ctx.fillRect(width * 0.58, height * 0.28, width * 0.22, height * 0.5);
    ctx.fillStyle = ink;
    ctx.fillRect(width * 0.46, height * 0.42, width * 0.08, height * 0.58);
  } else if (motif === 2) {
    ctx.beginPath();
    ctx.moveTo(0, height);
    ctx.lineTo(width * 0.5, height * 0.22);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = mid;
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i += 1) {
      const t = i / 6;
      ctx.beginPath();
      ctx.moveTo(width * 0.5 * t, height);
      ctx.lineTo(width * 0.5, height * 0.22);
      ctx.lineTo(width - width * 0.5 * t, height);
      ctx.stroke();
    }
  } else if (motif === 3) {
    ctx.fillRect(0, height * 0.62, width, height * 0.38);
    ctx.beginPath();
    ctx.ellipse(width * 0.5, height * 0.58, width * 0.08, height * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(width * 0.46, height * 0.7, width * 0.08, height * 0.3);
  } else if (motif === 4) {
    for (let i = 0; i < 7; i += 1) {
      const y = height * 0.12 + i * (height * 0.11);
      ctx.fillRect(width * 0.12, y, width * 0.76, 2);
      ctx.fillRect(width * 0.18, y, 2, height * 0.11);
    }
    ctx.fillRect(width * 0.12, height * 0.12, 3, height * 0.78);
    ctx.fillRect(width * 0.86, height * 0.12, 3, height * 0.78);
  } else {
    ctx.fillRect(0, height * 0.7, width, height * 0.3);
    ctx.beginPath();
    ctx.moveTo(0, height * 0.7);
    ctx.quadraticCurveTo(width * 0.5, height * 0.18, width, height * 0.7);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.stroke();
    for (let i = 0; i < 8; i += 1) {
      const x = (i + 0.5) * (width / 8);
      ctx.beginPath();
      ctx.moveTo(x, height * 0.7);
      ctx.lineTo(width * 0.5, height * 0.28);
      ctx.strokeStyle = mid;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
}

function paintFrame(
  canvas: HTMLCanvasElement,
  seed: number,
  theme: FilmstripTheme,
  thumbnail?: HTMLImageElement | null,
) {
  const width = 108;
  const height = 92;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const light = theme === "light";
  const base = light ? 168 + hash(seed) * 36 : 28 + hash(seed) * 34;
  ctx.fillStyle = `rgb(${base}, ${base}, ${base - 2})`;
  ctx.fillRect(0, 0, width, height);

  if (thumbnail) {
    ctx.save();
    ctx.filter = "grayscale(1) contrast(1.18)";
    const scale = Math.max(width / thumbnail.width, height / thumbnail.height);
    const dw = thumbnail.width * scale;
    const dh = thumbnail.height * scale;
    ctx.drawImage(thumbnail, (width - dw) / 2, (height - dh) / 2, dw, dh);
    ctx.restore();
  } else {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    if (light) {
      sky.addColorStop(0, "#ecece8");
      sky.addColorStop(1, "#9a9a96");
    } else {
      sky.addColorStop(0, "#3a3a40");
      sky.addColorStop(1, "#101014");
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    drawArchitecture(ctx, width, height, seed, light);
    drawVenetian(ctx, width, height, seed + 11, light);
  }

  try {
    drawGrain(ctx, width, height, seed * 19, light ? 22 : 28);
  } catch {
    // Cross origin thumbnails can taint the canvas. Keep the frame without grain.
  }
  drawVignette(ctx, width, height, light ? 0.38 : 0.62);
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

function waveformPath(index: number): string {
  const points: string[] = [];
  for (let i = 0; i <= 24; i += 1) {
    const x = (i / 24) * 48;
    const y =
      4 +
      Math.sin(i * 0.7 + index) * 2.1 +
      Math.sin(i * 1.7 + index * 0.4) * 1.1;
    points.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return points.join(" ");
}

function activeSectionIndex(measured: SectionMeasure[], metrics: FilmstripMetrics): number {
  let active = 0;
  const marker = metrics.scrollY + metrics.navOffset + 8;
  for (let i = 0; i < measured.length; i += 1) {
    if (measured[i].top <= marker) active = i;
  }
  return active;
}

export function FilmstripScroll({
  sections,
  totalFrames = 100,
  idleWidth = 22,
  activeWidth = 68,
  navOffset = 56,
  showTooltip = true,
  mobileBehavior = "line",
  lenis: lenisProp,
}: FilmstripScrollProps) {
  const contextLenis = useLenis();
  const lenis = lenisProp === undefined ? contextLenis : lenisProp;

  const [mode, setMode] = useState<FilmstripMode>("pending");
  const [theme, setTheme] = useState<FilmstripTheme>("dark");
  const [frameUrls, setFrameUrls] = useState<string[]>([]);

  const rootRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const filmRef = useRef<HTMLDivElement>(null);
  const playheadRef = useRef<HTMLDivElement>(null);
  const stemRef = useRef<HTMLDivElement>(null);
  const nodeRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const tooltipTextRef = useRef<HTMLSpanElement>(null);
  const slateRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const lineFillRef = useRef<HTMLDivElement>(null);
  const reducedFillRef = useRef<HTMLDivElement>(null);

  const lenisRef = useRef(lenis);
  const sectionsRef = useRef(sections);
  const navOffsetRef = useRef(navOffset);
  const framesRef = useRef(totalFrames);
  const widthsRef = useRef({ idleWidth, activeWidth });
  const tooltipFlagRef = useRef(showTooltip);

  const frameSlots = useMemo(() => Array.from({ length: 28 }, (_, i) => i), []);

  useEffect(() => {
    lenisRef.current = lenis;
    sectionsRef.current = sections;
    navOffsetRef.current = navOffset;
    framesRef.current = totalFrames;
    widthsRef.current = { idleWidth, activeWidth };
    tooltipFlagRef.current = showTooltip;
  }, [lenis, sections, navOffset, totalFrames, idleWidth, activeWidth, showTooltip]);

  useEffect(() => {
    const update = () => setMode(detectMode(mobileBehavior));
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
  }, [mobileBehavior]);

  useEffect(() => {
    const update = () => setTheme(readTheme());
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;

    const build = async () => {
      const thumbs = await Promise.all(
        sections.map((section) =>
          section.thumbnail ? loadImage(section.thumbnail) : Promise.resolve(null),
        ),
      );
      if (cancelled) return;

      const urls = frameSlots.map((slot) => {
        const canvas = document.createElement("canvas");
        const sectionIndex = sections.length
          ? Math.min(sections.length - 1, Math.floor((slot / frameSlots.length) * sections.length))
          : 0;
        paintFrame(canvas, slot * 17 + 4, theme, thumbs[sectionIndex]);
        return canvas.toDataURL("image/jpeg", 0.82);
      });
      setFrameUrls(urls);
    };

    void build();
    return () => {
      cancelled = true;
    };
  }, [frameSlots, sections, theme]);

  useEffect(() => {
    const root = document.documentElement;
    if (mode === "interactive") {
      root.classList.add("filmstrip-scroll-active");
    } else {
      root.classList.remove("filmstrip-scroll-active");
    }
    return () => root.classList.remove("filmstrip-scroll-active");
  }, [mode]);

  useEffect(() => {
    if (mode !== "line" && mode !== "reduced") return;

    const paint = () => {
      const metrics = readMetrics(
        navOffsetRef.current,
        lenisRef.current?.scroll ?? window.scrollY,
      );
      const pct = `${metrics.scrollP * 100}%`;
      if (lineFillRef.current) {
        lineFillRef.current.style.height = pct;
        lineFillRef.current.parentElement?.setAttribute(
          "aria-valuenow",
          String(Math.round(metrics.scrollP * 100)),
        );
      }
      if (reducedFillRef.current) {
        reducedFillRef.current.style.height = pct;
        reducedFillRef.current.parentElement?.setAttribute(
          "aria-valuenow",
          String(Math.round(metrics.scrollP * 100)),
        );
      }
    };

    paint();
    const onScroll = () => paint();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    const lenisInstance = lenisRef.current;
    lenisInstance?.on("scroll", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      lenisInstance?.off("scroll", onScroll);
    };
  }, [mode, lenis]);

  useEffect(() => {
    if (mode !== "interactive") return;

    const rail = railRef.current;
    const root = rootRef.current;
    if (!rail || !root) return;

    let metrics = readMetrics(navOffsetRef.current, window.scrollY);
    let measured = measureSections(sectionsRef.current);

    const refresh = () => {
      measured = measureSections(sectionsRef.current);
      metrics = readMetrics(
        navOffsetRef.current,
        lenisRef.current?.scroll ?? window.scrollY,
      );
      ScrollTrigger.refresh();
    };

    refresh();
    const resizeObserver = new ResizeObserver(() => refresh());
    resizeObserver.observe(document.body);
    window.addEventListener("resize", refresh);

    let lastTime = performance.now();
    let expand = 0;
    let expandTarget = 0;
    let pointerInside = false;
    let dragging = false;
    let pointerDown = false;
    let pointerStartY = 0;
    let pointerMoved = 0;
    let downOnSlate = -1;
    let idleTimer = 0;
    let displayProgress = metrics.scrollP;
    let lastScroll = metrics.scrollY;

    const clearIdleTimer = () => {
      if (idleTimer) {
        window.clearTimeout(idleTimer);
        idleTimer = 0;
      }
    };

    const scheduleIdle = () => {
      clearIdleTimer();
      idleTimer = window.setTimeout(() => {
        if (!pointerInside && !dragging && !pointerDown) {
          expandTarget = 0;
        }
        idleTimer = 0;
      }, IDLE_RETURN_MS);
    };

    const markActive = () => {
      expandTarget = 1;
      if (!pointerInside && !dragging && !pointerDown) scheduleIdle();
    };

    const onScrollActivity = () => {
      const scrollY = lenisRef.current?.animatedScroll ?? lenisRef.current?.scroll ?? window.scrollY;
      if (Math.abs(scrollY - lastScroll) > 0.4) {
        lastScroll = scrollY;
        markActive();
      }
    };

    const onPointerEnter = () => {
      pointerInside = true;
      clearIdleTimer();
      expandTarget = 1;
    };

    const onPointerLeave = () => {
      pointerInside = false;
      if (!dragging && !pointerDown) scheduleIdle();
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!pointerDown) return;
      pointerMoved = Math.max(pointerMoved, Math.abs(event.clientY - pointerStartY));
      if (pointerMoved > 4) {
        dragging = true;
        expandTarget = 1;
        const next = scrollFromRailY(event.clientY, metrics);
        scrollToY(lenisRef.current, next, { lerp: 0.16 });
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      pointerDown = true;
      dragging = false;
      pointerMoved = 0;
      pointerStartY = event.clientY;
      downOnSlate = -1;
      const slate = (event.target as HTMLElement | null)?.closest("[data-slate-index]");
      if (slate) {
        downOnSlate = Number(slate.getAttribute("data-slate-index"));
      }
      rail.setPointerCapture(event.pointerId);
      expandTarget = 1;
      clearIdleTimer();
    };

    const onPointerUp = (event: PointerEvent) => {
      if (!pointerDown) return;
      pointerDown = false;
      if (rail.hasPointerCapture(event.pointerId)) {
        rail.releasePointerCapture(event.pointerId);
      }
      if (!dragging && pointerMoved <= 4) {
        if (downOnSlate >= 0) {
          const section = measured[downOnSlate];
          if (section) {
            const target = Math.max(0, section.top - navOffsetRef.current);
            const distance = Math.abs(target - metrics.scrollY);
            scrollToY(lenisRef.current, target, {
              duration: jumpDuration(distance, metrics.vh),
            });
          }
        } else {
          const target = scrollFromRailY(event.clientY, metrics);
          const distance = Math.abs(target - metrics.scrollY);
          scrollToY(lenisRef.current, target, {
            duration: jumpDuration(distance, metrics.vh),
          });
        }
      }
      dragging = false;
      downOnSlate = -1;
      if (!pointerInside) scheduleIdle();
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
      markActive();
      scrollToY(lenisRef.current, clamp(next, 0, metrics.maxScroll), { duration: 0.45 });
    };

    rail.addEventListener("pointerenter", onPointerEnter);
    rail.addEventListener("pointerleave", onPointerLeave);
    rail.addEventListener("pointermove", onPointerMove);
    rail.addEventListener("pointerdown", onPointerDown);
    rail.addEventListener("pointerup", onPointerUp);
    rail.addEventListener("pointercancel", onPointerUp);
    rail.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScrollActivity, { passive: true });
    const lenisInstance = lenisRef.current;
    lenisInstance?.on("scroll", onScrollActivity);

    const tick = () => {
      const now = performance.now();
      const dt = clamp((now - lastTime) / 1000, 0.001, 0.05);
      lastTime = now;

      const scrollY =
        lenisRef.current?.animatedScroll ?? lenisRef.current?.scroll ?? window.scrollY;
      metrics = readMetrics(navOffsetRef.current, scrollY);
      if (Math.abs(scrollY - lastScroll) > 0.4) {
        lastScroll = scrollY;
        markActive();
      }

      expand = expDamp(expand, expandTarget, EXPAND_LAMBDA, dt);
      displayProgress = expDamp(displayProgress, metrics.scrollP, NUMBER_LAMBDA, dt);

      const width = lerp(widthsRef.current.idleWidth, widthsRef.current.activeWidth, expand);
      root.style.setProperty("--filmstrip-width", `${width}px`);
      root.style.setProperty("--filmstrip-expand", expand.toFixed(4));
      root.dataset.railState = expand > 0.45 || expandTarget === 1 ? "active" : "idle";

      const sprocket = expand > 0.2
        ? "var(--filmstrip-sprocket-active)"
        : "var(--filmstrip-sprocket)";
      root.style.setProperty("--filmstrip-sprocket-now", sprocket);

      const playheadY = metrics.playheadY;
      const railPlayheadY = playheadY - metrics.trackTop;
      if (playheadRef.current) {
        playheadRef.current.style.transform = `translate3d(0, ${railPlayheadY}px, 0)`;
      }
      if (nodeRef.current) {
        nodeRef.current.style.transform = `translate3d(0, ${railPlayheadY}px, 0)`;
      }
      if (stemRef.current) {
        stemRef.current.style.transform = `translate3d(0, ${railPlayheadY}px, 0)`;
        stemRef.current.style.height = `${Math.max(0, metrics.trackHeight - railPlayheadY)}px`;
      }

      if (filmRef.current) {
        const filmHeight = frameSlots.length * FRAME_STRIDE;
        const travel = Math.max(0, filmHeight - metrics.trackHeight);
        filmRef.current.style.transform = `translate3d(0, ${-metrics.scrollP * travel}px, 0)`;
      }

      measured.forEach((section, index) => {
        const slate = slateRefs.current[index];
        if (!slate) return;
        const center = slateCenterY(section.top, metrics) - metrics.trackTop;
        const top = clamp(center - 26, 8, metrics.trackHeight - 60);
        slate.style.transform = `translate3d(0, ${top}px, 0)`;
      });

      const active = measured[activeSectionIndex(measured, metrics)];
      const percent = Math.round(displayProgress * 100);
      const frame = frameIndex(displayProgress, framesRef.current);
      const frameLabel = padFrame(frame, framesRef.current);
      if (tooltipTextRef.current) {
        const label = active?.label ?? "PAGE";
        tooltipTextRef.current.textContent = `${label} · ${percent}% · FRM ${frameLabel}`;
      }

      if (tooltipRef.current) {
        const show = tooltipFlagRef.current && expand > 0.55;
        const tipHeight = tooltipRef.current.offsetHeight || 28;
        const tipWidth = tooltipRef.current.offsetWidth || 180;
        const top = clamp(
          playheadY - tipHeight / 2,
          metrics.navOffset + 8,
          metrics.vh - tipHeight - 8,
        );
        const left = Math.max(8, metrics.vh ? window.innerWidth - width - tipWidth - 14 : 8);
        tooltipRef.current.style.transform = `translate3d(${left}px, ${top}px, 0)`;
        tooltipRef.current.style.opacity = show ? String(clamp((expand - 0.55) / 0.3, 0, 1)) : "0";
      }

      rail.setAttribute("aria-valuenow", String(Math.round(metrics.scrollP * 100)));
    };

    gsap.ticker.add(tick);

    return () => {
      gsap.ticker.remove(tick);
      clearIdleTimer();
      resizeObserver.disconnect();
      window.removeEventListener("resize", refresh);
      window.removeEventListener("scroll", onScrollActivity);
      lenisInstance?.off("scroll", onScrollActivity);
      rail.removeEventListener("pointerenter", onPointerEnter);
      rail.removeEventListener("pointerleave", onPointerLeave);
      rail.removeEventListener("pointermove", onPointerMove);
      rail.removeEventListener("pointerdown", onPointerDown);
      rail.removeEventListener("pointerup", onPointerUp);
      rail.removeEventListener("pointercancel", onPointerUp);
      rail.removeEventListener("keydown", onKeyDown);
    };
  }, [mode, sections, frameSlots.length, lenis]);

  const rootStyle = {
    "--filmstrip-idle": `${idleWidth}px`,
    "--filmstrip-active": `${activeWidth}px`,
    "--filmstrip-nav": `${navOffset}px`,
  } as CSSProperties;

  if (mode === "pending" || mode === "hidden") {
    return null;
  }

  if (mode === "line") {
    return (
      <div
        className="filmstrip-scroll filmstrip-scroll__line"
        style={rootStyle}
        role="scrollbar"
        aria-label="Filmstrip page position"
        aria-controls="page-scroll"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
        aria-orientation="vertical"
      >
        <div ref={lineFillRef} className="filmstrip-scroll__line-fill" />
      </div>
    );
  }

  if (mode === "reduced") {
    return (
      <div className="filmstrip-scroll filmstrip-scroll__reduced" style={rootStyle}>
        <div
          className="filmstrip-scroll__reduced-track"
          role="scrollbar"
          aria-label="Filmstrip page position"
          aria-controls="page-scroll"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
          aria-orientation="vertical"
        >
          <div ref={reducedFillRef} className="filmstrip-scroll__reduced-fill" />
        </div>
        <nav
          className="filmstrip-scroll__reduced-links"
          aria-label="Page sections"
          style={{
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
          }}
        >
          {sections.map((section) => (
            <a key={section.id} href={`#${section.id}`}>
              {section.label}
            </a>
          ))}
        </nav>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      className="filmstrip-scroll"
      data-rail-state="idle"
      style={rootStyle}
    >
      <div
        ref={railRef}
        className="filmstrip-scroll__rail"
        role="scrollbar"
        aria-label="Filmstrip page position"
        aria-controls="page-scroll"
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
        tabIndex={0}
      >
        <div className="filmstrip-scroll__perfs filmstrip-scroll__perfs--left" />
        <div className="filmstrip-scroll__perfs filmstrip-scroll__perfs--right" />
        <div className="filmstrip-scroll__gate">
          <div className="filmstrip-scroll__idle-track" />
          <div ref={filmRef} className="filmstrip-scroll__film">
            {frameSlots.map((slot) => (
              <div key={slot} className="filmstrip-scroll__frame">
                {frameUrls[slot] ? (
                  // Procedural silver gelatin frames are local data URLs.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={frameUrls[slot]} alt="" />
                ) : null}
                <span className="filmstrip-scroll__frame-bar" />
              </div>
            ))}
          </div>
        </div>
        {sections.map((section, index) => (
          <button
            key={section.id}
            type="button"
            className="filmstrip-scroll__slate"
            data-slate-index={index}
            ref={(node) => {
              slateRefs.current[index] = node;
            }}
            aria-label={`Jump to ${section.label}`}
          >
            <span className="filmstrip-scroll__slate-code">
              {section.code ?? section.label}
            </span>
            <span className="filmstrip-scroll__slate-label">{section.label}</span>
            <svg
              className="filmstrip-scroll__slate-wave"
              viewBox="0 0 48 8"
              aria-hidden="true"
            >
              <path
                d={waveformPath(index)}
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
              />
            </svg>
          </button>
        ))}
        <div ref={stemRef} className="filmstrip-scroll__stem" />
        <div ref={playheadRef} className="filmstrip-scroll__playhead" />
        <div ref={nodeRef} className="filmstrip-scroll__node" />
      </div>

      {showTooltip ? (
        <div
          ref={tooltipRef}
          className="filmstrip-scroll__tooltip"
          aria-hidden="true"
          style={{
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
          }}
        >
          <span className="filmstrip-scroll__tooltip-tick" />
          <span ref={tooltipTextRef}>PAGE · 0% · FRM 001</span>
        </div>
      ) : null}
    </div>
  );
}
