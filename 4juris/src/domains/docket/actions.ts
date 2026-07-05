"use server";
// Docket writes: create event + schedule reminders in one flow.
// Hearing reset is ONE action: move the date, re-arm reminders (design spec).
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { reminderTimes, reminderMessage, clientSmsMessage } from "@/domains/notify/schedule";
import { fmtDate } from "@/lib/dates";

async function ctx() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) throw new Error("Not signed in");
  const { data: profile } = await sb.from("profiles")
    .select("firm_id, full_name, firms(name)").eq("user_id", user.id).single();
  if (!profile) throw new Error("No profile");
  return { sb, user, firmId: profile.firm_id as string, firmName: (profile as any).firms?.name ?? "your law office" };
}

async function armReminders(sb: any, firmId: string, event: {
  id: string; kind: string; title: string; due_at: string; location: string | null;
}, matterTitle: string, lawyerEmail: string, lawyerPhone: string | null,
   client?: { phone: string | null; notify_by_sms: boolean } | null, firmName?: string) {
  const whenText = fmtDate(event.due_at);
  const jobs: any[] = [];
  for (const t of reminderTimes(new Date(event.due_at))) {
    const message = reminderMessage({ kind: event.kind, title: event.title, matter: matterTitle, whenText, location: event.location });
    jobs.push({ firm_id: firmId, event_id: event.id, channel: "email", recipient: lawyerEmail,
      payload: { subject: `4JURIS: ${event.title} — ${whenText}`, message }, scheduled_at: t.toISOString() });
    if (lawyerPhone) jobs.push({ firm_id: firmId, event_id: event.id, channel: "sms",
      recipient: lawyerPhone, payload: { message }, scheduled_at: t.toISOString() });
  }
  // Client hearing SMS (scope decision #4): lawyer-confirmed changes only,
  // per-client toggle, generic + firm name only.
  if (client?.notify_by_sms && client.phone && event.kind === "hearing") {
    jobs.push({ firm_id: firmId, event_id: event.id, channel: "sms", recipient: client.phone,
      payload: { message: clientSmsMessage({ firmName: firmName ?? "your law office", whenText, location: event.location }) },
      scheduled_at: new Date().toISOString() });
  }
  if (jobs.length) {
    const { error } = await sb.from("notification_jobs").insert(jobs);
    if (error) throw new Error(`Reminders not armed: ${error.message}`);
  }
}

export async function createDocketEvent(form: FormData) {
  const { sb, user, firmId, firmName } = await ctx();
  const matterId = String(form.get("matter_id"));
  const dueRaw = String(form.get("due_at") ?? "");
  const unscheduled = !dueRaw;
  const event = {
    firm_id: firmId, matter_id: matterId,
    kind: String(form.get("kind")), title: String(form.get("title")),
    due_at: unscheduled ? null : new Date(dueRaw).toISOString(),
    unscheduled, location: String(form.get("location") ?? "") || null,
  };
  const { data: created, error } = await sb.from("docket_events").insert(event).select().single();
  if (error) throw new Error(error.message);

  if (created.due_at) {
    const { data: matter } = await sb.from("matters")
      .select("title, clients(phone, notify_by_sms)").eq("id", matterId).single();
    await armReminders(sb, firmId, created, matter?.title ?? "", user.email!, null,
      (matter as any)?.clients ?? null, firmName);
  }
  await sb.from("audit_log").insert({ firm_id: firmId, actor: user.id, action: "create",
    entity: "docket_events", entity_id: created.id });
  revalidatePath("/today");
}

export async function resetHearing(form: FormData) {
  const { sb, user, firmId, firmName } = await ctx();
  const eventId = String(form.get("event_id"));
  const newDue = String(form.get("new_due_at") ?? ""); // empty = sine die
  const { data: prev } = await sb.from("docket_events")
    .select("*, matters(title, clients(phone, notify_by_sms))").eq("id", eventId).single();
  if (!prev) throw new Error("Event not found");

  // Cancel pending reminders for the old date (delete pending jobs is allowed —
  // jobs are operational state, not ledger).
  await sb.from("notification_jobs").delete().eq("event_id", eventId).eq("status", "pending");

  const patch = newDue
    ? { due_at: new Date(newDue).toISOString(), unscheduled: false }
    : { due_at: null, unscheduled: true }; // postponed sine die: first-class state
  const { data: updated, error } = await sb.from("docket_events")
    .update(patch).eq("id", eventId).select().single();
  if (error) throw new Error(error.message);

  if (updated.due_at) {
    await armReminders(sb, firmId, updated, (prev as any).matters?.title ?? "",
      user.email!, null, (prev as any).matters?.clients ?? null, firmName);
  }
  await sb.from("audit_log").insert({ firm_id: firmId, actor: user.id, action: "reset",
    entity: "docket_events", entity_id: eventId, meta: { from: prev.due_at, to: updated.due_at } });
  revalidatePath("/today");
}
