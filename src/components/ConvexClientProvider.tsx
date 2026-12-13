"use client";

import { useAuth } from "@clerk/nextjs";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import type { ReactNode } from "react";
import { CurrentUserProvider } from "./CurrentUser";

if (!process.env.NEXT_PUBLIC_CONVEX_URL) throw new Error("Missing NEXT_PUBLIC_CONVEX_URL in .env.local");
const convex = new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL, {
  logger: {
    logVerbose: () => {},
    log: console.log.bind(console),
    warn: console.warn.bind(console),
    // Business-rule rejections (ConvexError) are expected and already shown next to the action, so they are
    // warnings. Anything else stays an error, so the Next dev overlay only flags real failures.
    error: (...args: unknown[]) =>
      (args.some((a) => typeof a === "string" && a.includes("ConvexError")) ? console.warn : console.error)(...args),
  },
});

export default function ConvexClientProvider({ children }: { children: ReactNode }) {
  return (
    <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
      <CurrentUserProvider>{children}</CurrentUserProvider>
    </ConvexProviderWithClerk>
  );
}
