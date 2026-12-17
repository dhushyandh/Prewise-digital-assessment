import { extract, aiProvider } from "../lib/extract";
import assert from "node:assert/strict";
// Explicit smoke test using synthetic notes. Never called by the web client.
async function verify() {
  if (!aiProvider()) {
    console.log("AI smoke skipped, no server credentials");
    return;
  }
  const result = await extract(
    "Please provide a laptop with 16 GB RAM for local development.",
  );
  assert.match(result.title + " " + result.description, /16\s*GB/i);
  console.log("AI smoke passed", aiProvider(), result.title);
}
verify().catch((e) => {
  console.error("AI smoke failed", e.code ?? "invalid result");
  process.exitCode = 1;
});
