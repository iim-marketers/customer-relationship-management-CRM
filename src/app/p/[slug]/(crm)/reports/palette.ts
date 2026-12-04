export type Swatch = { light: string; dark: string };

export const SERIES: Swatch[] = [
  { light: "#257de0", dark: "#338ced" },
  { light: "#f47230", dark: "#e76624" },
  { light: "#00b894", dark: "#00a888" },
  { light: "#f2a600", dark: "#d28e05" },
  { light: "#ee7fac", dark: "#e24d8b" },
  { light: "#008a17", dark: "#0aac23" },
  { light: "#6a4ce2", dark: "#9887ef" },
  { light: "#ec4647", dark: "#eb6263" },
];

export const NEUTRAL: Swatch = { light: "#a3aab5", dark: "#7c8494" };

export const STATUS = {
  good: { light: "#0aac23", dark: "#0aac23" },
  critical: { light: "#dc3c3d", dark: "#dc3c3d" },
} satisfies Record<string, Swatch>;
