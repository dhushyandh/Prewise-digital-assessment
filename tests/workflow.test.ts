import test from "node:test";
import assert from "node:assert/strict";
import {
  actions,
  create,
  transition,
  visible,
  type User,
  type Status,
} from "../lib/workflow";
import { extract } from "../lib/extract";
const c: User = { role: "Creator", id: "c" },
  r: User = { role: "Reviewer", id: "r" };
const fields = { title: "  Monitor ", description: "Second screen" };
const item = create(c, fields);
test("draft validation and authorship", () => {
  assert.equal(item.status, "Draft");
  assert.equal(item.title, "Monitor");
  assert.equal(item.createdBy, c.id);
  for (const bad of [
    { title: " " },
    { description: "" },
    { title: "x".repeat(121) },
    { status: "Approved" },
    { createdBy: "x" },
  ])
    assert.throws(() => create(c, { ...fields, ...bad }));
  assert.throws(() => create(r, fields), { status: 403 });
});
test("ownership, visibility and immutable history", () => {
  assert.equal(visible(r, item), false);
  const s = transition(c, item, "Submit");
  assert.equal(visible(r, s), true);
  assert.equal(item.history.length, 1);
  assert.equal(s.history.length, 2);
  assert.throws(() => transition({ ...c, id: "other" }, s, "Cancel"), {
    status: 403,
  });
  assert.throws(() => transition({ ...r, id: c.id }, s, "Approve"), {
    status: 403,
  });
});
for (const status of [
  "Draft",
  "Submitted",
  "Approved",
  "Rejected",
  "Cancelled",
] as Status[])
  for (const user of [c, r])
    for (const action of actions.options) {
      test([status, user.role, action].join(" "), () => {
        const owner = action === "Submit" || action === "Cancel";
        const next =
          action === "Cancel" && !["Approved", "Cancelled"].includes(status)
            ? "Cancelled"
            : action === "Submit" && status === "Draft"
              ? "Submitted"
              : status === "Submitted" && action === "Approve"
                ? "Approved"
                : status === "Submitted" && action === "Reject"
                  ? "Rejected"
                  : null;
        const apply = () => transition(user, { ...item, status }, action);
        if (owner !== (user === c)) assert.throws(apply, { status: 403 });
        else if (next) assert.equal(apply().status, next);
        else assert.throws(apply, { status: 409 });
      });
    }
test("AI accepts only validated fields", async (t) => {
  const env = process.env;
  process.env = { ...env, GEMINI_API_KEY: "" };
  process.env.OPENAI_API_KEY = "fake";
  let content = JSON.stringify(fields);
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ choices: [{ message: { content } }] }),
  );
  try {
    assert.equal((await extract("notes")).title, "Monitor");
    content = "{}";
    await assert.rejects(extract("notes"), { status: 502 });
  } finally {
    process.env = env;
  }
});
test("Gateway uses strict JSON and never accepts a model-supplied status", async (t) => {
  const original = process.env;
  process.env = {
    ...original,
    GEMINI_API_KEY: "",
    OPENAI_API_KEY: "",
    AI_GATEWAY_API_KEY: "mock",
  };
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "https://ai-gateway.vercel.sh/v1/chat/completions");
    const body = JSON.parse(String(init.body));
    assert.equal(body.response_format.json_schema.strict, true);
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({ ...fields, status: "Approved" }),
          },
        },
      ],
    });
  });
  try {
    await assert.rejects(extract("test"), { status: 502 });
  } finally {
    process.env = original;
  }
});
test("Provider throttling returns a usable error", async (t) => {
  const original = process.env;
  process.env = { ...original, GEMINI_API_KEY: "", OPENAI_API_KEY: "fake" };
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 429 }),
  );
  try {
    await assert.rejects(extract("notes"), { status: 429, code: "AI_LIMIT" });
  } finally {
    process.env = original;
  }
});
test("Gemini requests only the two permitted fields and validates the response", async (t) => {
  const original = process.env;
  process.env = { ...original, GEMINI_API_KEY: "test" };
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.match(url, /generativelanguage.googleapis.com/);
    const body = JSON.parse(String(init.body));
    assert.deepEqual(body.generationConfig.responseJsonSchema.required, [
      "title",
      "description",
    ]);
    return Response.json({
      candidates: [{ content: { parts: [{ text: JSON.stringify(fields) }] } }],
    });
  });
  try {
    assert.equal((await extract("test")).title, "Monitor");
  } finally {
    process.env = original;
  }
});
test("review delivery preserves ownership and both status events", () => {
  const d = create(c, fields);
  assert.equal(visible(r, d), false);
  const sent = transition(c, d, "Submit");
  assert.deepEqual(
    sent.history.map((h) => h.status),
    ["Draft", "Submitted"],
  );
  assert.equal(visible(r, sent), true);
  for (const action of ["Approve", "Reject"] as const) {
    const decided = transition(r, sent, action);
    assert.equal(visible(c, decided), true);
    assert.equal(decided.history.at(-1)?.by, r.id);
  }
});
