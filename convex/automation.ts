import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { env, internalAction, internalMutation, internalQuery } from "./_generated/server";
import { signedHeaders } from "./lib/hmac";
import { loanStatus } from "./schema";

export const eventKind = v.union(v.literal("loan_notification"), v.literal("overdue_reminder"));
export const eventStatus = v.union(v.literal("sent"), v.literal("failed"));

// Deterministic keys: the same logical event always gets the same key, so retries are no-ops.
// A loan reaches each status at most once, so loan id + status identifies a notification.
export const loanEventKey = (loanId: Id<"loans">, status: string) => `loan:${loanId}:${status}`;
export const reminderKey = (loanId: Id<"loans">, day: string) => `overdue:${loanId}:${day}`;

// Waits before attempts 2..5. After the 5th failed attempt the event is recorded as failed on the loan.
const RETRY_DELAYS_MS = [10_000, 60_000, 5 * 60_000, 30 * 60_000];
const REQUEST_TIMEOUT_MS = 10_000;

// Builds the smallest payload the notification needs: who to tell, which tool, which dates.
// No ids of other users, no phone numbers, no descriptions.
export const loanEventPayload = internalQuery({
  args: { loanId: v.id("loans"), status: loanStatus },
  handler: async (ctx, { loanId, status }) => {
    const loan = await ctx.db.get(loanId);
    if (!loan) return null;
    // New and cancelled requests go to the lender; decisions and returns go to the borrower.
    const toLender = status === "pending" || status === "cancelled";
    const [tool, recipient, other] = await Promise.all([
      ctx.db.get(loan.toolId),
      ctx.db.get(toLender ? loan.lenderId : loan.borrowerId),
      ctx.db.get(toLender ? loan.borrowerId : loan.lenderId),
    ]);
    if (!recipient?.email) return null;
    return {
      eventId: loanEventKey(loanId, status),
      type: `loan.${status}`,
      loan: { id: loanId, startDate: loan.startDate, endDate: loan.endDate, status },
      toolName: tool?.name ?? "a tool",
      recipient: { name: recipient.name, email: recipient.email, role: toLender ? "lender" : "borrower" },
      otherPartyFirstName: other?.name.split(" ")[0] ?? "A neighbour",
    };
  },
});

export const deliverLoanEvent = internalAction({
  args: { loanId: v.id("loans"), status: loanStatus, attempt: v.number() },
  handler: async (ctx, { loanId, status, attempt }) => {
    const url = env.N8N_LOAN_EVENT_WEBHOOK_URL;
    if (!url) {
      console.warn(`N8N_LOAN_EVENT_WEBHOOK_URL is not set; not sending ${loanEventKey(loanId, status)}`);
      return;
    }
    const payload = await ctx.runQuery(internal.automation.loanEventPayload, { loanId, status });
    if (!payload) {
      await ctx.runMutation(internal.automation.recordEvent, {
        idempotencyKey: loanEventKey(loanId, status),
        loanId,
        kind: "loan_notification",
        status: "failed",
        detail: "Recipient has no email address on file",
      });
      return;
    }
    const body = JSON.stringify(payload);
    let error: string;
    let retryable = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", ...(await signedHeaders(env.AUTOMATION_HMAC_SECRET, body)) },
        body,
        signal: controller.signal,
      });
      if (res.ok) return; // n8n writes the "sent" record back itself once the notification is out.
      error = `n8n answered HTTP ${res.status}`;
      // 4xx (bad signature, unknown webhook) won't fix itself by retrying, except timeouts and rate limits.
      retryable = res.status >= 500 || res.status === 408 || res.status === 429;
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      clearTimeout(timer);
    }
    const delay = RETRY_DELAYS_MS[attempt - 1];
    if (retryable && delay !== undefined) {
      console.warn(`${payload.eventId} attempt ${attempt} failed (${error}); retrying in ${delay / 1000}s`);
      await ctx.scheduler.runAfter(delay, internal.automation.deliverLoanEvent, {
        loanId,
        status,
        attempt: attempt + 1,
      });
      return;
    }
    console.error(`${payload.eventId} failed for good after ${attempt} attempt(s): ${error}`);
    await ctx.runMutation(internal.automation.recordEvent, {
      idempotencyKey: payload.eventId,
      loanId,
      kind: "loan_notification",
      status: "failed",
      detail: `${error} (after ${attempt} attempt${attempt > 1 ? "s" : ""})`,
    });
  },
});

// Idempotent write-back. Same key twice -> one record. A later "sent" upgrades an earlier "failed"
// (e.g. a manual re-run in n8n succeeded), but nothing downgrades a "sent".
export const recordEvent = internalMutation({
  args: {
    idempotencyKey: v.string(),
    loanId: v.string(),
    kind: eventKind,
    status: eventStatus,
    detail: v.optional(v.string()),
    day: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const loanId = ctx.db.normalizeId("loans", args.loanId);
    if (!loanId || !(await ctx.db.get(loanId))) return { result: "loan_not_found" as const };
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", args.idempotencyKey))
      .first();
    if (existing) {
      if (existing.status === "failed" && args.status === "sent") {
        await ctx.db.patch(existing._id, { status: "sent", detail: args.detail });
        return { result: "updated" as const, id: existing._id };
      }
      return { result: "duplicate" as const, id: existing._id };
    }
    const id = await ctx.db.insert("automationEvents", { ...args, loanId });
    return { result: "created" as const, id };
  },
});

const MAX_REMINDERS_PER_RUN = 100;
const MAX_LOANS_SCANNED = 1000;

// Approved loans past their end date that have not had a reminder today. Borrower first name,
// email, tool name and dates only.
export const overdueLoans = internalQuery({
  args: { today: v.string() },
  handler: async (ctx, { today }) => {
    const out = [];
    let scanned = 0;
    const loans = ctx.db
      .query("loans")
      .withIndex("by_status_end", (q) => q.eq("status", "approved").lt("endDate", today));
    for await (const loan of loans) {
      if (++scanned > MAX_LOANS_SCANNED || out.length >= MAX_REMINDERS_PER_RUN) break;
      const key = reminderKey(loan._id, today);
      const done = await ctx.db
        .query("automationEvents")
        .withIndex("by_key", (q) => q.eq("idempotencyKey", key))
        .first();
      if (done?.status === "sent") continue;
      const [borrower, tool] = await Promise.all([ctx.db.get(loan.borrowerId), ctx.db.get(loan.toolId)]);
      if (!borrower?.email) continue;
      out.push({
        loanId: loan._id,
        reminderKey: key,
        day: today,
        borrowerFirstName: borrower.name.split(" ")[0],
        borrowerEmail: borrower.email,
        toolName: tool?.name ?? "the tool",
        endDate: loan.endDate,
        daysOverdue: Math.round((Date.parse(today) - Date.parse(loan.endDate)) / 86_400_000),
      });
    }
    return out;
  },
});
