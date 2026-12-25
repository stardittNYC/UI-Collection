# Filmstrip Scroll

Drop in 35mm cinema rail for long pages. Copy this folder into a Next.js or React project and mount the provider plus the filmstrip.

## Install

Required packages (versions used by the verified module):

- `gsap` `3.15.1`
- `lenis` `1.3.32`
- `react` `19.3.1`
- `react-dom` `19.3.1`

```bash
npm install gsap@3.15.1 lenis@1.3.32
```

Copy `scroll/filmstrip-scroll/` into your project. Load Instrument Serif, Inter, and Geist Mono if you want the default type.

## Use

```tsx
import { FilmstripScroll, SmoothScrollProvider } from "@/scroll/filmstrip-scroll";

const sections = [
  { id: "prologue", code: "SCENE 01", label: "PROLOGUE" },
  { id: "archive", code: "SCENE 02", label: "ARCHIVE" },
];

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <SmoothScrollProvider>
      {children}
      <FilmstripScroll sections={sections} />
    </SmoothScrollProvider>
  );
}
```

Give each section element a matching `id`. The filmstrip reads those anchors on its own.

## Props

| Prop | Default | Role |
| --- | --- | --- |
| `sections` | required | `{ id, label, code?, thumbnail? }[]` anchors |
| `totalFrames` | `100` | Frame counter span, `FRM 001` through `FRM 100` |
| `idleWidth` | `22` | Resting rail width in px |
| `activeWidth` | `68` | Expanded rail width in px |
| `navOffset` | `56` | Sticky nav height in px. The rail starts below this band |
| `showTooltip` | `true` | Frosted playhead readout |
| `mobileBehavior` | `"line"` | Narrow viewports keep a 2px edge line, or hide |
| `lenis` | optional | External Lenis instance |

If `lenis` is omitted, the filmstrip uses `SmoothScrollProvider` when present, otherwise native scroll.

## Tokens

Set these on the filmstrip or a parent:

- `--filmstrip-bg`
- `--filmstrip-celluloid`
- `--filmstrip-sprocket`
- `--filmstrip-sprocket-active`
- `--filmstrip-divider`
- `--filmstrip-playhead`
- `--filmstrip-playhead-glow`
- `--filmstrip-tooltip-bg`
- `--filmstrip-tooltip-border`
- `--filmstrip-tooltip-ink`

Dark and light palettes follow `html[data-theme]`.

## Behavior

The interactive rail runs on wide screens with a fine pointer and motion allowed. Hover, drag, or a passing scroll expands the strip from the idle sprocket rail to the contact sheet. The desktop rail, playhead mapping, chapter slates, and tooltip start below `navOffset` so a sticky top navbar stays clickable. Reduced motion shows a static edge track and section links. Touch and narrow screens keep native scrolling with an optional edge line that also starts below `navOffset`.
