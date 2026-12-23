// Metro normally registers the compiled utilities when importing global.css.
// Jest doesn't run Metro, so compile the app's actual stylesheet for render tests.
const { execFileSync } = require("node:child_process");
const {
  cssToReactNativeRuntime,
} = require("react-native-css-interop/css-to-rn");
const { Text, View } = require("react-native");
const { StyleSheet, cssInterop } = require("react-native-css-interop");
const css = execFileSync(
  process.execPath,
  [
    require.resolve("tailwindcss/lib/cli.js"),
    "-i",
    "global.css",
    "-c",
    "tailwind.config.cjs",
  ],
  { cwd: __dirname, env: { ...process.env, NATIVEWIND_OS: "ios" } },
);
// The test runtime skips automatic registration of native primitives.
for (const component of [Text, View])
  cssInterop(component, { className: "style" });
StyleSheet.registerCompiled(cssToReactNativeRuntime(css, { inlineRem: 16 }));
