/// <reference types="vitest/importMeta" />
import { convexTest } from "convex-test";
import { beforeEach, describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { signedHeaders } from "./lib/hmac";
import schema from "./schema";

// Every Convex module, including _generated, so convex-test can load functions by path.
const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts", "!./**/*.d.ts"]);

const SECRET = "test-secret-0123456789";
process.env.AUTOMATION_HMAC_SECRET = SECRET;

const DAY = 86_400_000;
const day = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);

const ALICE = { tokenIdentifier: "clerk|alice", name: "Alice Lender", email: "alice@example.com" };
const BOB = { tokenIdentifier: "clerk|bob", name: "Bob Borrower", email: "bob@example.com" };
const ADMIN = { tokenIdentifier: "clerk|admin", name: "Ada Admin", email: "admin@example.com" };
const PAGE = { paginationOpts: { numItems: 20, cursor: null } };
const DRILL = { name: "Cordless drill", category: "power_tools" as const, condition: "good" as const, description: "18V" };

async function setup() {
  const t = convexTest(schema, modules);
  const alice = t.withIdentity(ALICE);
  const bob = t.withIdentity(BOB);
  const admin = t.withIdentity(ADMIN);
  for (const u of [alice, bob, admin]) await u.mutation(api.users.store, {});
  await t.mutation(internal.users.grantAdmin, { email: ADMIN.email });
  const toolId = await alice.mutation(api.tools.create, DRILL);
  return { t, alice, bob, admin, toolId };
}

let s: Awaited<ReturnType<typeof setup>>;
beforeEach(async () => {
  s = await setup();
});

describe("listings", () => {
  test("public list exposes name and category only", async () => {
    const res = await s.t.query(api.tools.listPublic, PAGE);
    expect(res.page).toEqual([{ _id: s.toolId, name: "Cordless drill", category: "power_tools" }]);
  });

  test("signed-in list requires auth and shows availability", async () => {
    await expect(s.t.query(api.tools.list, PAGE)).rejects.toThrow(/sign in/);
    const res = await s.bob.query(api.tools.list, PAGE);
    expect(res.page[0]).toMatchObject({ ownerName: "Alice Lender", availability: "available", isMine: false });
    expect(res.page[0].backBy).toBeUndefined();
    expect(res.page[0]).not.toHaveProperty("ownerId");
  });

  test("validates input", async () => {
    await expect(s.alice.mutation(api.tools.create, { ...DRILL, name: "  " })).rejects.toThrow(/required/);
    await expect(s.alice.mutation(api.tools.create, { ...DRILL, description: "x".repeat(501) })).rejects.toThrow(
      /at most 500/,
    );
  });

  test("only the owner edits; owner or admin removes", async () => {
    await expect(s.bob.mutation(api.tools.update, { toolId: s.toolId, ...DRILL })).rejects.toThrow(/your own/);
    await expect(s.admin.mutation(api.tools.update, { toolId: s.toolId, ...DRILL })).rejects.toThrow(/your own/);
    await expect(s.bob.mutation(api.tools.remove, { toolId: s.toolId })).rejects.toThrow(/your own/);
    await s.admin.mutation(api.tools.remove, { toolId: s.toolId });
    expect((await s.t.query(api.tools.listPublic, PAGE)).page).toHaveLength(0);
  });
});

describe("loans", () => {
  test("full flow: request, approve, return", async () => {
    const loanId = await s.bob.mutation(api.loans.request, { toolId: s.toolId, startDate: day(0), endDate: day(2) });
    expect((await s.alice.query(api.loans.incoming, PAGE)).page[0]).toMatchObject({ status: "pending" });
    await expect(s.bob.mutation(api.loans.decide, { loanId, decision: "approve" })).rejects.toThrow(/not found/);
    await s.alice.mutation(api.loans.decide, { loanId, decision: "approve" });
    expect((await s.bob.query(api.tools.list, PAGE)).page[0]).toMatchObject({ availability: "on_loan", backBy: day(2) });
    await expect(s.bob.mutation(api.loans.markReturned, { loanId })).rejects.toThrow(/not found/);
    await s.alice.mutation(api.loans.markReturned, { loanId });
    expect((await s.bob.query(api.loans.myRequests, PAGE)).page[0].status).toBe("returned");
  });

  test("rules: own tool, bad dates, overlaps, duplicates", async () => {
    const req = (who: typeof s.bob, startDate: string, endDate: string) =>
      who.mutation(api.loans.request, { toolId: s.toolId, startDate, endDate });
    await expect(req(s.alice, day(1), day(2))).rejects.toThrow(/your own/);
    await expect(req(s.bob, day(-1), day(2))).rejects.toThrow(/past/);
    await expect(req(s.bob, day(3), day(2))).rejects.toThrow(/on or after/);
    await expect(req(s.bob, day(0), day(40))).rejects.toThrow(/at most 30/);
    await expect(req(s.bob, "2026-02-30", day(2))).rejects.toThrow(/valid/);
    const loanId = await req(s.bob, day(1), day(3));
    await expect(req(s.bob, day(5), day(6))).rejects.toThrow(/already have a pending/);
    await s.alice.mutation(api.loans.decide, { loanId, decision: "approve" });
    await expect(req(s.admin, day(2), day(4))).rejects.toThrow(/already lent out/);
    await expect(s.alice.mutation(api.tools.remove, { toolId: s.toolId })).rejects.toThrow(/approved loan/);
  });

  test("only the borrower cancels, only while pending", async () => {
    const loanId = await s.bob.mutation(api.loans.request, { toolId: s.toolId, startDate: day(1), endDate: day(1) });
    await expect(s.alice.mutation(api.loans.cancel, { loanId })).rejects.toThrow(/not found/);
    await s.bob.mutation(api.loans.cancel, { loanId });
    await expect(s.bob.mutation(api.loans.cancel, { loanId })).rejects.toThrow(/Only pending/);
  });
});

