"use server";
// Ledger writes: append-only; corrections are reversing rows (CEO plan G2).
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { pesosToCentavos } from "@/lib/money";

async function ctx() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) throw new Error("Not signed in");
  const { data: profile } = await sb.from("profiles").select("firm_id").eq("user_id", user.id).single();
  if (!profile) throw new Error("No profile");
  return { sb, user, firmId: profile.firm_id as string };
}

export async function addFeeEntry(form: FormData) {
  const { sb, user, firmId } = await ctx();
  const amount = pesosToCentavos(String(form.get("amount")));
  const { data, error } = await sb.from("fee_entries").insert({
    firm_id: firmId,
    matter_id: String(form.get("matter_id")),
    kind: String(form.get("kind")),
    description: String(form.get("description")),
    amount_centavos: amount.toString(),
  }).select().single();
  if (error) throw new Error(error.message);
  await sb.from("audit_log").insert({ firm_id: firmId, actor: user.id, action: "create",
    entity: "fee_entries", entity_id: data.id });
  revalidatePath("/money");
}

export async function reverseFeeEntry(form: FormData) {
  const { sb, user, firmId } = await ctx();
  const id = String(form.get("entry_id"));
  const { data: orig, error: e1 } = await sb.from("fee_entries").select("*").eq("id", id).single();
  if (e1 || !orig) throw new Error("Entry not found");
  const { data, error } = await sb.from("fee_entries").insert({
    firm_id: firmId, matter_id: orig.matter_id, kind: orig.kind,
    description: `Reversal: ${orig.description}`,
    amount_centavos: (-BigInt(orig.amount_centavos)).toString(),
    reverses_entry_id: orig.id,
  }).select().single();
  if (error) throw new Error(error.message);
  await sb.from("audit_log").insert({ firm_id: firmId, actor: user.id, action: "reverse",
    entity: "fee_entries", entity_id: data.id, meta: { reverses: id } });
  revalidatePath("/money");
}
