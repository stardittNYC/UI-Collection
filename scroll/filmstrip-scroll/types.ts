import type Lenis from "lenis";

export type FilmstripSection = {
  id: string;
  label: string;
  code?: string;
  thumbnail?: string;
};

export type FilmstripMobileBehavior = "line" | "hide";

export type FilmstripScrollProps = {
  sections: FilmstripSection[];
  totalFrames?: number;
  idleWidth?: number;
  activeWidth?: number;
  navOffset?: number;
  showTooltip?: boolean;
  mobileBehavior?: FilmstripMobileBehavior;
  lenis?: Lenis | null;
};

export type FilmstripMode =
  | "pending"
  | "interactive"
  | "reduced"
  | "line"
  | "hidden";

export type FilmstripTheme = "dark" | "light";
