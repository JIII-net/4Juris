import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import Nav from "@/components/Nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await sb.from("profiles")
    .select("full_name, firms(name)").eq("user_id", user.id).single();
  return (
    <div className="app">
      <div className="topbar">
        <Link href="/today" style={{ textDecoration: "none" }} className="brand">4JURIS</Link>
        <span className="firm">{(profile as any)?.firms?.name ?? "Set up your firm"}</span>
      </div>
      <Nav />
      {children}
    </div>
  );
}
