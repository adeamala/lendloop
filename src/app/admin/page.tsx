"use client";

import { useMutation, usePaginatedQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { LoanCard } from "@/components/LoanCard";
import { ActionButton, Badge, Empty, LoadMore, Loading, PageTitle, SignedInPage } from "@/components/ui";

export default function AdminPage() {
  return (
    <SignedInPage adminOnly>
      <PageTitle title="Admin" sub="All loans and lenders. Remove listings from the Browse page." />
      <div className="grid gap-10 lg:grid-cols-[2fr_1fr]">
        <section aria-labelledby="loans">
          <h2 id="loans" className="mb-3 font-semibold">
            All loans
          </h2>
          <AllLoans />
        </section>
        <section aria-labelledby="users">
          <h2 id="users" className="mb-3 font-semibold">
            Lenders
          </h2>
          <Users />
        </section>
      </div>
    </SignedInPage>
  );
}

function AllLoans() {
  const { results, status, loadMore } = usePaginatedQuery(api.loans.adminList, {}, { initialNumItems: 20 });
  if (status === "LoadingFirstPage") return <Loading />;
  if (results.length === 0) return <Empty>No loans yet.</Empty>;
  return (
    <>
      <ul className="space-y-3">
        {results.map((loan) => (
          <LoanCard key={loan._id} loan={loan} who={<>{loan.borrowerName} from {loan.lenderName}</>} />
        ))}
      </ul>
      <LoadMore status={status} loadMore={loadMore} />
    </>
  );
}

function Users() {
  const { results, status, loadMore } = usePaginatedQuery(api.users.adminList, {}, { initialNumItems: 20 });
  const setTrusted = useMutation(api.users.setTrustedLender);
  if (status === "LoadingFirstPage") return <Loading />;
  return (
    <>
      <ul className="divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white">
        {results.map((u) => (
          <li key={u._id} className="flex items-center justify-between gap-3 p-3">
            <div className="min-w-0">
              <p className="truncate font-medium">
                {u.name} {u.role === "admin" && <Badge tone="blue">Admin</Badge>}
              </p>
              <p className="truncate text-xs text-stone-500">{u.email}</p>
            </div>
            <ActionButton
              variant={u.trustedLender ? "secondary" : "primary"}
              run={() => setTrusted({ userId: u._id, trusted: !u.trustedLender })}
            >
              {u.trustedLender ? "Remove trusted" : "Mark trusted"}
            </ActionButton>
          </li>
        ))}
      </ul>
      <LoadMore status={status} loadMore={loadMore} />
    </>
  );
}
