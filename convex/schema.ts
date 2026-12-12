import { defineSchema, defineTable } from "convex/server";
import { Infer, v } from "convex/values";

export const category = v.union(
  v.literal("power_tools"),
  v.literal("hand_tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("cleaning"),
  v.literal("other"),
);
export const condition = v.union(v.literal("new"), v.literal("good"), v.literal("fair"), v.literal("worn"));
export const loanStatus = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("returned"),
);

export type Category = Infer<typeof category>;
export type Condition = Infer<typeof condition>;
export type LoanStatus = Infer<typeof loanStatus>;

export default defineSchema({
  users: defineTable({
    // Clerk identity, from the verified JWT. Never taken from client input.
    tokenIdentifier: v.string(),
    name: v.string(),
    email: v.optional(v.string()),
    role: v.union(v.literal("admin"), v.literal("user")),
    trustedLender: v.boolean(),
  })
    .index("by_token", ["tokenIdentifier"])
    .index("by_email", ["email"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category,
    condition,
    description: v.string(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_category", ["category"]),

  loans: defineTable({
    toolId: v.id("tools"),
    borrowerId: v.id("users"),
    // Denormalised from the tool so "incoming requests" is one indexed read.
    lenderId: v.id("users"),
    // Calendar dates, "YYYY-MM-DD", interpreted in UTC.
    startDate: v.string(),
    endDate: v.string(),
    status: loanStatus,
    decidedAt: v.optional(v.number()),
    returnedAt: v.optional(v.number()),
  })
    .index("by_tool_status", ["toolId", "status"])
    .index("by_borrower", ["borrowerId"])
    .index("by_lender", ["lenderId"])
    .index("by_status_end", ["status", "endDate"]),

  // What the automations did, written back by n8n (or by Convex when delivery fails).
  automationEvents: defineTable({
    // Unique per logical event, so retries never create duplicates.
    idempotencyKey: v.string(),
    loanId: v.id("loans"),
    kind: v.union(v.literal("loan_notification"), v.literal("overdue_reminder")),
    status: v.union(v.literal("sent"), v.literal("failed")),
    detail: v.optional(v.string()),
    // Day of an overdue reminder ("YYYY-MM-DD"), so a loan gets at most one per day.
    day: v.optional(v.string()),
  })
    .index("by_key", ["idempotencyKey"])
    .index("by_loan", ["loanId"]),
});
