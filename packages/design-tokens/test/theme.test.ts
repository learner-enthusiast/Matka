import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import { colors, nativeTheme, radii, typeSize } from "../src/index.ts";

test("CSS and native use the same dark roles", () => {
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
  expect(nativeTheme.colors).toEqual(colors);
  expect(nativeTheme.fontSize.body).toBe(16);
  expect(nativeTheme.spacing[6]).toBe(24);
  expect(nativeTheme.borderRadius.panel).toBe(12);
  expect(css).toContain("color-scheme:dark");
  expect(css).not.toContain("prefers-color-scheme");
});
