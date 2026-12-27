import type Lenis from "lenis";

export type FluidLevelSection = {
  id: string;
  label: string;
};

export type FluidLevelMobileBehavior = "line" | "hide";

export type FluidLevelTheme = "dark" | "light";

export type FluidDepthZone = "SURFACE" | "TWILIGHT" | "ABYSS";

export type FluidDepthStop = {
  t: number;
  r: number;
  g: number;
  b: number;
};

export type FluidLevelScrollProps = {
  sections: FluidLevelSection[];
  navOffset?: number;
  tubeWidth?: number;
  hitboxWidth?: number;
  tickCount?: number;
  showTooltip?: boolean;
  showBubbles?: boolean;
  mobileBehavior?: FluidLevelMobileBehavior;
  theme?: FluidLevelTheme;
  lenis?: Lenis | null;
};

export type FluidLevelMode =
  | "pending"
  | "interactive"
  | "reduced"
  | "line"
  | "hidden";
