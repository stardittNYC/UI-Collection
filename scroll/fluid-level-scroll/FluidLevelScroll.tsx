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
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  clamp,
  easeOutExpo,
  expDamp,
  getDepthColor,
  getDepthZone,
  jumpDuration,
  readMetrics,
  scrollFromTrackY,
  sectionRatio,
  type FluidMetrics,
} from "./motion";
import { useLenis } from "./SmoothScrollProvider";
import "./fluid-level-scroll.css";
import type {
  FluidLevelMode,
  FluidLevelScrollProps,
  FluidLevelTheme,
} from "./types";

gsap.registerPlugin(ScrollTrigger);

const IDLE_SCROLL_MS = 380;
const BUBBLE_SPECS = [
  { left: "22%", size: 2.5, dur: "4.1s", delay: "0s", sway: "1.4px" },
  { left: "58%", size: 2, dur: "5.2s", delay: "1.3s", sway: "-1.6px" },
  { left: "36%", size: 3, dur: "4.8s", delay: "2.4s", sway: "1.2px" },
  { left: "68%", size: 2.2, dur: "3.9s", delay: "0.7s", sway: "-1.2px" },
  { left: "44%", size: 1.8, dur: "5.6s", delay: "3.1s", sway: "1.5px" },
] as const;

type SectionMeasure = {
  id: string;
  label: string;
  top: number;
  ratio: number;
};

function detectMode(mobileBehavior: "line" | "hide"): FluidLevelMode {
  if (typeof window === "undefined") return "pending";
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return "reduced";
  const wide = window.matchMedia("(min-width: 1024px)").matches;
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (wide && fine) return "interactive";
  return mobileBehavior === "hide" ? "hidden" : "line";
}

function readTheme(override?: FluidLevelTheme): FluidLevelTheme {
  if (override) return override;
  if (typeof document === "undefined") return "dark";
  return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
}

