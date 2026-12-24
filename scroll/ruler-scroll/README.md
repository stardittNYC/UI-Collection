# Scroll Ruler

Drop in measuring rail for long pages. Copy this folder into a Next.js or React project and mount the provider plus the ruler.

## Install

Required packages (versions used by the verified module):

- `gsap` `^3.15.1`
- `lenis` `^1.3.32`
- `react` `19.1.0`
- `react-dom` `19.1.0`

```bash
npm install gsap@^3.15.1 lenis@^1.3.32
```

Copy `scroll/ruler-scroll/` into your project. Load Archivo, Inter, and Geist Mono if you want the default type.

## Use

```tsx
import { ScrollRuler, SmoothScrollProvider } from "@/scroll/ruler-scroll";

const sections = [
  { id: "overview", label: "OVERVIEW" },
  { id: "usage", label: "USAGE" },
];

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <SmoothScrollProvider>
      {children}
      <ScrollRuler sections={sections} />
    </SmoothScrollProvider>
  );
}
```

Give each section element a matching `id`. The ruler reads those anchors on its own.

## Props

| Prop | Default | Role |
| --- | --- | --- |
| `sections` | required | `{ id, label }[]` anchors |
| `side` | `"right"` | Rail edge |
| `navOffset` | `48` | Sticky nav height in px |
| `railWidth` | `60` | Rail width in px |
| `showOdometer` | `true` | Rolling percent readout |
| `enableVelocityStretch` | `true` | Tick stretch while scrolling fast |
| `enableHoverZoom` | `true` | Full page map on hover |
| `lenis` | optional | External Lenis instance |

If `lenis` is omitted, the ruler uses `SmoothScrollProvider` when present, otherwise native scroll.

## Tokens

Set these on the ruler or a parent:

- `--ruler-rail`
- `--ruler-bg`
- `--ruler-ink`
- `--ruler-ink-strong`
- `--ruler-accent`
- `--ruler-accent-ink`

## Behavior

The interactive rail runs on wide screens with a fine pointer and motion allowed. Reduced motion shows a static section bar. Touch and narrow screens keep native scrolling.
