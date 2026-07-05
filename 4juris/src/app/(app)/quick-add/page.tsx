// Quick add: two tabs (Hearing / Fee), under ten seconds, smart defaults.
import { supabaseServer } from "@/lib/supabase/server";
import QuickAdd from "@/components/QuickAdd";

export default async function QuickAddPage() {
  const sb = await supabaseServer();
  const { data: matters } = await sb.from("matters")
    .select("id, title").order("created_at", { ascending: false });
  return <QuickAdd matters={matters ?? []} />;
}
