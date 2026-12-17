import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { z } from "zod";
import { login, session, demo } from "../../../lib/session";
import {
  draft,
  create,
  actions,
  available,
  requireCreator,
  transition,
  Problem,
} from "../../../lib/workflow";
import { list, insert, change } from "../../../lib/store";
import { extract, aiProvider } from "../../../lib/extract";
type Context = { params: Promise<{ path: string[] }> };
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
async function handle(req: NextRequest, ctx: Context) {
  try {
    const parts = (await ctx.params).path;
    const path = parts.join("/");
    const method = req.method;
    const origin = req.headers.get("origin");
    let body: unknown;
    if (method !== "GET") {
      if (origin && new URL(origin).host !== req.headers.get("host"))
        throw new Problem(403, "ORIGIN", "Cross-site request blocked.");
      if (method !== "DELETE") {
        if (!req.headers.get("content-type")?.startsWith("application/json"))
          throw new Problem(415, "CONTENT_TYPE", "JSON required.");
        const raw = await req.text();
        if (raw.length > 20000)
          throw new Problem(413, "SIZE", "Payload too large.");
        try {
          body = JSON.parse(raw);
        } catch {
          throw new Problem(400, "JSON", "Invalid JSON.");
        }
      }
    }
    const user = await session();
    if (path === "session") {
      if (method === "GET")
        return reply({
          user,
          demo,
          ai: aiProvider(),
          storage: process.env.DATABASE_URL ? "PostgreSQL" : "In memory",
        });
      if (method === "DELETE") {
        (await cookies()).delete("flow");
        return reply({ user: null });
      }
      if (method === "POST") {
        const b = z
          .strictObject({
            id: z.enum(["creator", "reviewer"]),
            password: z.string().max(256),
          })
          .parse(body);
        return reply({ user: await login(b.id, b.password) });
      }
    }
    if (!user) throw new Problem(401, "UNAUTHORIZED", "Sign in to continue.");
    if (path === "requests/submit" && method === "POST") {
      requireCreator(user);
      const item = create(user, draft.parse(body));
      // Record both history entries in one write. Never accept client-supplied status.
      return reply(await insert(transition(user, item, "Submit")), 201);
    }
    if (path === "requests") {
      if (method === "GET")
        return reply(
          (await list(user)).map((r) => ({
            ...r,
            actions: available(user, r),
          })),
        );
      if (method === "POST") {
        requireCreator(user);
        return reply(await insert(create(user, draft.parse(body))), 201);
      }
    }
    if (method === "POST" && path === "extract") {
      requireCreator(user);
      return reply(
        await extract(
          z
            .strictObject({ notes: z.string().trim().min(1).max(4000) })
            .parse(body).notes,
        ),
      );
    }
    if (method === "PATCH" && parts.length === 2 && parts[0] === "requests") {
      return reply(
        await change(
          user,
          z.uuid().parse(parts[1]),
          z.strictObject({ action: actions }).parse(body).action,
        ),
      );
    }
    throw new Problem(404, "NOT_FOUND", "Unknown endpoint.");
  } catch (e) {
    if (e instanceof Problem)
      return reply({ error: { code: e.code, message: e.message } }, e.status);
    if (e instanceof z.ZodError)
      return reply(
        {
          error: {
            code: "VALIDATION",
            message: "Check the required fields.",
            issues: e.issues,
          },
        },
        422,
      );
    return reply(
      {
        error: {
          code: "SERVER",
          message: "Request failed. Check server configuration.",
        },
      },
      500,
    );
  }
}
export { handle as GET, handle as POST, handle as DELETE, handle as PATCH };
