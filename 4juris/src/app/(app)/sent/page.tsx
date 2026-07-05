// Sent: failures first with the reason; if none, one calm line.
import { supabaseServer } from "@/lib/supabase/server";
import { fmtDate } from "@/lib/dates";

export default async function Sent() {
  const sb = await supabaseServer();
  const { data: jobs } = await sb.from("notification_jobs")
    .select("*, docket_events(title, matters(title))")
    .order("scheduled_at", { ascending: false }).limit(50);

  const failures = (jobs ?? []).filter((j) => j.status === "failed" || j.status === "dead");
  const others = (jobs ?? []).filter((j) => j.status !== "failed" && j.status !== "dead");

  return (
    <main>
      {failures.length > 0 && (
        <>
          <h2>Needs attention</h2>
          <div className="card">
            {failures.map((j: any) => (
              <div className="row" key={j.id}>
                <div>
                  <div className="t">{j.channel.toUpperCase()} to {j.recipient}</div>
                  <div className="s">{j.docket_events?.title} — {j.last_error}</div>
                </div>
                <span className="badge overdue">{j.status}</span>
              </div>
            ))}
          </div>
        </>
      )}
      <h2>Reminder trail</h2>
      <div className="card">
        {others.length === 0 && failures.length === 0
          ? <div className="empty">No reminders yet. They appear here the moment one is armed.</div>
          : failures.length === 0
            ? <div className="s" style={{ padding: "4px 2px 10px" }}>All reminders delivered.</div>
            : null}
        {others.map((j: any) => (
          <div className="row" key={j.id}>
            <div>
              <div className="t">{j.channel.toUpperCase()} — {j.docket_events?.title ?? "reminder"}</div>
              <div className="s">{j.docket_events?.matters?.title}</div>
            </div>
            <div className="d">{j.status === "pending" ? `scheduled ${fmtDate(j.scheduled_at)}` : j.status}</div>
          </div>
        ))}
      </div>
    </main>
  );
}
