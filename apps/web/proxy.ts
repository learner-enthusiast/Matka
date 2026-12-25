import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { clerkEnabled } from "./lib/config";

// Makes auth() available. Each protected page checks access itself, and the
// API verifies every request again.
export default clerkEnabled ? clerkMiddleware() : () => NextResponse.next();

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:css|js|png|jpg|svg|ico|woff2?|webmanifest)).*)",
    "/__clerk/(.*)",
  ],
};
