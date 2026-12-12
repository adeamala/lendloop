"use client";

import { useMutation, usePaginatedQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { LoanCard } from "@/components/LoanCard";
import { ActionButton, Badge, Empty, LoadMore, Loading, PageTitle, SignedInPage } from "@/components/ui";

export default function RequestsPage() {
  return (
    <SignedInPage>
      <PageTitle title="My requests" sub="Things you asked to borrow." />
      <Requests />
    </SignedInPage>
  );
}

function Requests() {
  const { results, status, loadMore } = usePaginatedQuery(api.loans.myRequests, {}, { initialNumItems: 20 });
  const cancel = useMutation(api.loans.cancel);
  if (status === "LoadingFirstPage") return <Loading />;
  if (results.length === 0) return <Empty>You haven&apos;t asked to borrow anything yet.</Empty>;
  return (
    <>
      <ul className="space-y-3">
        {results.map((loan) => (
          <LoanCard
            key={loan._id}
            loan={loan}
            who={
              <>
                from {loan.lenderName} {loan.lenderTrusted && <Badge tone="green">Trusted lender</Badge>}
              </>
            }
            actions={
              loan.status === "pending" && (
                <ActionButton confirmText="Cancel this request?" run={() => cancel({ loanId: loan._id })}>
                  Cancel request
                </ActionButton>
              )
            }
          />
        ))}
      </ul>
      <LoadMore status={status} loadMore={loadMore} />
    </>
  );
}
