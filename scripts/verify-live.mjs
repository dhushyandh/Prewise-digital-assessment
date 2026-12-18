// Run against a built app with both passwords and an initialized database.
// Emit an empty invalidation only. No user records are read or modified.
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";
import postgres from "postgres";
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3280"],
  { stdio: "ignore" },
);
const base = "http://127.0.0.1:3280/api/";
const db = postgres(process.env.DATABASE_URL, { prepare: false, max: 1 });
const abort = new AbortController();
const timeout = setTimeout(() => abort.abort(), 22000);
try {
  for (let i = 0; i < 40; i++) {
    try {
      if ((await fetch(base + "session")).ok) break;
    } catch {}
    await wait(250);
  }
  assert.equal((await fetch(base + "events")).status, 401);
  const feeds = await Promise.all(
    ["creator", "reviewer"].map(async (id) => {
      const login = await fetch(base + "session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          password: process.env.SHARED_DEMO_PASSWORD || process.env[id.toUpperCase() + "_PASSWORD"],
        }),
      });
      assert.equal(login.status, 200);
      const stream = await fetch(base + "events", {
        headers: { cookie: login.headers.get("set-cookie").split(";")[0] },
        signal: abort.signal,
      });
      assert.equal(stream.status, 200);
      const reader = stream.body
        .pipeThrough(new TextDecoderStream())
        .getReader();
      async function sync() {
        let data = "";
        while (!data.includes("data: sync")) {
          const part = await reader.read();
          assert.ok(!part.done, "Connection closed before notification");
          data += part.value;
        }
      }
      await sync();
      return sync;
    }),
  );
  await db`select pg_notify('folio_requests','all')`;
  await Promise.all(feeds.map((read) => read()));
  console.log("Live smoke passed for Creator and Reviewer");
} finally {
  clearTimeout(timeout);
  abort.abort();
  server.kill();
  await db.end({ timeout: 1 });
}
