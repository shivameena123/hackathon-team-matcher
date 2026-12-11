import { requestAICompletion } from "./aiExtractor.js";

const requiredKeys = ["AI_PROVIDER", "AI_API_KEY", "AI_MODEL"];

function configuredHost(value) {
  try { return new URL(value).host || "invalid URL"; } catch { return "invalid URL"; }
}

export async function runAICheck({ env = process.env, write = console.log, sendRequest = requestAICompletion } = {}) {
  for (const key of requiredKeys) write(`${key}: ${env[key]?.trim() ? "set" : "missing"}`);
  if (env.AI_BASE_URL?.trim()) write(`AI_BASE_URL host: ${configuredHost(env.AI_BASE_URL.trim())}`);
  else write("AI_BASE_URL host: api.openai.com (default)");

  const missing = requiredKeys.filter((key) => !env[key]?.trim());
  if (missing.length) {
    write(`Missing required variables: ${missing.join(", ")}`);
    return 1;
  }

  try {
    await sendRequest([
      { role: "system", content: "Reply with JSON only: {\"ok\":true}." },
      { role: "user", content: "Return the requested small JSON test response." },
    ], { timeoutMs: 15_000 });
    write("AI check: OK");
    return 0;
  } catch (error) {
    const categories = new Set(["invalid key", "wrong model or URL", "rate limit or no credit", "timeout", "network error", "unreadable answer"]);
    write(`AI check failed: ${categories.has(error?.category) ? error.category : "network error"}`);
    return 1;
  }
}
