import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { Problem, type User } from "./workflow";
const g = globalThis as typeof globalThis & { key?: string };
const key =
  process.env.SESSION_SECRET || (g.key ??= randomBytes(32).toString("hex"));
const users: User[] = [
  { id: "creator", role: "Creator" },
  { id: "reviewer", role: "Reviewer" },
];
export const demo =
  !process.env.CREATOR_PASSWORD &&
  !process.env.REVIEWER_PASSWORD &&
  !process.env.VERCEL &&
  !process.env.DATABASE_URL;
const sign = (s: string) => createHmac("sha256", key).update(s).digest("hex");
const equal = (a: string, b: string) =>
  timingSafeEqual(Buffer.from(sign(a)), Buffer.from(sign(b)));
export async function login(id: string, password: string) {
  const u = users.find((x) => x.id === id);
  const {
    CREATOR_PASSWORD,
    REVIEWER_PASSWORD,
    SHARED_DEMO_PASSWORD: shared,
    SESSION_SECRET: s,
  } = process.env;
  // Opt in only for an isolated assessment with sample data.
  const c = shared || CREATOR_PASSWORD;
  const r = shared || REVIEWER_PASSWORD;
  if (!demo && (!c || !r || (!shared && c === r) || !s || s.length < 32))
    throw new Problem(
      503,
      "CONFIG",
      "Check the role passwords and session secret.",
    );
  if (!u || (!demo && !equal(password, (id === "creator" ? c : r)!)))
    throw new Problem(401, "LOGIN", "Check account and password.");
  const data = u.id + "." + (Date.now() + 28800000);
  (await cookies()).set("flow", data + "." + sign(data), {
    httpOnly: true,
    sameSite: "strict",
    secure: !!process.env.VERCEL || process.env.SECURE_COOKIE === "true",
    maxAge: 28800,
    path: "/",
  });
  return u;
}
export async function session() {
  const [id, expires, signature] = (
    (await cookies()).get("flow")?.value || ""
  ).split(".");
  return (
    users.find(
      (u) =>
        u.id === id &&
        Number(expires) > Date.now() &&
        equal(signature || "", sign(id + "." + expires)),
    ) ?? null
  );
}
