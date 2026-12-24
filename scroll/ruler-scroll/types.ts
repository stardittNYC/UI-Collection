import type Lenis from "lenis";

export type ScrollRulerSection = {
  id: string;
  label: string;
};

export type ScrollRulerSide = "right" | "left";

export type ScrollRulerProps = {
  sections: ScrollRulerSection[];
  side?: ScrollRulerSide;
  navOffset?: number;
  railWidth?: number;
  showOdometer?: boolean;
  enableVelocityStretch?: boolean;
  enableHoverZoom?: boolean;
  lenis?: Lenis | null;
};

export type ScrollRulerMode = "pending" | "interactive" | "reduced" | "native";
