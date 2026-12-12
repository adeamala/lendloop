import { paginationOptsValidator, type PaginationResult } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { LoanStatus } from "./schema";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { currentUser, requireAdmin } from "./lib/auth";
import { assertLoanDates, overlaps, todayUtc } from "./lib/dates";
import { queueNotification, setStatus } from "./lib/loanEvents";

async function approvedLoans(ctx: QueryCtx, toolId: Id<"tools">) {
  return ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "approved"))
    .collect();
}

export const request = mutation({
  args: { toolId: v.id("tools"), startDate: v.string(), endDate: v.string() },
  handler: async (ctx, { toolId, startDate, endDate }) => {
    const me = await currentUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw new ConvexError("This tool is no longer listed.");
    if (tool.ownerId === me._id) throw new ConvexError("You can't borrow your own tool.");
    assertLoanDates(startDate, endDate, todayUtc());
    const wanted = { startDate, endDate };
    if ((await approvedLoans(ctx, toolId)).some((l) => overlaps(l, wanted)))
      throw new ConvexError("The tool is already lent out for some of those dates.");
    const mine = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "pending"))
      .collect();
    if (mine.some((l) => l.borrowerId === me._id))
      throw new ConvexError("You already have a pending request for this tool.");
    const loanId = await ctx.db.insert("loans", {
      toolId,
      borrowerId: me._id,
      lenderId: tool.ownerId,
      startDate,
      endDate,
      status: "pending",
    });
    await queueNotification(ctx, loanId, "pending");
    return loanId;
  },
});

// Load a loan the signed-in user is allowed to act on in the given role.
async function loanFor(ctx: QueryCtx, loanId: Id<"loans">, as: "lender" | "borrower") {
  const me = await currentUser(ctx);
  const loan = await ctx.db.get(loanId);
  // Same message for "missing" and "not yours", so ids of other people's loans can't be probed.
  if (!loan || loan[as === "lender" ? "lenderId" : "borrowerId"] !== me._id)
    throw new ConvexError("Request not found.");
  return loan;
}

export const decide = mutation({
  args: { loanId: v.id("loans"), decision: v.union(v.literal("approve"), v.literal("decline")) },
  handler: async (ctx, { loanId, decision }) => {
    const loan = await loanFor(ctx, loanId, "lender");
    if (loan.status !== "pending") throw new ConvexError("This request has already been handled.");
    if (decision === "approve") {
      if (loan.endDate < todayUtc()) throw new ConvexError("The requested dates have passed. Decline it instead.");
      if ((await approvedLoans(ctx, loan.toolId)).some((l) => overlaps(l, loan)))
        throw new ConvexError("You already approved another loan for overlapping dates.");
    }
    await setStatus(ctx, loan, decision === "approve" ? "approved" : "declined");
  },
});

export const cancel = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await loanFor(ctx, loanId, "borrower");
    if (loan.status !== "pending") throw new ConvexError("Only pending requests can be cancelled.");
    await setStatus(ctx, loan, "cancelled");
  },
});

// The lender confirms they got the tool back.
export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await loanFor(ctx, loanId, "lender");
    if (loan.status !== "approved") throw new ConvexError("Only approved loans can be marked returned.");
    await setStatus(ctx, loan, "returned");
  },
});

// Joins a page of loans with the tool, the other party's display name and recent automation activity.
async function withDetails(ctx: QueryCtx, result: PaginationResult<Doc<"loans">>) {
  const today = todayUtc();
  const page = await Promise.all(
    result.page.map(async (l) => {
      const [tool, borrower, lender, activity] = await Promise.all([
        ctx.db.get(l.toolId),
        ctx.db.get(l.borrowerId),
        ctx.db.get(l.lenderId),
        ctx.db
          .query("automationEvents")
          .withIndex("by_loan", (q) => q.eq("loanId", l._id))
          .order("desc")
          .take(3),
      ]);
      return {
        _id: l._id,
        _creationTime: l._creationTime,
        startDate: l.startDate,
        endDate: l.endDate,
        status: l.status,
        overdue: l.status === "approved" && l.endDate < today,
        toolName: tool?.name ?? "Removed listing",
        borrowerName: borrower?.name ?? "Unknown",
        lenderName: lender?.name ?? "Unknown",
        lenderTrusted: lender?.trustedLender ?? false,
        activity: activity.map((e) => ({
          _id: e._id,
          at: e._creationTime,
          kind: e.kind,
          status: e.status,
          // Loan notification keys are `loan:<loanId>:<loanStatus>` (loanEventKey), so the key says which email it was.
          event: e.kind === "loan_notification" ? (e.idempotencyKey.split(":")[2] as LoanStatus) : undefined,
        })),
      };
    }),
  );
  return { ...result, page };
}

export const myRequests = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const me = await currentUser(ctx);
    const result = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", me._id))
      .order("desc")
      .paginate(paginationOpts);
    return withDetails(ctx, result);
  },
});

export const incoming = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const me = await currentUser(ctx);
    const result = await ctx.db
      .query("loans")
      .withIndex("by_lender", (q) => q.eq("lenderId", me._id))
      .order("desc")
      .paginate(paginationOpts);
    return withDetails(ctx, result);
  },
});

export const adminList = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    await requireAdmin(ctx);
    return withDetails(ctx, await ctx.db.query("loans").order("desc").paginate(paginationOpts));
  },
});
