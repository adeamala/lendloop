"use client";

import { SignInButton } from "@clerk/nextjs";
import { usePaginatedQuery } from "convex/react";
import Link from "next/link";
import { api } from "../../convex/_generated/api";
import { useCurrentUser } from "@/components/CurrentUser";
import { Badge, Button, Empty, LoadMore, Loading } from "@/components/ui";
import { CATEGORY_LABELS } from "@/lib/labels";

export default function Home() {
  const state = useCurrentUser();
  const { results, status, loadMore } = usePaginatedQuery(api.tools.listPublic, {}, { initialNumItems: 24 });
  return (
    <div className="space-y-10">
      <section className="space-y-4 py-6">
        <h1 className="max-w-xl text-4xl font-semibold tracking-tight">Borrow what you need. Lend what you don&apos;t.</h1>
        <p className="max-w-xl text-stone-600">
          A drill you use twice a year, a tent that sits in the attic. List it once and your neighbours can ask to borrow it.
        </p>
        {state.status === "ready" ? (
          <Link href="/tools" className="inline-block rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700">
            Browse tools
          </Link>
        ) : (
          <SignInButton mode="modal">
            <Button className="px-4">Sign in to lend or borrow</Button>
          </SignInButton>
        )}
      </section>

      <section aria-labelledby="available">
        <h2 id="available" className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
          Tools in the loop
        </h2>
        {status === "LoadingFirstPage" ? (
          <Loading />
        ) : results.length === 0 ? (
          <Empty>No tools listed yet. Be the first to lend one.</Empty>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((t) => (
              <li key={t._id} className="flex items-center justify-between rounded-lg border border-stone-200 bg-white px-4 py-3">
                <span className="font-medium">{t.name}</span>
                <Badge>{CATEGORY_LABELS[t.category]}</Badge>
              </li>
            ))}
          </ul>
        )}
        <LoadMore status={status} loadMore={loadMore} />
      </section>
    </div>
  );
}
