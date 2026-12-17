import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import postgres from "postgres";
import { create, type User } from "../lib/workflow";
import { list, insert, change } from "../lib/store";
async function verify() {
  if (!process.env.DATABASE_URL)
    throw Error("Use a disposable PostgreSQL database");
  const db = postgres(process.env.DATABASE_URL, { prepare: false });
  const c: User = { id: crypto.randomUUID(), role: "Creator" },
    r: User = { id: crypto.randomUUID(), role: "Reviewer" };
  const item = create(c, {
    title: "Testing persistence",
    description: "Storage integration test",
  });
  await db.unsafe(readFileSync("schema.sql", "utf8"));
  await insert(item);
  try {
    assert.deepEqual((await list(c))[0], item);
    await change(c, item.id, "Submit");
    const results = await Promise.allSettled([
      change(r, item.id, "Approve"),
      change(r, item.id, "Reject"),
    ]);
    assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
    assert.ok(
      results.some((x) => x.status === "rejected" && x.reason.status === 409),
    );
    const [record] =
      await db`select payload from flow_requests where id=${item.id}`;
    assert.equal(record.payload.history.length, 3);
    console.log(
      "PostgreSQL smoke passed. Separate connection verified persistence and row locking.",
    );
  } finally {
    await db`delete from flow_requests where id=${item.id}`;
    await db.end();
  }
}
verify()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e.code || e.message);
    process.exit(1);
  });
