const { nativeTheme } = require("@matka/design-tokens");
module.exports = {
  content: ["./src/**/*.tsx"],
  presets: [require("nativewind/preset")],
  theme: nativeTheme,
};
