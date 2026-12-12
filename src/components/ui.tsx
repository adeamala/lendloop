"use client";

import { SignInButton } from "@clerk/nextjs";
import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { errorMessage } from "@/lib/format";
import { useCurrentUser } from "./CurrentUser";

type Tone = "neutral" | "green" | "amber" | "red" | "blue";
const TONES: Record<Tone, string> = {
  neutral: "bg-stone-100 text-stone-700",
  green: "bg-emerald-50 text-emerald-800",
  amber: "bg-amber-50 text-amber-800",
  red: "bg-red-50 text-red-800",
  blue: "bg-sky-50 text-sky-800",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${TONES[tone]}`}>{children}</span>;
}

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" }) {
  const styles = {
    primary: "bg-stone-900 text-white hover:bg-stone-700",
    secondary: "border border-stone-300 bg-white text-stone-800 hover:bg-stone-50",
    danger: "border border-red-200 bg-white text-red-700 hover:bg-red-50",
  }[variant];
  return (
    <button
      {...props}
      className={`min-h-9 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`}
    />
  );
}

export function PageTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {sub && <p className="mt-1 text-sm text-stone-600">{sub}</p>}
    </div>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="rounded-lg border border-dashed border-stone-300 p-8 text-center text-sm text-stone-600">{children}</p>
);

export const ErrorNote = ({ children }: { children: ReactNode }) =>
  children ? (
    <p role="alert" className="text-sm text-red-700">
      {children}
    </p>
  ) : null;

export const Loading = () => <p className="text-sm text-stone-500">Loading…</p>;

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
  variant?: "primary" | "secondary" | "danger";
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
