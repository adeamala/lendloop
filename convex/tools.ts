import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { currentUser } from "./lib/auth";
import { todayUtc } from "./lib/dates";
import { setStatus } from "./lib/loanEvents";
import { cleanText } from "./lib/text";
import { category, condition } from "./schema";

const fields = { name: v.string(), category, condition, description: v.string() };

function cleanFields(f: { name: string; description: string }) {
  return { name: cleanText(f.name, "Name", 1, 80), description: cleanText(f.description, "Description", 0, 500) };
}

// "on_loan" when an approved loan has started and not been returned (backBy is its end date);
// "reserved" when one is approved for later.
async function availability(ctx: QueryCtx, toolId: Id<"tools">, today: string) {
  const approved = await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "approved"))
    .collect();
  const current = approved.find((l) => l.startDate <= today);
  if (current) return { availability: "on_loan" as const, backBy: current.endDate };
  return { availability: approved.length ? ("reserved" as const) : ("available" as const), backBy: undefined };
}

// Public landing page: name and category only. No owner details leave the server for anonymous users.
export const listPublic = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const result = await ctx.db.query("tools").order("desc").paginate(paginationOpts);
    return { ...result, page: result.page.map((t) => ({ _id: t._id, name: t.name, category: t.category })) };
  },
});

export const list = query({
  args: { category: v.optional(category), paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const me = await currentUser(ctx);
    const today = todayUtc();
    const q = args.category
      ? ctx.db.query("tools").withIndex("by_category", (q) => q.eq("category", args.category!))
      : ctx.db.query("tools");
    const result = await q.order("desc").paginate(args.paginationOpts);
    const page = await Promise.all(
      result.page.map(async (t) => {
        const owner = await ctx.db.get(t.ownerId);
        return {
          ...publicTool(t),
          // Signed-in users see who lends it (display name only, never email).
          ownerName: owner?.name ?? "Unknown",
          ownerTrusted: owner?.trustedLender ?? false,
          isMine: t.ownerId === me._id,
          ...(await availability(ctx, t._id, today)),
        };
      }),
    );
    return { ...result, page };
  },
});

export const mine = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const me = await currentUser(ctx);
    const today = todayUtc();
    const result = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", me._id))
      .order("desc")
      .paginate(paginationOpts);
    const page = await Promise.all(
      result.page.map(async (t) => ({ ...publicTool(t), ...(await availability(ctx, t._id, today)) })),
    );
    return { ...result, page };
  },
});

const publicTool = (t: Doc<"tools">) => ({
  _id: t._id,
  _creationTime: t._creationTime,
  name: t.name,
  category: t.category,
  condition: t.condition,
  description: t.description,
});

export const create = mutation({
  args: fields,
  handler: async (ctx, args) => {
    const me = await currentUser(ctx);
    return ctx.db.insert("tools", { ...args, ...cleanFields(args), ownerId: me._id });
  },
});

// Owners only. Admins moderate by removing, not by editing other people's listings.
export const update = mutation({
  args: { toolId: v.id("tools"), ...fields },
  handler: async (ctx, { toolId, ...args }) => {
    const me = await currentUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw new ConvexError("Listing not found.");
    if (tool.ownerId !== me._id) throw new ConvexError("You can only edit your own listings.");
    await ctx.db.patch(toolId, { ...args, ...cleanFields(args) });
  },
});

// Owner, or an admin. Pending requests are declined; a tool that is currently lent out can't be removed.
export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const me = await currentUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw new ConvexError("Listing not found.");
    if (tool.ownerId !== me._id && me.role !== "admin")
      throw new ConvexError("You can only remove your own listings.");
    const approved = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "approved"))
      .first();
    if (approved) throw new ConvexError("This tool has an approved loan. Mark it returned before removing it.");
    const pending = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "pending"))
      .collect();
    for (const loan of pending) await setStatus(ctx, loan, "declined");
    await ctx.db.delete(toolId);
  },
});
