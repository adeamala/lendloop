import { internalMutation } from "./_generated/server";
import { Id } from "./_generated/dataModel";
import { Category, Condition } from "./schema";
import { todayUtc } from "./lib/dates";

const DAY_MS = 86_400_000;
const daysFromToday = (n: number) => todayUtc(Date.now() + n * DAY_MS);

type DemoTool = [name: string, category: Category, condition: Condition, description: string];

const NEIGHBOURS: { key: string; name: string; trusted: boolean; tools: DemoTool[] }[] = [
  {
    key: "maya",
    name: "Maya Gardener",
    trusted: false,
    tools: [
      ["Hedge trimmer", "garden", "fair", ""],
      ["Lawn mower", "garden", "good", "Petrol, self-propelled. Bring it back with some fuel in it."],
      ["Wheelbarrow", "garden", "worn", "Squeaky wheel, still does the job."],
      ["Stand mixer", "kitchen", "good", "Comes with the dough hook and whisk."],
    ],
  },
  {
    key: "tom",
    name: "Tom Camper",
    trusted: false,
    tools: [
      ["Two-person tent", "camping", "good", "Pitches in five minutes."],
      ["Camping stove", "camping", "good", "Gas canister not included."],
      ["Cool box", "camping", "fair", "Keeps ice for about two days."],
    ],
  },
  {
    key: "priya",
    name: "Priya Builder",
    trusted: true,
    tools: [
      ["Cordless drill", "power_tools", "new", "Two batteries and a bit set."],
      ["Circular saw", "power_tools", "good", "Blade changed last month."],
      ["Ladder (3 m)", "other", "good", "Folding aluminium ladder."],
      ["Socket set", "hand_tools", "good", "Metric, 40 pieces."],
    ],
  },
  {
    key: "sam",
    name: "Sam Tidy",
    trusted: false,
    tools: [
      ["Pressure washer", "cleaning", "good", "Patio and car nozzles included."],
      ["Carpet cleaner", "cleaning", "fair", "Bring your own shampoo."],
      ["Hand saw", "hand_tools", "worn", ""],
      ["Pasta machine", "kitchen", "new", "Used twice."],
    ],
  },
];

// Demo data for local development and the hosted demo: four neighbours, tools in every category,
// and loans in each state the board shows (on loan, reserved, pending, and one overdue for the reminder workflow).
// Safe to run again: demo users and tools are matched by token and name, and loans are only added for new tools.
// Internal: run with `npx convex run seed:demo`. Never exposed to the browser.
export const demo = internalMutation({
  args: {},
  handler: async (ctx) => {
    const users: Record<string, Id<"users">> = {};
    const tools: Record<string, { id: Id<"tools">; ownerId: Id<"users">; created: boolean }> = {};

    for (const n of NEIGHBOURS) {
      const tokenIdentifier = `demo|${n.key}`;
      const found = await ctx.db
        .query("users")
        .withIndex("by_token", (q) => q.eq("tokenIdentifier", tokenIdentifier))
        .unique();
      const userId =
        found?._id ??
        (await ctx.db.insert("users", {
          tokenIdentifier,
          name: n.name,
          email: `${n.key}@lendloop.test`,
          role: "user",
          trustedLender: n.trusted,
        }));
      users[n.key] = userId;

      const owned = await ctx.db
        .query("tools")
        .withIndex("by_owner", (q) => q.eq("ownerId", userId))
        .collect();
      for (const [name, category, condition, description] of n.tools) {
        const existing = owned.find((t) => t.name === name);
        tools[name] = existing
          ? { id: existing._id, ownerId: userId, created: false }
          : {
              id: await ctx.db.insert("tools", { ownerId: userId, name, category, condition, description }),
              ownerId: userId,
              created: true,
            };
      }
    }

    const loan = async (tool: string, borrower: string, start: number, end: number, status: "approved" | "pending") => {
      const t = tools[tool];
      if (!t.created) return undefined;
      return ctx.db.insert("loans", {
        toolId: t.id,
        borrowerId: users[borrower],
        lenderId: t.ownerId,
        startDate: daysFromToday(start),
        endDate: daysFromToday(end),
        status,
        decidedAt: status === "approved" ? Date.now() + Math.min(start - 1, -1) * DAY_MS : undefined,
      });
    };

    const overdueLoanId = await loan("Two-person tent", "maya", -6, -2, "approved");
    await loan("Cordless drill", "sam", -1, 3, "approved"); // on loan
    await loan("Pressure washer", "tom", -3, 1, "approved"); // on loan, back tomorrow
    await loan("Lawn mower", "priya", 4, 6, "approved"); // reserved
    await loan("Camping stove", "sam", 7, 10, "approved"); // reserved
    await loan("Circular saw", "maya", 2, 3, "pending");

    return { overdueLoanId };
  },
});
