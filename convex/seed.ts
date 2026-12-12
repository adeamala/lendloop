import { internalMutation } from "./_generated/server";
import { todayUtc } from "./lib/dates";

const daysFromToday = (n: number) => todayUtc(Date.now() + n * 86_400_000);

// Demo data for local development, including one overdue loan so the reminder workflow has work to do.
// Internal: run with `npx convex run seed:demo`. Never exposed to the browser.
export const demo = internalMutation({
  args: {},
  handler: async (ctx) => {
    const user = async (tokenIdentifier: string, name: string, email: string) => {
      const found = await ctx.db
        .query("users")
        .withIndex("by_token", (q) => q.eq("tokenIdentifier", tokenIdentifier))
        .unique();
      return found?._id ?? ctx.db.insert("users", { tokenIdentifier, name, email, role: "user", trustedLender: false });
    };
    const maya = await user("demo|maya", "Maya Gardener", "maya@lendloop.test");
    const tom = await user("demo|tom", "Tom Camper", "tom@lendloop.test");
    const tent = await ctx.db.insert("tools", {
      ownerId: tom,
      name: "Two-person tent",
      category: "camping",
      condition: "good",
      description: "Pitches in five minutes.",
    });
    await ctx.db.insert("tools", {
      ownerId: maya,
      name: "Hedge trimmer",
      category: "garden",
      condition: "fair",
      description: "",
    });
    const loanId = await ctx.db.insert("loans", {
      toolId: tent,
      borrowerId: maya,
      lenderId: tom,
      startDate: daysFromToday(-6),
      endDate: daysFromToday(-2),
      status: "approved",
      decidedAt: Date.now() - 7 * 86_400_000,
    });
    return { overdueLoanId: loanId };
  },
});
