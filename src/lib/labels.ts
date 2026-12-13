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

// Each category is a "line" on the departure board, with its own colour (readable on the dark board and on white).
export const CATEGORY_COLORS: Record<Category, string> = {
  power_tools: "#ff8d6b",
  hand_tools: "#ffb000",
  garden: "#5cc977",
  camping: "#5aa9f5",
  kitchen: "#b98cf5",
  cleaning: "#3cc7b8",
  other: "#9aa0a6",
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
