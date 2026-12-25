import { DEVICE_ACTIVATE_PATH, DEVICES_PATH } from "@matka/protocol";

const destinations: readonly string[] = [DEVICE_ACTIVATE_PATH, DEVICES_PATH];

/** Exact matches only, so sign-in can never redirect off this site. */
export function safeReturnTo(value: string | string[] | undefined): string {
  return typeof value === "string" && destinations.includes(value)
    ? value
    : DEVICES_PATH;
}
export const withReturnTo = (page: "/sign-in" | "/sign-up", to: string) =>
  `${page}?${new URLSearchParams({ return_to: to }).toString()}`;
