"use client";

import { SignInButton } from "@clerk/nextjs";
import { usePaginatedQuery } from "convex/react";
import Link from "next/link";
import { api } from "../../convex/_generated/api";
import { useCurrentUser } from "@/components/CurrentUser";
import { Board, Button, Flap, LoadMore, Loading } from "@/components/ui";
import { CATEGORY_COLORS, CATEGORY_LABELS } from "@/lib/labels";

export default function Home() {
  const state = useCurrentUser();
  const { results, status, loadMore } = usePaginatedQuery(api.tools.listPublic, {}, { initialNumItems: 24 });
  return (
    <div className="space-y-10">
      <section className="space-y-5 py-6">
        <h1 className="max-w-3xl text-5xl font-extrabold tracking-tighter sm:text-7xl">
          Borrow what you need. <span className="text-signal">Lend what you don&apos;t.</span>
        </h1>
        <p className="max-w-xl text-lg text-neutral-600">
          A drill you use twice a year, a tent that sits in the attic. List it once and your neighbours can ask to borrow it.
        </p>
        {state.status === "ready" ? (
          <Link href="/tools" className="inline-flex min-h-11 items-center rounded-md bg-flap px-5 font-bold text-neutral-950 hover:bg-yellow-300">
            Browse tools
          </Link>
        ) : (
          <SignInButton mode="modal">
            <Button className="min-h-11 px-5 text-base">Sign in to lend or borrow</Button>
          </SignInButton>
        )}
      </section>

      <Board title="Tools in the loop" meta={status !== "LoadingFirstPage" && `${results.length} listed`}>
        {status === "LoadingFirstPage" ? (
          <Loading />
        ) : results.length === 0 ? (
          <p className="rounded-md bg-row p-6 text-center font-mono text-neutral-400">No tools listed yet. Be the first to lend one.</p>
        ) : (
          <ul className="grid gap-1.5 md:grid-cols-2">
            {results.map((t) => (
              <li key={t._id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-md bg-row px-3 py-3">
                <Flap text={t.name} />
                <span className="shrink-0 font-mono font-bold uppercase" style={{ color: CATEGORY_COLORS[t.category] }}>
                  {CATEGORY_LABELS[t.category]}
                </span>
              </li>
            ))}
          </ul>
        )}
        <LoadMore status={status} loadMore={loadMore} />
      </Board>
    </div>
  );
}