describe("admin", () => {
  test("admin-only functions reject normal users", async () => {
    await expect(s.bob.query(api.loans.adminList, PAGE)).rejects.toThrow(/Only admins/);
    await expect(s.bob.query(api.users.adminList, PAGE)).rejects.toThrow(/Only admins/);
    const aliceId = (await s.alice.query(api.users.me, {}))!._id;
    await expect(s.bob.mutation(api.users.setTrustedLender, { userId: aliceId, trusted: true })).rejects.toThrow(
      /Only admins/,
    );
    await s.admin.mutation(api.users.setTrustedLender, { userId: aliceId, trusted: true });
    expect((await s.bob.query(api.tools.list, PAGE)).page[0].ownerTrusted).toBe(true);
  });

  test("new users are never admins", async () => {
    expect((await s.bob.query(api.users.me, {}))!.role).toBe("user");
  });
});

describe("automation endpoints", () => {
  const post = async (body: string, headers?: Record<string, string>) =>
    s.t.fetch("/automation/events", {
      method: "POST",
      headers: { "content-type": "application/json", ...(headers ?? (await signedHeaders(SECRET, body))) },
      body,
    });

  async function overdueLoan(): Promise<Id<"loans">> {
    const me = await s.bob.query(api.users.me, {});
    const tool = (await s.t.query(api.tools.listPublic, PAGE)).page[0];
    return s.t.run(async (ctx) => {
      const t = (await ctx.db.get(tool._id))!;
      return ctx.db.insert("loans", {
        toolId: t._id,
        borrowerId: me!._id,
        lenderId: t.ownerId,
        startDate: day(-5),
        endDate: day(-2),
        status: "approved",
      });
    });
  }

  test("rejects unsigned, tampered and stale requests", async () => {
    const loanId = await overdueLoan();
    const body = JSON.stringify({
      idempotencyKey: `loan:${loanId}:approved`,
      loanId,
      kind: "loan_notification",
      status: "sent",
    });
    expect((await post(body, {})).status).toBe(401);
    const good = await signedHeaders(SECRET, body);
    expect((await post(body.replace("sent", "failed"), good)).status).toBe(401);
    expect((await post(body, await signedHeaders("wrong-secret", body))).status).toBe(401);
    expect((await post(body, await signedHeaders(SECRET, body, Date.now() - 10 * 60_000))).status).toBe(401);
    expect((await post(body)).status).toBe(200);
  });

  test("write-back is idempotent and validated", async () => {
    const loanId = await overdueLoan();
    const event = { idempotencyKey: `loan:${loanId}:approved`, loanId, kind: "loan_notification", status: "failed" };
    expect(await (await post(JSON.stringify(event))).json()).toMatchObject({ result: "created" });
    expect(await (await post(JSON.stringify(event))).json()).toMatchObject({ result: "duplicate" });
    expect(await (await post(JSON.stringify({ ...event, status: "sent" }))).json()).toMatchObject({ result: "updated" });
    expect(await (await post(JSON.stringify(event))).json()).toMatchObject({ result: "duplicate" });
    const rows = await s.t.run((ctx) => ctx.db.query("automationEvents").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("sent");
    const view = await s.bob.query(api.loans.myRequests, PAGE);
    expect(view.page[0].activity).toMatchObject([{ kind: "loan_notification", event: "approved", status: "sent" }]);
    expect((await post(JSON.stringify({ ...event, idempotencyKey: "loan:someoneelse:approved" }))).status).toBe(400);
    expect((await post(JSON.stringify({ ...event, kind: "drop_tables" }))).status).toBe(400);
    expect((await post("not json")).status).toBe(400);
  });

  test("overdue endpoint lists each loan once per day", async () => {
    const loanId = await overdueLoan();
    const get = async () =>
      (await s.t.fetch("/automation/overdue-loans", { headers: await signedHeaders(SECRET, "") })).json();
    expect((await s.t.fetch("/automation/overdue-loans")).status).toBe(401);
    const first = await get();
    expect(first.loans).toEqual([
      expect.objectContaining({ loanId, borrowerFirstName: "Bob", borrowerEmail: "bob@example.com", daysOverdue: 2 }),
    ]);
    const { reminderKey, day: today } = first.loans[0];
    const ack = { idempotencyKey: reminderKey, loanId, kind: "overdue_reminder", status: "sent", day: today };
    expect((await post(JSON.stringify(ack))).status).toBe(200);
    expect((await get()).loans).toEqual([]);
    // The loan view shows the automation activity (bonus).
    const view = await s.bob.query(api.loans.myRequests, PAGE);
    expect(view.page[0]).toMatchObject({ overdue: true, activity: [{ kind: "overdue_reminder", status: "sent" }] });
  });
});

describe("demo seed", () => {
  test("covers each board state and is safe to run twice", async () => {
    await s.t.mutation(internal.seed.demo, {});
    const again = await s.t.mutation(internal.seed.demo, {});
    expect(again.overdueLoanId).toBeUndefined();
    const { page } = await s.bob.query(api.tools.list, { paginationOpts: { numItems: 50, cursor: null } });
    expect(page).toHaveLength(16); // 15 demo tools + Alice's drill
    expect(new Set(page.map((t) => t.availability))).toEqual(new Set(["available", "on_loan", "reserved"]));
    expect(await s.t.run((ctx) => ctx.db.query("loans").collect())).toHaveLength(6);
  });
});