function scrollToY(
  lenis: Lenis | null,
  target: number,
  options: { duration?: number; immediate?: boolean },
) {
  const y = Math.max(0, target);
  if (lenis) {
    if (options.immediate) {
      lenis.scrollTo(y, { immediate: true, force: true });
      return;
    }
    lenis.scrollTo(y, {
      duration: options.duration ?? 1.0,
      easing: easeOutExpo,
      force: true,
    });
    return;
  }

  if (options.immediate) {
    window.scrollTo({ top: y, behavior: "auto" });
    return;
  }

  const start = window.scrollY;
  const delta = y - start;
  const duration = (options.duration ?? 0.9) * 1000;
  const started = performance.now();

  const step = (now: number) => {
    const t = clamp((now - started) / duration, 0, 1);
    window.scrollTo(0, start + delta * easeOutExpo(t));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function FluidLevelScroll({
  sections,
  navOffset = 56,
  tubeWidth = 8,
  hitboxWidth = 34,
  tickCount = 24,
  showTooltip = true,
  showBubbles = true,
  mobileBehavior = "line",
  theme: themeProp,
  lenis: lenisProp,
}: FluidLevelScrollProps) {
  const ctxLenis = useLenis();
  const lenis = lenisProp ?? ctxLenis;

  const [mode, setMode] = useState<FluidLevelMode>("pending");
  const [theme, setTheme] = useState<FluidLevelTheme>(() => themeProp ?? "dark");
  const [activeIndex, setActiveIndex] = useState(0);
  const [measures, setMeasures] = useState<SectionMeasure[]>([]);
  const [isHovered, setIsHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isScrolling, setIsScrolling] = useState(false);

  const hitboxRef = useRef<HTMLDivElement | null>(null);
  const columnRef = useRef<HTMLDivElement | null>(null);
  const meniscusRef = useRef<HTMLDivElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const edgeFillRef = useRef<HTMLDivElement | null>(null);
  const pctRef = useRef<HTMLSpanElement | null>(null);
  const secRef = useRef<HTMLSpanElement | null>(null);
  const zoneRef = useRef<HTMLSpanElement | null>(null);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);

  const stateRef = useRef({
    currentP: 0,
    targetP: 0,
    velocity: 0,
    tooltipY: 0,
    isHovered: false,
    isDragging: false,
    isFocused: false,
    theme: themeProp ?? ("dark" as FluidLevelTheme),
    lastScrollAt: 0,
    lastFrameAt: 0,
  });

  useEffect(() => {
    stateRef.current.isHovered = isHovered;
    stateRef.current.isDragging = isDragging;
    stateRef.current.isFocused = isFocused;
  }, [isHovered, isDragging, isFocused]);

  useEffect(() => {
    const syncMode = () => setMode(detectMode(mobileBehavior));
    syncMode();

    const mqReduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqWide = window.matchMedia("(min-width: 1024px)");
    const mqFine = window.matchMedia("(hover: hover) and (pointer: fine)");

    mqReduce.addEventListener("change", syncMode);
    mqWide.addEventListener("change", syncMode);
    mqFine.addEventListener("change", syncMode);
    return () => {
      mqReduce.removeEventListener("change", syncMode);
      mqWide.removeEventListener("change", syncMode);
      mqFine.removeEventListener("change", syncMode);
    };
  }, [mobileBehavior]);

  useEffect(() => {
    const syncTheme = () => {
      const next = readTheme(themeProp);
      setTheme(next);
      stateRef.current.theme = next;
    };
    syncTheme();

    if (themeProp) return;
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, [themeProp]);

  const measureAll = useMemo(
    () => () => {
      const m = readMetrics(navOffset, window.scrollY);
      const next = sections.map((s, idx) => {
        const el = document.getElementById(s.id);
        const top = el ? el.getBoundingClientRect().top + window.scrollY : 0;
        return {
          id: s.id,
          label: s.label,
          top,
          ratio: idx === 0 ? 0 : sectionRatio(top, m),
        };
      });
      setMeasures(next);
      return m;
    },
    [navOffset, sections],
  );

  useEffect(() => {
    if (mode === "hidden" || mode === "pending") return;

    let metrics: FluidMetrics = measureAll();
    const onResize = () => {
      metrics = measureAll();
    };
    window.addEventListener("resize", onResize);

    if (mode === "line") {
      const onScrollLine = () => {
        const m = readMetrics(navOffset, window.scrollY);
        if (edgeFillRef.current) {
          edgeFillRef.current.style.transform = `scaleY(${m.scrollP.toFixed(4)})`;
        }
      };
      onScrollLine();
      window.addEventListener("scroll", onScrollLine, { passive: true });
      return () => {
        window.removeEventListener("resize", onResize);
        window.removeEventListener("scroll", onScrollLine);
      };
    }

    if (mode !== "interactive") {
      return () => {
        window.removeEventListener("resize", onResize);
      };
    }

    let rafId = 0;
    let scrollTimer = 0;

    const onScrollMark = () => {
      setIsScrolling(true);
      stateRef.current.lastScrollAt = performance.now();
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => setIsScrolling(false), IDLE_SCROLL_MS);
    };

    window.addEventListener("scroll", onScrollMark, { passive: true });
    if (lenis) {
      lenis.on("scroll", onScrollMark);
    }

    const animate = (now: number) => {
      const s = stateRef.current;
      const dt = s.lastFrameAt ? Math.min(0.05, (now - s.lastFrameAt) / 1000) : 0.016;
      s.lastFrameAt = now;

      metrics = readMetrics(navOffset, window.scrollY);
      s.targetP = metrics.scrollP;

      const delta = s.targetP - s.currentP;
      const stiffness = s.isDragging ? 0.36 : 0.16;
      const damping = s.isDragging ? 0.62 : 0.78;
      s.velocity = (s.velocity + delta * stiffness) * damping;
      s.currentP = clamp(s.currentP + s.velocity, 0, 1);

      const active = s.isHovered || s.isDragging || s.isFocused;
      const pct = Math.round(s.currentP * 100);
      const col = getDepthColor(s.currentP, s.theme);
      const zone = getDepthZone(s.currentP);
      const surfaceRgb = s.theme === "light" ? "6, 182, 212" : "103, 232, 249";
      const midRgb = "14, 116, 144";
      const surfaceAlpha = active ? 0.94 : 0.76;

      if (columnRef.current) {
        columnRef.current.style.height = `${(s.currentP * 100).toFixed(3)}%`;
        columnRef.current.style.background = `linear-gradient(to bottom, rgba(${surfaceRgb}, ${surfaceAlpha * 0.88}) 0%, rgba(${midRgb}, ${surfaceAlpha * 0.92}) 52%, rgba(${col.r}, ${col.g}, ${col.b}, 0.98) 100%)`;
        columnRef.current.style.boxShadow = active
          ? `0 0 18px rgba(${col.r}, ${col.g}, ${col.b}, 0.55)`
          : "none";
      }

      if (meniscusRef.current) {
        const stretch = clamp(1 + Math.abs(s.velocity) * 18, 1, 2.5);
        const tilt = clamp(s.velocity * 120, -10, 10);
        const boost = active ? 1 : 0.8;
        meniscusRef.current.style.transform = `scaleY(${stretch.toFixed(3)}) skewX(${tilt.toFixed(2)}deg)`;
        meniscusRef.current.style.background = `radial-gradient(ellipse at 50% 35%, rgba(224, 242, 254, ${0.95 * boost}) 0%, rgba(${surfaceRgb}, ${0.76 * boost}) 52%, rgba(${col.r}, ${col.g}, ${col.b}, 0.92) 100%)`;
        meniscusRef.current.style.boxShadow = active
          ? `0 2px 12px rgba(${surfaceRgb}, 0.85), 0 0 22px rgba(${col.r}, ${col.g}, ${col.b}, 0.65)`
          : `0 2px 8px rgba(${surfaceRgb}, 0.36)`;
      }

      // Proximity-reactive graduation ticks around meniscus
      const ticks = tickRefs.current;
      for (let i = 0; i < ticks.length; i++) {
        const el = ticks[i];
        if (!el) continue;
        const t = (i + 1) / tickCount;
        const dist = Math.abs(t - s.currentP);
        const prox = Math.max(0, 1 - dist / 0.12);
        const scaleX = 1 + prox * (active ? 1.15 : 0.55);
        el.style.transform = `translateY(-50%) scaleX(${scaleX.toFixed(2)})`;
        el.style.backgroundColor = prox > 0.38 ? "var(--fluid-tick-active)" : "";
      }

      if (hitboxRef.current) {
        hitboxRef.current.setAttribute("aria-valuenow", String(pct));
        const rect = hitboxRef.current.getBoundingClientRect();
        const meniscusY = rect.top + s.currentP * rect.height;
        const clampedY = clamp(meniscusY, rect.top + 22, rect.bottom - 22);
        s.tooltipY = s.tooltipY ? expDamp(s.tooltipY, clampedY, 18, dt) : clampedY;
        if (tooltipRef.current) {
          tooltipRef.current.style.top = `${s.tooltipY.toFixed(1)}px`;
        }
      }

      if (pctRef.current) pctRef.current.textContent = `${pct}%`;
      if (zoneRef.current) zoneRef.current.textContent = zone;

      // Active waypoint tracking
      if (measures.length > 0) {
        let idx = 0;
        for (let i = 0; i < measures.length; i++) {
          if (s.currentP + 0.04 >= measures[i].ratio) idx = i;
        }
        setActiveIndex((prev) => (prev === idx ? prev : idx));
        if (secRef.current) secRef.current.textContent = measures[idx].label;
      }

      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(scrollTimer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScrollMark);
      if (lenis) lenis.off("scroll", onScrollMark);
    };
  }, [lenis, measureAll, measures, mode, navOffset, tickCount]);

  const scrubToClientY = (clientY: number) => {
    const m = readMetrics(navOffset, window.scrollY);
    scrollToY(lenis, scrollFromTrackY(clientY, m), { immediate: true });
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubToClientY(e.clientY);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    scrubToClientY(e.clientY);
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const m = readMetrics(navOffset, window.scrollY);
    const step = 120;
    const page = m.vh * 0.85;
    let target: number | null = null;

    switch (e.key) {
      case "ArrowUp":
        target = m.scrollY - step;
        break;
      case "ArrowDown":
        target = m.scrollY + step;
        break;
      case "PageUp":
        target = m.scrollY - page;
        break;
      case "PageDown":
        target = m.scrollY + page;
        break;
      case "Home":
        target = 0;
        break;
      case "End":
        target = m.maxScroll;
        break;
    }

    if (target != null) {
      e.preventDefault();
      scrollToY(lenis, target, {
        duration: jumpDuration(Math.abs(target - m.scrollY), m.vh) * 0.55,
      });
    }
  };

  if (mode === "hidden" || mode === "pending") return null;

  const rootStyle = {
    "--fluid-nav": `${navOffset}px`,
    "--fluid-tube-width": `${tubeWidth}px`,
    "--fluid-hitbox-width": `${hitboxWidth}px`,
  } as CSSProperties;

  if (mode === "line") {
    return (
      <div
        className="fluid-level-scroll"
        data-theme={theme}
        style={rootStyle}
        aria-hidden="true"
      >
        <div className="fluid-level-scroll__edge-line">
          <div ref={edgeFillRef} className="fluid-level-scroll__edge-fill" />
        </div>
      </div>
    );
  }

  if (mode === "reduced") {
    return (
      <nav
        className="fluid-level-scroll"
        data-theme={theme}
        style={rootStyle}
        aria-label="Page sections"
      >
        <div className="fluid-level-scroll__reduced">
          {sections.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              className="fluid-level-scroll__reduced-link"
            >
              {section.label}
            </a>
          ))}
        </div>
      </nav>
    );
  }

  const stateClasses = [
    "fluid-level-scroll",
    isHovered || isFocused ? "is-hovered" : "",
    isDragging ? "is-dragging" : "",
    isScrolling ? "is-scrolling" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const ticks = Array.from({ length: Math.max(0, tickCount - 1) }, (_, i) => i + 1);

  return (
    <div className={stateClasses} data-theme={theme} style={rootStyle}>
      <div className="fluid-level-scroll__root">
        <div
          ref={hitboxRef}
          className="fluid-level-scroll__hitbox"
          role="scrollbar"
          aria-orientation="vertical"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
          aria-label="Page scroll depth"
          tabIndex={0}
          onPointerEnter={() => setIsHovered(true)}
          onPointerLeave={() => setIsHovered(false)}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onKeyDown={handleKeyDown}
        >
          <div className="fluid-level-scroll__ticks" aria-hidden="true">
            {ticks.map((n, idx) => (
              <div
                key={n}
                ref={(el) => {
                  tickRefs.current[idx] = el;
                }}
                className={`fluid-level-scroll__tick${n % 6 === 0 ? " is-major" : ""}`}
                style={{ top: `${(n / tickCount) * 100}%` }}
              />
            ))}
          </div>

          <div className="fluid-level-scroll__tube" aria-hidden="true">
            <div ref={columnRef} className="fluid-level-scroll__column">
              <div className="fluid-level-scroll__column-inner">
                <div className="fluid-level-scroll__caustic" />
                {showBubbles &&
                  BUBBLE_SPECS.map((b, i) => (
                    <span
                      key={i}
                      className="fluid-level-scroll__bubble"
                      style={
                        {
                          left: b.left,
                          width: `${b.size}px`,
                          height: `${b.size}px`,
                          "--bubble-dur": b.dur,
                          "--bubble-delay": b.delay,
                          "--bubble-sway": b.sway,
                        } as CSSProperties
                      }
                    />
                  ))}
              </div>
              <div ref={meniscusRef} className="fluid-level-scroll__meniscus">
                <svg
                  className="fluid-level-scroll__wave"
                  viewBox="0 0 120 12"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M0 6 Q15 1 30 6 T60 6 T90 6 T120 6 V12 H0 Z"
                    fill="rgba(224,242,254,0.65)"
                  />
                </svg>
              </div>
            </div>
            <div className="fluid-level-scroll__sheen" />
          </div>
        </div>
      </div>

      <div className="fluid-level-scroll__waypoints" aria-label="Section waypoints">
        {measures.map((wp, idx) => (
          <button
            key={wp.id}
            type="button"
            className={`fluid-level-scroll__wp${idx === activeIndex ? " is-active" : ""}`}
            style={{ top: `${wp.ratio * 100}%` }}
            aria-label={`Jump to ${wp.label}`}
            onClick={() => {
              const targetY = idx === 0 ? 0 : Math.max(0, wp.top - navOffset);
              const dist = Math.abs(targetY - window.scrollY);
              scrollToY(lenis, targetY, {
                duration: jumpDuration(dist, window.innerHeight),
              });
            }}
          >
            <span className="fluid-level-scroll__wp-label">{wp.label}</span>
            <span className="fluid-level-scroll__wp-tick" />
          </button>
        ))}
      </div>

      {showTooltip && (
        <div ref={tooltipRef} className="fluid-level-scroll__tooltip" aria-hidden="true">
          <div className="fluid-level-scroll__tooltip-card">
            <span ref={pctRef} className="fluid-level-scroll__tooltip-pct">
              0%
            </span>
            <span className="fluid-level-scroll__tooltip-divider" />
            <div className="fluid-level-scroll__tooltip-meta">
              <span ref={secRef} className="fluid-level-scroll__tooltip-section">
                {sections[0]?.label ?? ""}
              </span>
              <span ref={zoneRef} className="fluid-level-scroll__tooltip-zone">
                SURFACE
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
