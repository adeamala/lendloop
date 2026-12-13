"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCurrentUser } from "./CurrentUser";
import { Button } from "./ui";

const LINKS = [
  { href: "/tools", label: "Browse" },
  { href: "/listings", label: "My listings" },
  { href: "/requests", label: "My requests" },
  { href: "/incoming", label: "Incoming" },
];

export function Header() {
  const state = useCurrentUser();
  const path = usePathname();
  const links = state.status === "ready" && state.me.role === "admin" ? [...LINKS, { href: "/admin", label: "Admin" }] : LINKS;
  return (
    <header className="bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
          <span aria-hidden className="grid size-7 place-items-center rounded bg-signal text-base text-white">
            ⇄
          </span>
          LendLoop
        </Link>
        {state.status === "ready" && (
          <nav aria-label="Main" className="order-last -mx-4 flex w-[calc(100%+2rem)] gap-x-4 overflow-x-auto px-4 text-sm font-semibold whitespace-nowrap [scrollbar-width:none] sm:gap-x-5 sm:text-base sm:order-none sm:mx-0 sm:w-auto sm:flex-wrap sm:overflow-visible sm:px-0">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                aria-current={path.startsWith(l.href) ? "page" : undefined}
                className="border-b-2 border-transparent py-1 text-neutral-500 hover:text-neutral-900 aria-[current=page]:border-signal aria-[current=page]:text-neutral-900"
              >
                {l.label}
              </Link>
            ))}
          </nav>
        )}
        <div className="ml-auto flex items-center gap-3">
          {state.status === "ready" && state.me.trustedLender && (
            <span className="text-sm font-semibold text-emerald-700">● Trusted lender</span>
          )}
          {state.status === "signed_out" ? (
            <SignInButton mode="modal">
              <Button>Sign in</Button>
            </SignInButton>
          ) : (
            <UserButton />
          )}
        </div>
      </div>
    </header>
  );
}
