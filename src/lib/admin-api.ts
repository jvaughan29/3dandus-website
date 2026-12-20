export class AdminApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public fields: Record<string, string> = {},
    public code?: string,
  ) {
    super(message);
  }
}

export async function adminFetch<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/admin${path}`, {
      method: init.method ?? "GET",
      headers: init.body === undefined ? undefined : { "content-type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      credentials: "same-origin",
    });
  } catch {
    throw new AdminApiError(0, "Couldn't reach the server. Check your connection and try again.");
  }
  if (res.ok) return (await res.json()) as T;
  let body: { error?: string; fields?: Record<string, string>; code?: string } = {};
  try {
    body = await res.json();
  } catch {
    /* not JSON */
  }
  throw new AdminApiError(res.status, body.error || res.statusText || "Something went wrong.", body.fields, body.code);
}
