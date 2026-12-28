/** Kolory do wyboru dla stref i notatek. */
export const SWATCHES = ['#4f8a64', '#4a78a6', '#5b6b8c', '#7d6a9c', '#b7853a', '#b4544f'];

/** Jaskrawe kolory z wcześniejszych wersji; zapisane plany pokazujemy w nowych odcieniach. */
const LEGACY_COLORS: Record<string, string> = {
  '#10b981': SWATCHES[0],
  '#14b8a6': SWATCHES[1],
  '#3b82f6': SWATCHES[2],
  '#8b5cf6': SWATCHES[3],
  '#f59e0b': SWATCHES[4],
  '#f43f5e': SWATCHES[5]
};

export function displayColor(color: string | undefined, fallback = SWATCHES[0]): string {
  if (!color) return fallback;
  return LEGACY_COLORS[color.toLowerCase()] ?? color;
}
