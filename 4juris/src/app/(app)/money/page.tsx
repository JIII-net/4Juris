// Money: total owed + over-60 in red first, then buckets, then per-case rows.
import { supabaseServer } from "@/lib/supabase/server";
import { formatPeso } from "@/lib/money";

export default async function Money() {
  const sb = await supabaseServer();
  const { data: aging } = await sb.from("v_firm_aging").select("*").maybeSingle();
  const { data: unbilled } = await sb.from("v_unbilled").select("*, matters(title)");
  const { data: open } = await sb.from("v_invoice_balances")
    .select("*, matters(title)").gt("balance_centavos", 0)
    .order("days_overdue", { ascending: false });

  const totalUnbilled = (unbilled ?? []).reduce((s: bigint, r: any) => s + BigInt(r.unbilled_centavos), 0n);

  return (
    <main>
      <h2>Owed to you</h2>
      <div className="card">
        <div className="money-total mono">{formatPeso(BigInt(aging?.total_owed ?? 0))}</div>
        {BigInt(aging?.d60_plus ?? 0) > 0n && (
          <div className="money-late">{formatPeso(BigInt(aging!.d60_plus))} is over 60 days old</div>
        )}
        <div className="buckets">
          <div className="bucket"><div className="l">Current</div><div className="v mono">{formatPeso(BigInt(aging?.current_bucket ?? 0))}</div></div>
          <div className="bucket"><div className="l">1–30 days</div><div className="v mono">{formatPeso(BigInt(aging?.d30 ?? 0))}</div></div>
          <div className="bucket"><div className="l">31–60 days</div><div className="v mono">{formatPeso(BigInt(aging?.d60 ?? 0))}</div></div>
          <div className="bucket"><div className="l">Over 60</div><div className="v mono money-late">{formatPeso(BigInt(aging?.d60_plus ?? 0))}</div></div>
        </div>
      </div>

      <h2>Unbilled work — {formatPeso(totalUnbilled)}</h2>
      <div className="card">
        {(unbilled ?? []).length === 0 ? <div className="empty">Everything is billed. Well kept.</div> :
          (unbilled ?? []).map((r: any) => (
            <div className="row" key={r.matter_id}>
              <div className="t">{r.matters?.title}</div>
              <div className="d mono">{formatPeso(BigInt(r.unbilled_centavos))}</div>
            </div>
          ))}
      </div>

      <h2>Open invoices</h2>
      <div className="card">
        {(open ?? []).length === 0 ? <div className="empty">No open invoices.</div> :
          (open ?? []).map((i: any) => (
            <div className="row" key={i.id}>
              <div>
                <div className="t">{i.matters?.title} <span className="s mono">#{i.number}</span></div>
                <div className="s">{i.days_overdue > 0 ? `${i.days_overdue} days overdue` : "current"}</div>
              </div>
              <div className="d mono">{formatPeso(BigInt(i.balance_centavos))}</div>
            </div>
          ))}
      </div>
    </main>
  );
}
