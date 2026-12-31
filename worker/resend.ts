import type { EmailDraftStatus, ResendSubscriber } from "../shared/newsletter";
import type { Env } from "./env";

const RESEND_API = "https://api.resend.com";

export class ResendApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const isMarketingConfigured = (env: Pick<Env, "RESEND_API_KEY" | "RESEND_SEGMENT_ID">) =>
  Boolean(env.RESEND_API_KEY?.trim() && env.RESEND_SEGMENT_ID?.trim());

export const marketingFrom = (env: Pick<Env, "MARKETING_EMAIL_FROM" | "EMAIL_FROM">) =>
  env.MARKETING_EMAIL_FROM?.trim() || env.EMAIL_FROM;

async function resendRequest<T>(
  env: Pick<Env, "RESEND_API_KEY">,
  path: string,
  init: { method?: string; body?: unknown } = {},
  fetchImpl: typeof fetch = fetch,
): Promise<T> {
  const res = await fetchImpl(`${RESEND_API}${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });

  if (!res.ok) {
    let message = `Resend responded ${res.status}`;
    try {
      const err = (await res.json()) as { message?: string; error?: string };
      if (err.message || err.error) message = err.message ?? err.error ?? message;
    } catch {
      const text = await res.text().catch(() => "");
      if (text) message = `${message}: ${text}`;
    }
    throw new ResendApiError(res.status, message);
  }

  if (res.status === 204) return {} as T;
  return (await res.json()) as T;
}

export async function subscribeContact(
  env: Pick<Env, "RESEND_API_KEY" | "RESEND_SEGMENT_ID">,
  rawEmail: string,
  source: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ id: string; email: string; simulated?: boolean }> {
  const email = rawEmail.trim().toLowerCase();
  if (!isMarketingConfigured(env)) {
    console.log(`[subscribe not sent: RESEND_API_KEY or RESEND_SEGMENT_ID empty] email=${email} source=${source}`);
    return { id: "local", email, simulated: true };
  }
  const segmentId = env.RESEND_SEGMENT_ID!.trim();

  try {
    const created = await resendRequest<{ id?: string }>(
      env,
      "/contacts",
      {
        method: "POST",
        body: {
          email,
          unsubscribed: false,
          segments: [{ id: segmentId }],
        },
      },
      fetchImpl,
    );
    return { id: created.id ?? email, email };
  } catch (err) {
    // If Resend rejects an existing contact with 409/422, re-subscribe it and ensure segment membership.
    if (err instanceof ResendApiError && (err.status === 409 || err.status === 422)) {
      const updated = await resendRequest<{ id?: string }>(
        env,
        `/contacts/${encodeURIComponent(email)}`,
        { method: "PATCH", body: { unsubscribed: false } },
        fetchImpl,
      );
      await resendRequest(
        env,
        `/contacts/${encodeURIComponent(email)}/segments/${encodeURIComponent(segmentId)}`,
        { method: "POST" },
        fetchImpl,
      ).catch((segErr) => {
        if (!(segErr instanceof ResendApiError && (segErr.status === 409 || segErr.status === 422))) throw segErr;
      });
      return { id: updated.id ?? email, email };
    }
    throw err;
  }
}

interface ResendContactRow {
  id: string;
  email: string;
  unsubscribed?: boolean;
  created_at?: string | null;
}

interface ResendListResponse<T> {
  data?: T[];
  has_more?: boolean;
}

export async function listAllSegmentContacts(
  env: Pick<Env, "RESEND_API_KEY" | "RESEND_SEGMENT_ID">,
  fetchImpl: typeof fetch = fetch,
  maxPages = 15,
): Promise<{ subscribers: ResendSubscriber[]; truncated: boolean }> {
  const segmentId = env.RESEND_SEGMENT_ID!.trim();
  const subscribers: ResendSubscriber[] = [];
  let after: string | undefined;
  let truncated = false;

  for (let page = 0; page < maxPages; page++) {
    const params = new URLSearchParams({ segment_id: segmentId, limit: "100" });
    if (after) params.set("after", after);
    const res = await resendRequest<ResendListResponse<ResendContactRow>>(env, `/contacts?${params.toString()}`, {}, fetchImpl);
    const rows = res.data ?? [];
    for (const row of rows) {
      subscribers.push({
        id: row.id,
        email: row.email,
        unsubscribed: Boolean(row.unsubscribed),
        createdAt: row.created_at ?? null,
      });
    }
    if (!res.has_more || rows.length === 0) break;
    after = rows[rows.length - 1].id;
    if (page === maxPages - 1) truncated = true;
  }

  return { subscribers, truncated };
}

export async function setContactUnsubscribed(
  env: Pick<Env, "RESEND_API_KEY">,
  idOrEmail: string,
  unsubscribed: boolean,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  await resendRequest(
    env,
    `/contacts/${encodeURIComponent(idOrEmail)}`,
    { method: "PATCH", body: { unsubscribed } },
    fetchImpl,
  );
}

export async function deleteContact(
  env: Pick<Env, "RESEND_API_KEY">,
  idOrEmail: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  await resendRequest(env, `/contacts/${encodeURIComponent(idOrEmail)}`, { method: "DELETE" }, fetchImpl);
}

export interface CreateBroadcastInput {
  name: string;
  subject: string;
  html: string;
  text: string;
  from: string;
  replyTo?: string;
}

export async function createBroadcast(
  env: Pick<Env, "RESEND_API_KEY" | "RESEND_SEGMENT_ID">,
  input: CreateBroadcastInput,
  fetchImpl: typeof fetch = fetch,
): Promise<{ id: string }> {
  const res = await resendRequest<{ id: string }>(
    env,
    "/broadcasts",
    {
      method: "POST",
      body: {
        segment_id: env.RESEND_SEGMENT_ID!.trim(),
        name: input.name,
        from: input.from,
        ...(input.replyTo ? { reply_to: input.replyTo } : {}),
        subject: input.subject,
        html: input.html,
        text: input.text,
      },
    },
    fetchImpl,
  );
  return { id: res.id };
}

export async function sendBroadcast(
  env: Pick<Env, "RESEND_API_KEY">,
  broadcastId: string,
  scheduledAt?: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ id: string; status?: string }> {
  return resendRequest<{ id: string; status?: string }>(
    env,
    `/broadcasts/${encodeURIComponent(broadcastId)}/send`,
    {
      method: "POST",
      body: scheduledAt ? { scheduled_at: scheduledAt } : {},
    },
    fetchImpl,
  );
}

export async function cancelBroadcast(
  env: Pick<Env, "RESEND_API_KEY">,
  broadcastId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  await resendRequest(env, `/broadcasts/${encodeURIComponent(broadcastId)}/cancel`, { method: "POST" }, fetchImpl);
}

export async function deleteBroadcast(
  env: Pick<Env, "RESEND_API_KEY">,
  broadcastId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  await resendRequest(env, `/broadcasts/${encodeURIComponent(broadcastId)}`, { method: "DELETE" }, fetchImpl);
}

export interface ResendBroadcastStatus {
  id: string;
  status: EmailDraftStatus;
  scheduledAt: string | null;
  sentAt: string | null;
}

const VALID_STATUSES = new Set<EmailDraftStatus>(["draft", "scheduled", "queued", "sent", "canceled"]);

export async function getBroadcast(
  env: Pick<Env, "RESEND_API_KEY">,
  broadcastId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ResendBroadcastStatus> {
  const res = await resendRequest<{
    id: string;
    status?: string;
    scheduled_at?: string | null;
    sent_at?: string | null;
  }>(env, `/broadcasts/${encodeURIComponent(broadcastId)}`, {}, fetchImpl);
  const status = VALID_STATUSES.has(res.status as EmailDraftStatus) ? (res.status as EmailDraftStatus) : "queued";
  return {
    id: res.id,
    status,
    scheduledAt: res.scheduled_at ?? null,
    sentAt: res.sent_at ?? null,
  };
}
