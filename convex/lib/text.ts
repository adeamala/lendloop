import { ConvexError } from "convex/values";

// Trim and length-check free text at the trust boundary.
export function cleanText(value: string, field: string, min: number, max: number): string {
  const s = value.trim();
  if (s.length < min) throw new ConvexError(min === 1 ? `${field} is required.` : `${field} is too short.`);
  if (s.length > max) throw new ConvexError(`${field} must be at most ${max} characters.`);
  return s;
}
