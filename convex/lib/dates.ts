import { ConvexError } from "convex/values";

// Loan dates are calendar days ("YYYY-MM-DD") in UTC. String comparison orders them correctly.
export const MAX_LOAN_DAYS = 30;
const DAY_MS = 86_400_000;

export const todayUtc = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

export function isIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

export function assertLoanDates(startDate: string, endDate: string, today: string) {
  if (!isIsoDate(startDate) || !isIsoDate(endDate)) throw new ConvexError("Dates must be valid (YYYY-MM-DD).");
  if (startDate < today) throw new ConvexError("The start date can't be in the past.");
  if (endDate < startDate) throw new ConvexError("The end date must be on or after the start date.");
  if (daysBetween(startDate, endDate) + 1 > MAX_LOAN_DAYS)
    throw new ConvexError(`A loan can last at most ${MAX_LOAN_DAYS} days.`);
}

// Two inclusive date ranges overlap when each starts before the other ends.
export const overlaps = (a: { startDate: string; endDate: string }, b: { startDate: string; endDate: string }) =>
  a.startDate <= b.endDate && b.startDate <= a.endDate;
