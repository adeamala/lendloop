import type { Category, Condition, LoanStatus } from "../../convex/schema";

export const CATEGORY_LABELS: Record<Category, string> = {
  power_tools: "Power tools",
  hand_tools: "Hand tools",
  garden: "Garden",
  kitchen: "Kitchen",
  camping: "Camping",
  cleaning: "Cleaning",
  other: "Other",
};

export const CONDITION_LABELS: Record<Condition, string> = { new: "New", good: "Good", fair: "Fair", worn: "Worn" };

export const STATUS_LABELS: Record<LoanStatus, string> = {
  pending: "Waiting for answer",
  approved: "Approved",
  declined: "Declined",
  cancelled: "Cancelled",
  returned: "Returned",
};

export const AVAILABILITY_LABELS = { available: "Available", reserved: "Reserved", on_loan: "On loan" } as const;

export const categories = Object.keys(CATEGORY_LABELS) as Category[];
export const conditions = Object.keys(CONDITION_LABELS) as Condition[];
