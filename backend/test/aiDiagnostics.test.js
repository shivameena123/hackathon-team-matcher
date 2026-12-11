import test from "node:test";
import assert from "node:assert/strict";
import { runAICheck } from "../src/services/aiDiagnostics.js";

test("AI check reports missing variables and never calls the provider", async () => {
  const lines = [];
  let calls = 0;
  const code = await runAICheck({ env: { AI_PROVIDER: "openai", AI_API_KEY: "", AI_MODEL: "" }, write: (line) => lines.push(line), sendRequest: async () => { calls += 1; } });
  assert.equal(code, 1);
  assert.equal(calls, 0);
  assert.ok(lines.includes("Missing required variables: AI_API_KEY, AI_MODEL"));
  assert.ok(lines.includes("AI_API_KEY: missing"));
});

test("AI check prints only the base URL host and safe status categories", async () => {
  const secret = "never-print-this-provider-key";
  const lines = [];
  const code = await runAICheck({
    env: { AI_PROVIDER: "openai", AI_API_KEY: secret, AI_MODEL: "model-private", AI_BASE_URL: "https://provider.example.test/private/path?secret=hidden" },
    write: (line) => lines.push(line),
    sendRequest: async (_messages, options) => {
      assert.equal(options.timeoutMs, 15_000);
      const error = new Error("safe failure"); error.category = "invalid key"; throw error;
    },
  });
  assert.equal(code, 1);
  assert.ok(lines.includes("AI_API_KEY: set"));
  assert.ok(lines.includes("AI_BASE_URL host: provider.example.test"));
  assert.ok(lines.includes("AI check failed: invalid key"));
  assert.ok(!lines.join(" ").includes(secret));
  assert.ok(!lines.join(" ").includes("model-private"));
  assert.ok(!lines.join(" ").includes("/private/path"));
  assert.ok(!lines.join(" ").includes("hidden"));
});

test("AI check reports OK on an adapter success", async () => {
  const lines = [];
  const code = await runAICheck({ env: { AI_PROVIDER: "openai", AI_API_KEY: "secret", AI_MODEL: "model" }, write: (line) => lines.push(line), sendRequest: async () => ({ ok: true }) });
  assert.equal(code, 0);
  assert.ok(lines.includes("AI check: OK"));
});
