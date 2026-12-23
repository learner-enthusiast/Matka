const { nativeTheme } = require("@matka/design-tokens");
module.exports = {
  content: ["./App.tsx"],
  presets: [require("nativewind/preset")],
  theme: nativeTheme,
};
