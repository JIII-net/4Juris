// Today: first the next hearing (with its reminder trail inline — the signature),
// second the 7-day docket, third overdue to-dos. First-run = setup checklist.
import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { fmtDate, fmtDay } from "@/lib/dates";

export default async function Today() {
  const sb = await supabaseServer();
  const nowIso = new Date().toISOString();
  const weekIso = new Date(Date.now() + 7 * 86_400_000).toISOString();

  const { data: upcoming } = await sb.from("docket_events")
    .select("*, matters(title, case_number), notification_jobs(status, scheduled_at, channel)")
    .gte("due_at", nowIso).lte("due_at", weekIso)
    .is("completed_at", null).order("due_at", { ascending: true });

  const { data: overdue } = await sb.from("docket_events")
    .select("*, matters(title)").lt("due_at", nowIso)
    .is("completed_at", null).order("due_at", { ascending: true }).limit(5);

  const { count: matterCount } = await sb.from("matters").select("id", { count: "exact", head: true });

  if (!matterCount) {
    return (
      <div className="empty">
        <h1>Welcome to 4JURIS</h1>
        <p>Three steps and your docket takes care of itself:<br />
          1. Add your first case · 2. Add its next hearing · 3. Log your fees</p>
        <Link className="cta" href="/cases">Add your first case</Link>
      </div>
    );
  }

  const [next, ...rest] = upcoming ?? [];

  return (
    <main>
      <h2>Next hearing</h2>
      {next ? (
        <div className="card hero">
          <div className="when">{fmtDate(next.due_at)}</div>
          <div className="meta">{(next as any).matters?.title}
            {(next as any).matters?.case_number ? <> — <span className="mono">{(next as any).matters.case_number}</span></> : null}</div>
          {next.location ? <div className="meta">{next.location}</div> : null}
          <div className="trail">
            {((next as any).notification_jobs ?? []).length === 0
              ? "No reminders armed"
              : ((next as any).notification_jobs as any[]).map((j, i) => (
                  <span key={i}>
                    {i > 0 ? " · " : "Reminders: "}
                    <span className={j.status === "dead" || j.status === "failed" ? "bad" : j.status === "sent" ? "ok" : ""}>
                      {j.channel.toUpperCase()} {j.status === "pending" ? `on ${fmtDay(j.scheduled_at)}` : j.status}
                    </span>
                  </span>
                ))}
          </div>
        </div>
      ) : (
        <div className="card empty">No hearings in the next 7 days.
          <div><Link className="cta" href="/quick-add">Add a hearing</Link></div>
        </div>
      )}

      <h2>Next 7 days</h2>
      <div className="card">
        {rest.length === 0 ? <div className="empty">Nothing else this week.</div> :
          rest.map((e: any) => (
            <div className="row" key={e.id}>
              <div>
                <div className="t">{e.kind === "deadline" ? "Filing deadline — " : ""}{e.title}</div>
                <div className="s">{e.matters?.title}</div>
              </div>
              <div className="d">{fmtDate(e.due_at)}</div>
            </div>
          ))}
      </div>

      {overdue && overdue.length > 0 && (
        <>
          <h2>Overdue</h2>
          <div className="card">
            {overdue.map((e: any) => (
              <div className="row" key={e.id}>
                <div className="t">{e.title} <span className="s">({e.matters?.title})</span></div>
                <span className="badge overdue">overdue</span>
              </div>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
