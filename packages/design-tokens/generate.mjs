import { writeFileSync } from "node:fs";
import {
  colors,
  radii,
  typeSize,
  motion,
  unit,
  panelWidth,
} from "./dist/index.js";
const rem = (value) => value / 16 + "rem";
function declarations(group, values, format = String) {
  return Object.entries(values)
    .map(
      ([name, value]) =>
        "  --" + group + "-" + name + ": " + format(value) + ";",
    )
    .join("\n");
}
writeFileSync(
  "dist/theme.css",
  `@theme static {
${declarations("color", colors)}
${declarations("radius", radii, rem)}
${declarations("text", typeSize, rem)}
${declarations("duration", motion, (value) => value + "ms")}
--spacing: ${rem(unit)};
--container-panel: ${rem(panelWidth)};
--shadow-panel: 0 2px 4px rgb(0 0 0 / 15%), 0 6px 16px rgb(0 0 0 / 12%);
}
@layer base {
:root {color-scheme:dark;background-color:var(--color-background);color:var(--color-foreground);font-family:system-ui,sans-serif}
body {background-color:var(--color-background);overscroll-behavior:none}
@media (prefers-contrast:more) {
:root {--color-muted-foreground:var(--color-foreground);--color-border:var(--color-foreground)}
}
}
`,
);
