import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import type { LoanStatus } from "../schema";

// The one place a loan changes status. It also queues the n8n notification, which only runs if this
// mutation commits, so a failed write never sends a notification.
export async function setStatus(ctx: MutationCtx, loan: Doc<"loans">, status: LoanStatus) {
  const now = Date.now();
  await ctx.db.patch(loan._id, {
    status,
    ...(status === "approved" || status === "declined" ? { decidedAt: now } : {}),
    ...(status === "returned" ? { returnedAt: now } : {}),
  });
  await queueNotification(ctx, loan._id, status);
}

export async function queueNotification(ctx: MutationCtx, loanId: Doc<"loans">["_id"], status: LoanStatus) {
  await ctx.scheduler.runAfter(0, internal.automation.deliverLoanEvent, { loanId, status, attempt: 1 });
}
