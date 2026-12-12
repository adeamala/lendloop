"use client";

import type { ReactNode } from "react";
import type { api } from "../../convex/_generated/api";
import { formatRange, timeAgo } from "@/lib/format";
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

// One loan row. `who` is the line about the other person; `actions` are the buttons for this view.
export function LoanCard({ loan, who, actions }: { loan: LoanView; who: ReactNode; actions?: ReactNode }) {
  return (
    <li className="flex flex-col gap-3 rounded-lg border border-stone-200 bg-white p-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{loan.toolName}</span>
          <Badge tone={STATUS_TONE[loan.status]}>{STATUS_LABELS[loan.status]}</Badge>
          {loan.overdue && <Badge tone="red">Overdue</Badge>}
        </div>
        <p className="text-sm text-stone-600">
          {formatRange(loan.startDate, loan.endDate)} · {who}
        </p>
        {loan.activity.length > 0 && (
          <ul className="text-xs text-stone-500">
            {loan.activity.map((a) => (
              <li key={a._id}>
                {activityText(a)} {timeAgo(a.at)}
              </li>
            ))}
          </ul>
        )}
      </div>
      {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
    </li>
  );
}
