const scrub = (value) => String(value || "").replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi, "[database-uri]").replace(/Bearer\s+[^\s]+/gi, "Bearer [redacted]").replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[email]");

export function logRouteError(route, error) {
  console.error("Unexpected API error", {
    route,
    errorName: scrub(error?.name || "Error"),
    message: scrub(error?.message || "Unknown error").slice(0, 800),
    stack: scrub(error?.stack || "").slice(0, 4000),
  });
}
