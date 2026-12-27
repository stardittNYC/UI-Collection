# Fluid Level Scroll

Drop-in glass capillary depth rail for long pages. Copy this folder into a Next.js or React project and mount the provider plus the rail. Supports both dark (`abyssal obsidian`) and light (`glacial glass`) themes.

## Install

Required packages (versions used by the verified module):

- `gsap` `3.15.1`
- `lenis` `1.3.32`
- `react` `19.3.1`
- `react-dom` `19.3.1`

```bash
npm install gsap@3.15.1 lenis@1.3.32
```

Copy `scroll/fluid-level-scroll/` into your project. Load Inter and JetBrains Mono if you want the default typography.

## Use

```tsx
import { FluidLevelScroll, SmoothScrollProvider } from "@/scroll/fluid-level-scroll";

const sections = [
  { id: "hero", label: "HERO" },
  { id: "lineup", label: "LINEUP" },
  { id: "principles", label: "PRINCIPLES" },
  { id: "get-started", label: "GET STARTED" },
];

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <SmoothScrollProvider>
      {children}
      <FluidLevelScroll sections={sections} />
    </SmoothScrollProvider>
  );
}
```

Give each section element a matching `id`. The rail measures those anchors on its own and updates on resize.

## Props

| Prop | Default | Role |
| --- | --- | --- |
| `sections` | required | `{ id, label }[]` anchors |
| `navOffset` | `56` | Sticky nav height in px. The rail starts below this band |
| `tubeWidth` | `8` | Glass capillary tube width in px |
| `hitboxWidth` | `34` | Invisible Fitts's Law grab hitbox width in px |
| `tickCount` | `24` | Number of graduation intervals along the rail |
| `showTooltip` | `true` | Frosted floating depth readout (`%`, section, zone) |
| `showBubbles` | `true` | Rising micro-bubbles inside the submerged fluid column |
| `mobileBehavior` | `"line"` | Narrow viewports keep a thin edge line, or `"hide"` |
| `theme` | auto | Reads `html[data-theme]`, or force `"dark"` / `"light"` |
| `lenis` | optional | External Lenis instance |

If `lenis` is omitted, the component uses `SmoothScrollProvider` when present, otherwise native scroll.

## Tokens

Set these on `.fluid-level-scroll` or a parent:

- `--fluid-tube-border` / `--fluid-tube-border-active`
- `--fluid-tick` / `--fluid-tick-major` / `--fluid-tick-active`
- `--fluid-wp-active` / `--fluid-wp-glow`
- `--fluid-tooltip-bg` / `--fluid-tooltip-border` / `--fluid-tooltip-ink`
- `--fluid-bubble` / `--fluid-caustic`

Dark and light palettes automatically follow `html[data-theme]`.

## Behavior & Motion

- **Spring-damped column**: descends top-to-bottom from `SURFACE` cyan through `TWILIGHT` teal into `ABYSS` navy.
- **Fluid motion**: velocity-reactive meniscus stretch & skew tilt, animated SVG surface wave, rising micro-bubbles, and a gliding caustic shimmer inside the liquid.
- **Proximity ticks**: graduation marks expand smoothly as the leading meniscus passes them.
- **Accessibility**: `role="scrollbar"` with `ArrowUp`/`ArrowDown`/`PageUp`/`PageDown`/`Home`/`End` keyboard navigation, and a static section bar when `prefers-reduced-motion: reduce`.
