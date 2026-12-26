// Metro normally registers the compiled utilities when importing global.css.
// Jest doesn't run Metro, so compile the app's actual stylesheet for render tests.
const { execFileSync } = require("node:child_process");
const {
  cssToReactNativeRuntime,
} = require("react-native-css-interop/css-to-rn");
const { StyleSheet } = require("react-native-css-interop");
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
// The test runtime skips the registration of native components. Without it,
// a Pressable would not get its presses.
require("react-native-css-interop/dist/runtime/components");
StyleSheet.registerCompiled(cssToReactNativeRuntime(css, { inlineRem: 16 }));
