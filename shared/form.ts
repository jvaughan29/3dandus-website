import type { ZodError } from "zod";

/** First message per field, keyed by dotted path (e.g. "sizes.0.name"). */
export function fieldErrors(error: ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}
