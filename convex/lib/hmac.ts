// HMAC-SHA256 over `${timestamp}.${rawBody}`, hex encoded, sent as `X-LendLoop-Signature: sha256=<hex>`
// with `X-LendLoop-Timestamp: <unix seconds>`. The same scheme is used in both directions
// (Convex -> n8n and n8n -> Convex). Web Crypto only, so it runs in the default Convex runtime.

export const SIGNATURE_HEADER = "x-lendloop-signature";
export const TIMESTAMP_HEADER = "x-lendloop-timestamp";
// Requests older or newer than this are rejected, which limits replays.
export const MAX_SKEW_SECONDS = 300;

const enc = new TextEncoder();

const key = (secret: string, usage: "sign" | "verify") =>
  crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [usage]);

const toHex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

function fromHex(hex: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[0-9a-f]{64}$/.test(hex)) return null;
  return new Uint8Array(hex.match(/../g)!.map((h) => parseInt(h, 16)));
}

export async function sign(secret: string, timestamp: string, body: string): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", await key(secret, "sign"), enc.encode(`${timestamp}.${body}`));
  return `sha256=${toHex(sig)}`;
}

export async function signedHeaders(secret: string, body: string, nowMs = Date.now()) {
  const timestamp = String(Math.floor(nowMs / 1000));
  return { [TIMESTAMP_HEADER]: timestamp, [SIGNATURE_HEADER]: await sign(secret, timestamp, body) };
}

// crypto.subtle.verify compares in constant time.
export async function verify(
  secret: string,
  timestamp: string | null,
  signature: string | null,
  body: string,
  nowMs = Date.now(),
): Promise<boolean> {
  if (!timestamp || !signature || !/^\d{1,12}$/.test(timestamp)) return false;
  if (Math.abs(nowMs / 1000 - Number(timestamp)) > MAX_SKEW_SECONDS) return false;
  const bytes = signature.startsWith("sha256=") ? fromHex(signature.slice(7)) : null;
  if (!bytes) return false;
  return crypto.subtle.verify("HMAC", await key(secret, "verify"), bytes, enc.encode(`${timestamp}.${body}`));
}
