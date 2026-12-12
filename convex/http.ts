import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { env, httpAction } from "./_generated/server";
import { isIsoDate, todayUtc } from "./lib/dates";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, verify } from "./lib/hmac";

// Endpoints for n8n. Every request must carry a valid HMAC signature (see lib/hmac.ts);
// there is no other way in, and nothing here is reachable with a user session.

const MAX_BODY_BYTES = 10_000;

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

const signed = (request: Request, body: string) =>
  verify(env.AUTOMATION_HMAC_SECRET, request.headers.get(TIMESTAMP_HEADER), request.headers.get(SIGNATURE_HEADER), body);

type EventInput = {
  idempotencyKey: string;
  loanId: string;
  kind: "loan_notification" | "overdue_reminder";
  status: "sent" | "failed";
  detail?: string;
  day?: string;
};

// Untrusted input, even when signed: check every field and that the key belongs to the loan.
function parseEvent(x: unknown): EventInput | { error: string } {
  if (typeof x !== "object" || x === null) return { error: "body must be a JSON object" };
  const o = x as Record<string, unknown>;
  const { idempotencyKey, loanId, kind, status, detail, day } = o;
  if (typeof loanId !== "string" || !/^[a-z0-9]{10,64}$/.test(loanId)) return { error: "invalid loanId" };
  if (kind !== "loan_notification" && kind !== "overdue_reminder") return { error: "invalid kind" };
  if (status !== "sent" && status !== "failed") return { error: "invalid status" };
  if (detail !== undefined && (typeof detail !== "string" || detail.length > 300)) return { error: "invalid detail" };
  if (typeof idempotencyKey !== "string") return { error: "invalid idempotencyKey" };
  if (kind === "overdue_reminder") {
    if (typeof day !== "string" || !isIsoDate(day)) return { error: "overdue_reminder needs a valid day" };
    if (idempotencyKey !== `overdue:${loanId}:${day}`) return { error: "idempotencyKey does not match loan/day" };
    return { idempotencyKey, loanId, kind, status, detail, day };
  }
  if (!new RegExp(`^loan:${loanId}:(pending|approved|declined|cancelled|returned)$`).test(idempotencyKey))
    return { error: "idempotencyKey does not match loan" };
  return { idempotencyKey, loanId, kind, status, detail };
}

const http = httpRouter();

http.route({
  path: "/automation/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    if (!(await signed(request, ""))) return json(401, { error: "invalid signature" });
    const today = todayUtc();
    const loans = await ctx.runQuery(internal.automation.overdueLoans, { today });
    return json(200, { today, loans });
  }),
});

http.route({
  path: "/automation/events",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await request.text();
    if (body.length > MAX_BODY_BYTES) return json(413, { error: "body too large" });
    if (!(await signed(request, body))) return json(401, { error: "invalid signature" });
    let input: unknown;
    try {
      input = JSON.parse(body);
    } catch {
      return json(400, { error: "invalid JSON" });
    }
    const event = parseEvent(input);
    if ("error" in event) return json(400, event);
    const r = await ctx.runMutation(internal.automation.recordEvent, event);
    if (r.result === "loan_not_found") return json(404, { error: "loan not found" });
    return json(200, r);
  }),
});

export default http;
