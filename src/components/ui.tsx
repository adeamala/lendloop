"use client";

import { SignInButton } from "@clerk/nextjs";
import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { errorMessage } from "@/lib/format";
import { useCurrentUser } from "./CurrentUser";

type Tone = "neutral" | "green" | "amber" | "red" | "blue";
const TONES: Record<Tone, string> = {
  neutral: "bg-neutral-100 text-neutral-700",
  green: "bg-emerald-50 text-emerald-800",
  amber: "bg-amber-100 text-amber-900",
  red: "bg-red-50 text-red-800",
  blue: "bg-sky-50 text-sky-800",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-xs font-semibold ${TONES[tone]}`}>{children}</span>;
}

// "board" variants are for buttons that sit on the dark departure board.
type Variant = "primary" | "secondary" | "danger" | "boardSecondary" | "boardDanger";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-flap text-neutral-950 hover:bg-yellow-300",
  secondary: "border-[1.5px] border-neutral-900 bg-white text-neutral-900 hover:bg-neutral-100",
  danger: "border-[1.5px] border-signal bg-white text-signal hover:bg-red-50",
  boardSecondary: "border border-neutral-500 text-white hover:bg-white/10",
  boardDanger: "border border-red-400/70 text-red-300 hover:bg-red-400/10",
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...props}
      className={`min-h-9 rounded-md px-3.5 text-sm font-bold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
    />
  );
}

export function PageTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-8">
      <h1 className="text-4xl font-extrabold tracking-tighter sm:text-5xl">{title}</h1>
      {sub && <p className="mt-2 text-neutral-600">{sub}</p>}
    </div>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="rounded-[10px] border-[1.5px] border-dashed border-neutral-400 p-8 text-center text-sm text-neutral-600">{children}</p>
);

export const ErrorNote = ({ children }: { children: ReactNode }) =>
  children ? (
    <p role="alert" className="text-sm text-red-700">
      {children}
    </p>
  ) : null;

export const Loading = () => <p className="font-mono text-sm text-neutral-500">Loading…</p>;

// Renders the page only for a signed-in (and, if asked, admin) user. Convex enforces the same rules.
export function SignedInPage({ adminOnly, children }: { adminOnly?: boolean; children: ReactNode }) {
  const state = useCurrentUser();
  if (state.status === "loading") return <Loading />;
  if (state.status === "error") return <ErrorNote>{state.message}</ErrorNote>;
  if (state.status === "signed_out")
    return (
      <div className="space-y-3">
        <p>Please sign in to continue.</p>
        <SignInButton mode="modal">
          <Button>Sign in</Button>
        </SignInButton>
      </div>
    );
  if (adminOnly && state.me.role !== "admin") return <ErrorNote>This page is for admins only.</ErrorNote>;
  return <>{children}</>;
}

export function LoadMore({ status, loadMore }: { status: string; loadMore: (n: number) => void }) {
  if (status === "Exhausted" || status === "LoadingFirstPage") return null;
  return (
    <div className="mt-6 text-center">
      <Button variant="secondary" disabled={status === "LoadingMore"} onClick={() => loadMore(20)}>
        {status === "LoadingMore" ? "Loading…" : "Load more"}
      </Button>
    </div>
  );
}

// A button that runs one server action, prevents double clicks and shows the server's message on failure.
export function ActionButton({
  run,
  confirmText,
  children,
  variant = "secondary",
}: {
  run: () => Promise<unknown>;
  confirmText?: string;
  children: ReactNode;
  variant?: Variant;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button
        variant={variant}
        disabled={busy}
        onClick={async () => {
          if (confirmText && !confirm(confirmText)) return;
          setBusy(true);
          setError("");
          try {
            await run();
          } catch (e) {
            setError(errorMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {children}
      </Button>
      <ErrorNote>{error}</ErrorNote>
    </span>
  );
}

// The dark "departure board" panel used for tool lists. Error text inside it switches to a light red for contrast.
export function Board({ title, meta, children }: { title: string; meta?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl bg-board p-4 text-white sm:p-6 [&_[role=alert]]:text-red-300">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-3xl font-extrabold tracking-tighter sm:text-4xl">{title}</h2>
        {meta && <span className="font-mono text-sm text-neutral-400">{meta}</span>}
      </div>
      {children}
    </section>
  );
}

// Split-flap lettering: one tile per character, words kept whole when wrapping. Screen readers get the plain text.
export function Flap({ text }: { text: string }) {
  return (
    <span className="font-mono text-base font-bold text-flap uppercase">
      <span className="sr-only">{text}</span>
      <span aria-hidden className="flex flex-wrap gap-x-2 gap-y-1">
        {text.split(/\s+/).map((word, w) => (
          <span key={w} className="inline-flex gap-px">
            {[...word].map((c, i) => (
              <span key={i} className="inline-block min-w-[1.15em] rounded-[3px] border-b border-board bg-tile text-center leading-7">
                {c}
              </span>
            ))}
          </span>
        ))}
      </span>
    </span>
  );
}
