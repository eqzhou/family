import type { ChildStarSummary } from "../types/api";

type Balance = Pick<ChildStarSummary, "total_earned" | "total_spent" | "today_earned" | "available_stars">;

export const emptyBalance: Balance = {
  total_earned: 0, total_spent: 0, today_earned: 0, available_stars: 0,
};

// Earnings and redemptions are cumulative. Ignore older snapshots arriving out of order.
export function reconcileBalance(previous: Balance, incoming: Balance): Balance {
  if (incoming.total_earned < previous.total_earned || incoming.total_spent < previous.total_spent) {
    return previous;
  }
  return incoming;
}
