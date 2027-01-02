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
/** The app has the look of the website: charcoal, and marigold for "your turn". */
export const nativeColors = {
  well: "#0A0A0B",
  background: "#121214",
  card: "#1B1B1E",
  input: "#27272B",
  hover: "#303036",
  border: "#37373D",
  strong: "#85858F",
  foreground: "#FBF8F0",
  "muted-foreground": "#B8B8BF",
  ask: "#FFB524",
  reply: "#45E0B8",
  work: "#C4B0FF",
  fail: "#FF8F7D",
  rest: "#B8B8BF",
  water: "#8FD8E4",
  primary: "#FFB524",
  "primary-foreground": "#121214",
  "primary-hover": "#FFC651",
  "primary-pressed": "#F0A310",
  ring: "#FBF8F0",
  "chart-read": "#1BA386",
  "chart-edit": "#A874E8",
  "chart-run": "#D4578F",
  "chart-ask": "#C98A00",
  "chart-no": "#E0604F",
  "chart-none": "#85858F",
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
  colors: nativeColors,
  borderRadius: { ...radii, control: 10, field: 10, panel: 16, full: 9999 },
  fontSize: { ...typeSize, caption: 14, body: 16, heading: 20, title: 28 },
  /** Loaded under this name when the app starts. */
  fontFamily: { display: ["Anek Latin Bold"] },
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
