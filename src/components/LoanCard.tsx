"use client";

import type { ReactNode } from "react";
import type { api } from "../../convex/_generated/api";
import { formatDay, formatRange, timeAgo } from "@/lib/format";
import { STATUS_LABELS } from "@/lib/labels";
import { Badge } from "./ui";

export type LoanView = (typeof api.loans.myRequests._returnType)["page"][number];

const STATUS_TONE = { pending: "amber", approved: "green", declined: "red", cancelled: "neutral", returned: "blue" } as const;

const EMAIL_NAME = {
  pending: "Request",
  approved: "Approval",
  declined: "Decline",
  cancelled: "Cancellation",
  returned: "Return",
} as const;

function activityText(a: LoanView["activity"][number]) {
  const what = a.kind === "overdue_reminder" ? "Overdue reminder" : `${a.event ? EMAIL_NAME[a.event] : "Notification"} email`;
  return `${what} ${a.status === "sent" ? "sent" : "failed"}`;
}

// Colour of the ticket stub: red when overdue, yellow while waiting, black while out, grey once closed.
function stubStyle(loan: LoanView) {
  if (loan.overdue) return "bg-signal text-white";
  if (loan.status === "pending") return "bg-flap text-neutral-950";
  if (loan.status === "approved") return "bg-neutral-900 text-white";
  return "bg-neutral-100 text-neutral-600";
}

// One loan as a "ticket": a stub with the return date, the details, and the email activity.
// `who` is the line about the other person; `actions` are the buttons for this view.
export function LoanCard({ loan, who, actions }: { loan: LoanView; who: ReactNode; actions?: ReactNode }) {
  return (
    <li className="grid overflow-hidden rounded-[10px] border-[1.5px] border-neutral-900 bg-white sm:grid-cols-[11rem_1fr_minmax(0,16rem)]">
      <div className={`flex flex-row items-baseline justify-between gap-2 p-4 sm:flex-col sm:justify-start ${stubStyle(loan)}`}>
        <span className="text-sm">Back by</span>
        <span className="font-mono text-3xl font-bold uppercase">{formatDay(loan.endDate)}</span>
        <span className="text-sm font-semibold">{loan.overdue ? "Overdue" : STATUS_LABELS[loan.status]}</span>
      </div>
      <div className="space-y-1.5 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xl font-bold tracking-tight">{loan.toolName}</span>
          <Badge tone={STATUS_TONE[loan.status]}>{STATUS_LABELS[loan.status]}</Badge>
        </div>
        <p className="text-neutral-700">
          {formatRange(loan.startDate, loan.endDate)} · {who}
        </p>
        {actions && <div className="flex flex-wrap gap-2 pt-2">{actions}</div>}
      </div>
      <div className="border-t-[1.5px] border-dashed border-neutral-900 p-4 text-sm text-neutral-600 sm:border-t-0 sm:border-l-[1.5px]">
        {loan.activity.length > 0 ? (
          <ul className="space-y-0.5">
            {loan.activity.map((a) => (
              <li key={a._id}>
                {activityText(a)} {timeAgo(a.at)}
              </li>
            ))}
          </ul>
        ) : (
          <p>No emails yet.</p>
        )}
      </div>
    </li>
  );
}
