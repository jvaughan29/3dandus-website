import { Hono } from "hono";
import { z } from "zod";
import { createAdminApp } from "./admin";
import { handleCheckout } from "./checkout";
import { escapeHtml, sendEmail } from "./email";
import type { Env } from "./env";
import { getFeed } from "./instagram";
import { handleMedia } from "./media";
import { pickupRoutes } from "./pickup";
import { createSubscribeRoutes } from "./subscribe";
import { sweepMedia } from "./sweep";
import { handleStripeWebhook } from "./webhook";

const app = new Hono<{ Bindings: Env }>().basePath("/api");

app.get("/health", (c) => c.json({ ok: true }));

app.route("/admin", createAdminApp());

app.post("/checkout", handleCheckout);
app.route("/pickup", pickupRoutes);
app.route("/subscribe", createSubscribeRoutes());
app.post("/stripe-webhook", handleStripeWebhook);

const contactSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(200),
  message: z.string().trim().min(1).max(5000),
  // Honeypot: real users leave this empty.
  website: z.string().optional(),
});

app.post("/contact", async (c) => {
  const parsed = contactSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Please fill in your name, a valid email and a message." }, 400);

  const { name, email, message, website } = parsed.data;
  if (website) return c.json({ ok: true }); // bot: pretend success

  try {
    await sendEmail(c.env, {
      to: c.env.OWNER_EMAIL,
      replyTo: email,
      subject: `Website enquiry from ${name}`,
      text: `From: ${name} <${email}>\n\n${message}`,
      html: `<p><strong>${escapeHtml(name)}</strong> &lt;${escapeHtml(email)}&gt;</p><p>${escapeHtml(message).replace(/\n/g, "<br>")}</p>`,
    });
  } catch (err) {
    console.error("Contact email failed", err);
    return c.json({ error: "Could not send your message. Please try again later." }, 502);
  }
  return c.json({ ok: true });
});

app.get("/instagram", async (c) => {
  const result = await getFeed({ env: c.env, waitUntil: (p) => c.executionCtx.waitUntil(p) });
  if ("error" in result) return c.json({ error: "Instagram feed unavailable" }, 502);
  c.header("Cache-Control", "public, max-age=300");
  return c.json({ posts: result.posts });
});

app.notFound((c) => c.json({ error: "Not found" }, 404));

const root = new Hono<{ Bindings: Env }>();
root.get("/media/*", handleMedia);
root.route("/", app);

export default {
  fetch: root.fetch,
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(
      sweepMedia(env).then(
        (result) => console.log("Media sweep", result),
        (err) => console.error("Media sweep failed", err),
      ),
    );
  },
} satisfies ExportedHandler<Env>;
