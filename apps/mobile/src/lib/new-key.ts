/**
 * A UUID that tells one request from the next. The server looks it up within
 * one account and one machine only, so it has to be unique but not secret, and
 * the app needs no further native module for it.
 */
export const newKey = () =>
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/gu, (sign) => {
    const digit = Math.floor(Math.random() * 16);
    return (sign === "x" ? digit : (digit & 3) | 8).toString(16);
  });
