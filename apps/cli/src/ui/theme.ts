export const theme = {
  gap: 1,
  error: process.env.NO_COLOR === undefined ? { color: "red" } : {},
  warning: process.env.NO_COLOR === undefined ? { color: "yellow" } : {},
};
