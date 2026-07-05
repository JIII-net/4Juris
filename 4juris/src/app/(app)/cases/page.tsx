import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";

export default async function Cases() {
  const sb = await supabaseServer();
  const { data: matters } = await sb.from("matters")
    .select("*, clients(name)").order("created_at", { ascending: false });
  return (
    <main>
      <h2>Cases</h2>
      <div className="card">
        {(matters ?? []).length === 0
          ? <div className="empty">No cases yet.<div><Link className="cta" href="/quick-add">Add your first case</Link></div></div>
          : (matters ?? []).map((m: any) => (
            <Link key={m.id} href={`/cases/${m.id}`} style={{ textDecoration: "none", display: "block" }}>
              <div className="row">
                <div>
                  <div className="t">{m.title}</div>
                  <div className="s">{m.clients?.name ?? "No client"}{m.court ? ` · ${m.court}` : ""}</div>
                </div>
                {m.case_number ? <div className="d mono">{m.case_number}</div> : null}
              </div>
            </Link>
          ))}
      </div>
    </main>
  );
}
