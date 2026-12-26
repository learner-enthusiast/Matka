export const colors = {
  background: "#17171B",
  card: "#212126",
  input: "#26262B",
  foreground: "#FFFFFF",
  primary: "#FFFFFF",
  "primary-foreground": "#000000",
  "muted-foreground": "rgba(255,255,255,0.65)",
  border: "rgba(255,255,255,0.11)",
  hover: "rgba(255,255,255,0.07)",
  ring: "#FFFFFF",
  "primary-hover": "#EAEAEA",
  "primary-pressed": "#D4D4D4",
} as const;
export const radii = { small: 4, control: 6, field: 8, panel: 12 } as const;
export const typeSize = {
  micro: 11,
  caption: 12,
  body: 13,
  heading: 17,
  title: 24,
} as const;
export const motion = { controls: 100, quick: 120, focus: 200 } as const;
export const unit = 4;
export const panelWidth = 400;
export const nativeTheme = {
  colors,
  borderRadius: { ...radii, full: 9999 },
  fontSize: { ...typeSize, body: 16, heading: 20 },
  spacing: {
    1: unit,
    2: 2 * unit,
    3: 3 * unit,
    4: 4 * unit,
    6: 6 * unit,
    10: 10 * unit,
    /** The least height of anything to touch. */
    12: 12 * unit,
  },
  maxWidth: { panel: panelWidth },
} as const;
