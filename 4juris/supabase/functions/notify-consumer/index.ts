// 4JURIS notify-consumer — Edge Function invoked by pg_cron every minute.
// Pops due messages from the pgmq 'notifications' queue, sends via provider,
// and writes the delivery trail back to notification_jobs (CEO plan F1).
// service_role lives here and only here (F2).
import { createClient } from "jsr:@supabase/supabase-js@2";

const MAX_ATTEMPTS = 5;
const STALENESS_HOURS = 24; // week-old reminders must never fire late

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);
const q = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { db: { schema: "pgmq_public" } },
);

async function sendSms(recipient: string, message: string) {
  const key = Deno.env.get("SEMAPHORE_API_KEY");
  if (!key) throw new Error("SEMAPHORE_API_KEY not configured");
  const res = await fetch("https://api.semaphore.co/api/v4/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      apikey: key,
      number: recipient,
      message,
      sendername: Deno.env.get("SEMAPHORE_SENDER_NAME") ?? "SEMAPHORE",
    }),
  });
  if (!res.ok) throw new Error(`Semaphore ${res.status}: ${await res.text()}`);
  const body = await res.json();
  return String(body?.[0]?.message_id ?? "");
}

async function sendEmail(recipient: string, subject: string, text: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) throw new Error("RESEND_API_KEY not configured");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      from: Deno.env.get("EMAIL_FROM") ?? "4JURIS <reminders@4juris.ph>",
      to: [recipient],
      subject,
      text,
    }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
  const body = await res.json();
  return String(body?.id ?? "");
}

Deno.serve(async () => {
  const { data: messages, error } = await q.rpc("read", {
    queue_name: "notifications",
    sleep_seconds: 120, // visibility window: retry cadence for failures
    n: 20,
  });
  if (error) return Response.json({ error: error.message }, { status: 500 });

  let processed = 0;
  for (const msg of messages ?? []) {
    const jobId = msg.message?.job_id as string | undefined;
    if (!jobId) { await q.rpc("archive", { queue_name: "notifications", message_id: msg.msg_id }); continue; }

    const { data: job } = await admin.from("notification_jobs").select("*").eq("id", jobId).single();
    if (!job || job.status === "sent" || job.status === "dead") {
      await q.rpc("archive", { queue_name: "notifications", message_id: msg.msg_id });
      continue;
    }

    const staleMs = Date.now() - new Date(job.scheduled_at).getTime();
    if (staleMs > STALENESS_HOURS * 3600_000) {
      await admin.from("notification_jobs").update({
        status: "dead", last_error: "stale: past staleness cutoff", updated_at: new Date().toISOString(),
      }).eq("id", jobId);
      await q.rpc("archive", { queue_name: "notifications", message_id: msg.msg_id });
      continue;
    }

    try {
      const p = job.payload as { message: string; subject?: string };
      const providerId = job.channel === "sms"
        ? await sendSms(job.recipient, p.message)
        : await sendEmail(job.recipient, p.subject ?? "4JURIS reminder", p.message);

      await admin.from("notification_jobs").update({
        status: "sent", attempts: job.attempts + 1,
        provider_message_id: providerId, last_error: null,
        updated_at: new Date().toISOString(),
      }).eq("id", jobId);
      await admin.from("metering_events").insert({
        firm_id: job.firm_id,
        kind: job.channel === "sms" ? "sms_sent" : "email_sent",
        quantity: 1, meta: { job_id: jobId },
      });
      await q.rpc("archive", { queue_name: "notifications", message_id: msg.msg_id });
      processed++;
    } catch (err) {
      const attempts = job.attempts + 1;
      const dead = attempts >= MAX_ATTEMPTS;
      await admin.from("notification_jobs").update({
        status: dead ? "dead" : "failed", attempts,
        last_error: String(err), updated_at: new Date().toISOString(),
      }).eq("id", jobId);
      if (dead) await q.rpc("archive", { queue_name: "notifications", message_id: msg.msg_id });
      // not dead: message stays in queue; visibility timeout re-delivers it
    }
  }
  return Response.json({ processed });
});
