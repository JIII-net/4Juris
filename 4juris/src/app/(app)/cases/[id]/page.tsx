// Case detail hierarchy: next event → status/parties → money summary → history.
import { supabaseServer } from "@/lib/supabase/server";
import { fmtDate } from "@/lib/dates";
import { formatPeso } from "@/lib/money";
import { resetHearing } from "@/domains/docket/actions";

export default async function CaseDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await supabaseServer();
  const { data: m } = await sb.from("matters")
    .select("*, clients(name, phone)").eq("id", id).single();
  if (!m) return <main className="empty">Case not found.</main>;

  const { data: events } = await sb.from("docket_events")
    .select("*").eq("matter_id", id).is("completed_at", null)
    .order("due_at", { ascending: true, nullsFirst: false });
  const { data: fees } = await sb.from("fee_entries")
    .select("*").eq("matter_id", id).order("created_at", { ascending: false }).limit(20);

  const next = (events ?? []).find((e) => e.due_at && new Date(e.due_at) > new Date());
  const unbilled = (fees ?? []).filter((f) => !f.invoice_id)
    .reduce((s, f) => s + BigInt(f.amount_centavos), 0n);

  return (
    <main>
      <h1>{m.title}</h1>
      <div className="firm">{m.case_number ? <span className="mono">{m.case_number} · </span> : null}
        {m.court ?? ""} {m.adverse_party ? `· vs ${m.adverse_party}` : ""}</div>

      <h2>Next</h2>
      <div className="card">
        {next ? (
          <>
            <div className="row">
              <div><div className="t">{next.title}</div><div className="s">{next.location}</div></div>
              <div className="d">{fmtDate(next.due_at)}</div>
            </div>
            <form action={resetHearing} style={{ display: "flex", gap: 8, alignItems: "end", marginTop: 8 }}>
              <input type="hidden" name="event_id" value={next.id} />
              <div style={{ flex: 1 }}>
                <label htmlFor="new_due_at">Reset hearing (leave blank for sine die)</label>
                <input id="new_due_at" name="new_due_at" type="datetime-local" style={{ marginBottom: 0 }} />
              </div>
              <button className="primary" type="submit">Reset</button>
            </form>
          </>
        ) : (events ?? []).some((e) => e.unscheduled) ? (
          <div className="row"><div className="t">Unscheduled — awaiting new setting</div>
            <span className="badge unscheduled">sine die</span></div>
        ) : (
          <div className="empty">No upcoming events for this case.</div>
        )}
      </div>

      <h2>Money — unbilled {formatPeso(unbilled)}</h2>
      <div className="card">
        {(fees ?? []).length === 0 ? <div className="empty">No fee entries yet.</div> :
          (fees ?? []).map((f: any) => (
            <div className="row" key={f.id}>
              <div><div className="t">{f.description}</div><div className="s">{f.kind} · {f.entry_date}</div></div>
              <div className="d mono">{formatPeso(BigInt(f.amount_centavos))}</div>
            </div>
          ))}
      </div>

      <h2>Docket</h2>
      <div className="card">
        {(events ?? []).map((e: any) => (
          <div className="row" key={e.id}>
            <div className="t">{e.title}</div>
            <div className="d">{e.due_at ? fmtDate(e.due_at) : <span className="badge unscheduled">sine die</span>}</div>
          </div>
        ))}
      </div>
    </main>
  );
}
