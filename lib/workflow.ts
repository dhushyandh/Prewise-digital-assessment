import { z } from "zod";
export const draft = z.strictObject({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(3000),
});
export const actions = z.enum(["Submit", "Approve", "Reject", "Cancel"]);
export type Action = z.infer<typeof actions>;
export type Role = "Creator" | "Reviewer";
export type Status =
  "Draft" | "Submitted" | "Approved" | "Rejected" | "Cancelled";
export type User = { id: string; role: Role };
export type Item = z.infer<typeof draft> & {
  id: string;
  status: Status;
  createdBy: string;
  updated: string;
  history: { status: Status; by: string; at: string }[];
};
export class Problem extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export function requireCreator(user: User) {
  if (user.role !== "Creator")
    throw new Problem(403, "FORBIDDEN", "Only creators can draft requests.");
}
export function create(user: User, data: z.infer<typeof draft>): Item {
  requireCreator(user);
  const updated = new Date().toISOString();
  return {
    ...draft.parse(data),
    id: crypto.randomUUID(),
    createdBy: user.id,
    status: "Draft",
    updated,
    history: [{ status: "Draft", by: user.id, at: updated }],
  };
}
export function visible(u: User, r: Item) {
  return u.role === "Creator"
    ? u.id === r.createdBy
    : r.history.some((h) => h.status === "Submitted");
}
const rules: Record<Action, { role: Role; from: Status[]; to: Status }> = {
  Submit: { role: "Creator", from: ["Draft"], to: "Submitted" },
  Approve: { role: "Reviewer", from: ["Submitted"], to: "Approved" },
  Reject: { role: "Reviewer", from: ["Submitted"], to: "Rejected" },
  Cancel: {
    role: "Creator",
    from: ["Draft", "Submitted", "Rejected"],
    to: "Cancelled",
  },
};
export function transition(user: User, item: Item, action: Action): Item {
  const rule = rules[action];
  if (
    user.role !== rule.role ||
    (user.role === "Creator" && item.createdBy !== user.id) ||
    (user.role === "Reviewer" && item.createdBy === user.id)
  )
    throw new Problem(
      403,
      "FORBIDDEN",
      "You cannot perform this action on this request.",
    );
  if (!rule.from.includes(item.status))
    throw new Problem(
      409,
      "INVALID_TRANSITION",
      action +
        " is unavailable for a " +
        item.status.toLowerCase() +
        " request.",
    );
  const updated = new Date().toISOString();
  return {
    ...item,
    status: rule.to,
    updated,
    history: [...item.history, { status: rule.to, by: user.id, at: updated }],
  };
}
export function available(user: User, item: Item) {
  return actions.options.filter((action) => {
    try {
      transition(user, item, action);
      return true;
    } catch (e) {
      if (e instanceof Problem) return false;
      throw e;
    }
  });
}
