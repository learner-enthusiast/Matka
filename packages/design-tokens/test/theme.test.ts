import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import {
  colors,
  nativeColors,
  nativeTheme,
  radii,
  typeSize,
} from "../src/index.ts";

test("CSS has the dark roles, and the app the look of the website", () => {
  const css = readFileSync(
    new URL("../dist/theme.css", import.meta.url),
    "utf8",
  );
  expect(colors).toMatchObject({
    background: "#17171B",
    card: "#212126",
    input: "#26262B",
    foreground: "#FFFFFF",
    primary: "#FFFFFF",
    "primary-foreground": "#000000",
  });
  for (const [role, value] of Object.entries(colors))
    expect(css).toContain(`--color-${role}: ${value};`);
  for (const [key, value] of Object.entries(radii))
    expect(css).toContain(`--radius-${key}: ${value / 16}rem;`);
  for (const [key, value] of Object.entries(typeSize))
    expect(css).toContain(`--text-${key}: ${value / 16}rem;`);
  // The website's own colors are in its style sheet.
  const web = readFileSync(
    new URL("../../../apps/web/app/style.css", import.meta.url),
    "utf8",
  );
  for (const [role, value] of Object.entries(nativeColors))
    if (!["rest", "primary", "ring"].includes(role))
      expect(web).toContain(`--color-${role}: ${value.toLowerCase()};`);
  expect(nativeTheme.colors).toEqual(nativeColors);
  expect(nativeTheme.fontSize.body).toBe(16);
  expect(nativeTheme.spacing[6]).toBe(24);
  expect(nativeTheme.borderRadius.panel).toBe(16);
  expect(css).toContain("color-scheme:dark");
  expect(css).not.toContain("prefers-color-scheme");
});
