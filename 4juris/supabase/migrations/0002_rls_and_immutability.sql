-- RLS multi-tenancy on firm_id (CEO plan F2: user-facing queries run with the
-- user's JWT; service_role is confined to Edge Functions and admin tooling)
-- plus DB-enforced ledger immutability (G2).

create or replace function public.current_firm_id()
returns uuid language sql stable security definer set search_path = public as $$
  select firm_id from public.profiles where user_id = auth.uid()
$$;

alter table public.firms enable row level security;
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.matters enable row level security;
alter table public.docket_events enable row level security;
alter table public.fee_entries enable row level security;
alter table public.invoices enable row level security;
alter table public.payments enable row level security;
alter table public.notification_jobs enable row level security;
alter table public.metering_events enable row level security;
alter table public.audit_log enable row level security;

create policy firms_select on public.firms
  for select using (id = public.current_firm_id());

create policy profiles_own on public.profiles
  for select using (firm_id = public.current_firm_id());

create policy clients_all on public.clients
  for all using (firm_id = public.current_firm_id())
  with check (firm_id = public.current_firm_id());

create policy matters_all on public.matters
  for all using (firm_id = public.current_firm_id())
  with check (firm_id = public.current_firm_id());

create policy docket_all on public.docket_events
  for all using (firm_id = public.current_firm_id())
  with check (firm_id = public.current_firm_id());

-- Ledger tables: SELECT + INSERT only for authenticated users. No UPDATE/DELETE
-- policy exists, and grants are revoked below — two independent locks.
create policy fee_entries_select on public.fee_entries
  for select using (firm_id = public.current_firm_id());
create policy fee_entries_insert on public.fee_entries
  for insert with check (firm_id = public.current_firm_id());

create policy invoices_select on public.invoices
  for select using (firm_id = public.current_firm_id());
create policy invoices_insert on public.invoices
  for insert with check (firm_id = public.current_firm_id());
create policy invoices_update_status on public.invoices
  for update using (firm_id = public.current_firm_id())
  with check (firm_id = public.current_firm_id());

create policy payments_select on public.payments
  for select using (firm_id = public.current_firm_id());
create policy payments_insert on public.payments
  for insert with check (firm_id = public.current_firm_id());

create policy jobs_select on public.notification_jobs
  for select using (firm_id = public.current_firm_id());
create policy jobs_insert on public.notification_jobs
  for insert with check (firm_id = public.current_firm_id());

create policy metering_select on public.metering_events
  for select using (firm_id = public.current_firm_id());

create policy audit_select on public.audit_log
  for select using (firm_id = public.current_firm_id());

-- Grant lock: ledger + audit are append-only for every non-service role.
revoke update, delete on public.fee_entries, public.payments, public.audit_log,
  public.metering_events from anon, authenticated;

-- Invoices: only the status column may change after issuance.
create or replace function public.invoices_guard()
returns trigger language plpgsql as $$
begin
  if new.firm_id is distinct from old.firm_id
     or new.matter_id is distinct from old.matter_id
     or new.number is distinct from old.number
     or new.amount_centavos is distinct from old.amount_centavos
     or new.issued_at is distinct from old.issued_at
     or new.due_at is distinct from old.due_at then
    raise exception '4JURIS: invoices are immutable except status; issue a correcting invoice';
  end if;
  return new;
end $$;
create trigger invoices_guard before update on public.invoices
  for each row execute function public.invoices_guard();

-- Backstop trigger: even a superuser script gets a loud error, not silent drift.
create or replace function public.ledger_guard()
returns trigger language plpgsql as $$
begin
  raise exception '4JURIS: % is append-only; write a reversing row instead', tg_table_name;
end $$;
create trigger fee_entries_guard before update or delete on public.fee_entries
  for each row execute function public.ledger_guard();
create trigger payments_guard before update or delete on public.payments
  for each row execute function public.ledger_guard();
create trigger audit_log_guard before update or delete on public.audit_log
  for each row execute function public.ledger_guard();
