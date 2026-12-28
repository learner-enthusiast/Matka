/**
 * The terminal library reads both as soon as it loads, and stops the app where
 * they are missing. React Native has a `navigator` without them.
 */
for (const name of ["userAgent", "platform"] as const)
  if (
    typeof navigator === "object" &&
    typeof Reflect.get(navigator, name) !== "string"
  )
    Object.defineProperty(navigator, name, { value: "", configurable: true });
