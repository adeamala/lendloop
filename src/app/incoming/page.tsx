"use client";

import { useMutation, usePaginatedQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { LoanCard } from "@/components/LoanCard";
import { ActionButton, Empty, LoadMore, Loading, PageTitle, SignedInPage } from "@/components/ui";

export default function IncomingPage() {
  return (
    <SignedInPage>
      <PageTitle title="Incoming requests" sub="Neighbours asking to borrow your tools." />
      <Incoming />
    </SignedInPage>
  );
}

function Incoming() {
  const { results, status, loadMore } = usePaginatedQuery(api.loans.incoming, {}, { initialNumItems: 20 });
  const decide = useMutation(api.loans.decide);
  const markReturned = useMutation(api.loans.markReturned);
  if (status === "LoadingFirstPage") return <Loading />;
  if (results.length === 0) return <Empty>No requests yet.</Empty>;
  return (
    <>
      <ul className="space-y-3">
        {results.map((loan) => (
          <LoanCard
            key={loan._id}
            loan={loan}
            who={<>asked by {loan.borrowerName}</>}
            actions={
              loan.status === "pending" ? (
                <>
                  <ActionButton variant="primary" run={() => decide({ loanId: loan._id, decision: "approve" })}>
                    Approve
                  </ActionButton>
                  <ActionButton variant="danger" run={() => decide({ loanId: loan._id, decision: "decline" })}>
                    Decline
                  </ActionButton>
                </>
              ) : (
                loan.status === "approved" && (
                  <ActionButton confirmText="Did you get the tool back?" run={() => markReturned({ loanId: loan._id })}>
                    Mark returned
                  </ActionButton>
                )
              )
            }
          />
        ))}
      </ul>
      <LoadMore status={status} loadMore={loadMore} />
    </>
  );
}
