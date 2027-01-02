import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import {
  ACTIVITY_PATH,
  AGENTS_PATH,
  DEVICE_ACTIVATE_PATH,
  DEVICES_PATH,
  SESSIONS_PATH,
} from "@matka/protocol";
import { clerkEnabled } from "./lib/config";
import { withReturnTo } from "./lib/return-to";
import { DASHBOARD_PATH } from "./lib/site";

const account = [
  ...[SESSIONS_PATH, ACTIVITY_PATH, DEVICES_PATH, AGENTS_PATH],
  ...[DASHBOARD_PATH, DEVICE_ACTIVATE_PATH],
];

// Makes auth() available, and sends signed-out visitors to sign in before a
// page begins to load. Each protected page still checks access itself, and the
// API verifies every request again.
export default clerkEnabled
  ? clerkMiddleware(async (auth, { nextUrl }) => {
      const { pathname } = nextUrl;
      if (
        account.some(
          (path) => pathname === path || pathname.startsWith(`${path}/`),
        ) &&
        !(await auth()).isAuthenticated
      )
        return NextResponse.redirect(
          new URL(withReturnTo("/sign-in", pathname), nextUrl),
        );
      return undefined;
    })
  : () => NextResponse.next();

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:css|js|png|jpg|svg|ico|woff2?|webmanifest)).*)",
    "/__clerk/(.*)",
  ],
};
