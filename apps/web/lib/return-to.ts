import {
  ACTIVITY_PATH,
  AGENTS_PATH,
  DEVICE_ACTIVATE_PATH,
  DEVICES_PATH,
  SESSIONS_PATH,
} from "@matka/protocol";
import { DASHBOARD_PATH } from "./site";

const destinations: readonly string[] = [
  DEVICE_ACTIVATE_PATH,
  DASHBOARD_PATH,
  DEVICES_PATH,
  SESSIONS_PATH,
  ACTIVITY_PATH,
  AGENTS_PATH,
];
const session = new RegExp(`^${SESSIONS_PATH}/[0-9a-f-]{36}$`, "u");

/** Known pages only, so sign-in can never redirect off this site. */
export function safeReturnTo(value: string | string[] | undefined): string {
  return typeof value === "string" &&
    (destinations.includes(value) || session.test(value))
    ? value
    : SESSIONS_PATH;
}
export const withReturnTo = (page: "/sign-in" | "/sign-up", to: string) =>
  `${page}?${new URLSearchParams({ return_to: to }).toString()}`;
