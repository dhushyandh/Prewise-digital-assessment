// Run against an isolated local Folio server. Creates three sample requests.
import assert from "node:assert/strict";

const base = "http://localhost:3000/api/";
async function call(cookie, path, method, body, expected) {
  const response = await fetch(base + path, {
    method,
    redirect: "error",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  assert.equal(response.status, expected, method + " " + path + " returned " + response.status);
  if (expected >= 400) {
    assert.ok(data.error.code && data.error.message);
  }
  return { data, cookie: response.headers.get("set-cookie")?.split(";")[0] };
}

async function login(id) {
  const result = await call("", "session", "POST", { id, password: "" }, 200);
  assert.ok(result.cookie);
  return result.cookie;
}

const { data: session } = await call("", "session", "GET", undefined, 200);
assert.ok(session.demo && session.storage === "In memory", "Use local passwordless memory mode");
await call("", "requests", "GET", undefined, 401);
const creator = await login("creator");
const reviewer = await login("reviewer");
const draft = { title: "Test monitor", description: "Check responsive layouts" };
const create = (cookie, body, code) => call(cookie, "requests", "POST", body, code);
const list = async (cookie) => (await call(cookie, "requests", "GET", undefined, 200)).data;
await create(reviewer, draft, 403);
await create(creator, { ...draft, title: "  " }, 422);
await create(creator, { ...draft, status: "Approved" }, 422);
await call(reviewer, "extract", "POST", { notes: "Test" }, 403);
await call(creator, "extract", "POST", { notes: " " }, 422);

for (const decision of ["Approve", "Reject", "Cancel"]) {
  const { data: item } = await create(creator, draft, 201);
  const change = (who, action, code) =>
    call(who, "requests/" + item.id, "PATCH", { action }, code);
  assert.equal(item.status, "Draft");
  assert.ok(!(await list(reviewer)).some(row => row.id === item.id));
  await change(creator, "Submit", 200);
  await change(creator, "Submit", 409);
  await change(creator, "Approve", 403);
  assert.ok((await list(reviewer)).some(row => row.id === item.id && row.status === "Submitted"));
  await change(decision === "Cancel" ? creator : reviewer, decision, 200);
  await change(reviewer, "Reject", 409);
  if (decision === "Approve") await change(creator, "Cancel", 409);
  const saved = (await list(creator)).find(row => row.id === item.id);
  const outcome = { Approve: "Approved", Reject: "Rejected", Cancel: "Cancelled" }[decision];
  assert.equal(saved.status, outcome);
  assert.deepEqual(saved.history.map(entry => entry.status), ["Draft", "Submitted", outcome]);
  console.log("Passed:", outcome);
}
