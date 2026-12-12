import { defineApp } from "convex/server";
import { v } from "convex/values";

// Declared env vars are validated at deploy time: a deploy without them fails fast.
const app = defineApp({
  env: {
    CLERK_JWT_ISSUER_DOMAIN: v.string(),
    // Shared secret for HMAC-signing traffic between Convex and n8n (both directions).
    AUTOMATION_HMAC_SECRET: v.string(),
    // n8n webhook that receives loan events. Optional so the app still runs without n8n.
    N8N_LOAN_EVENT_WEBHOOK_URL: v.optional(v.string()),
  },
});

export default app;
