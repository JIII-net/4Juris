-- 4JURIS core schema (M1, day-one data model per docs/4juris-ceo-plan.md)
-- Money is integer centavos. Timestamps are UTC; rendering is Asia/Manila.

create type public.docket_kind as enum ('hearing','deadline','meeting','todo');
create type public.fee_kind as enum ('acceptance','appearance','fixed','hourly','other');
create type public.invoice_status as enum ('draft','sent','paid','void');
create type public.notify_channel as enum ('email','sms');
create type public.job_status as enum ('pending','sent','delivered','failed','dead');
create type public.meter_kind as enum ('storage_bytes','egress_bytes','sms_sent','email_sent');

create table public.firms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  plan text not null default 'pilot',
  created_at timestamptz not null default now()
);

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  firm_id uuid not null references public.firms(id),
  full_name text not null,
  role text not null default 'lawyer',
  created_at timestamptz not null default now()
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id),
  name text not null,
  phone text,
  email text,
  notify_by_sms boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.matters (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id),
  client_id uuid references public.clients(id),
  title text not null,
  case_number text,
  court text,
  adverse_party text,          -- day-one field; powers the M2 conflict checker
  status text not null default 'active',
  notes text,
  created_at timestamptz not null default now()
);

create table public.docket_events (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id),
  matter_id uuid not null references public.matters(id),
  kind public.docket_kind not null,
  title text not null,
  due_at timestamptz,                       -- null + unscheduled = postponed sine die
  unscheduled boolean not null default false,
  location text,
  notes text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint due_or_unscheduled check (due_at is not null or unscheduled)
);
create index docket_events_firm_due on public.docket_events (firm_id, due_at);

-- Ledger: append-only. Corrections are reversing rows, never edits (CEO plan G2).
create table public.fee_entries (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id),
  matter_id uuid not null references public.matters(id),
  kind public.fee_kind not null,
  description text not null,
  amount_centavos bigint not null check (amount_centavos <> 0),
  entry_date date not null default (now() at time zone 'Asia/Manila')::date,
  invoice_id uuid,
  reverses_entry_id uuid references public.fee_entries(id),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index fee_entries_firm_matter on public.fee_entries (firm_id, matter_id);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id),
  matter_id uuid not null references public.matters(id),
  number text not null,
  amount_centavos bigint not null check (amount_centavos > 0),
  issued_at date not null,
  due_at date not null,
  status public.invoice_status not null default 'sent',
  created_at timestamptz not null default now(),
  unique (firm_id, number)
);
create index invoices_firm_status on public.invoices (firm_id, status);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id),
  invoice_id uuid not null references public.invoices(id),
  amount_centavos bigint not null check (amount_centavos <> 0),
  paid_at date not null,
  method text,
  reverses_payment_id uuid references public.payments(id),
  created_at timestamptz not null default now()
);
create index payments_firm_invoice on public.payments (firm_id, invoice_id);

-- Outbox domain table: the lawyer-visible delivery trail (CEO plan F1).
create table public.notification_jobs (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id),
  event_id uuid references public.docket_events(id) on delete cascade,
  channel public.notify_channel not null,
  recipient text not null,
  payload jsonb not null,
  scheduled_at timestamptz not null,
  status public.job_status not null default 'pending',
  attempts int not null default 0,
  provider_message_id text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notification_jobs_firm_sched on public.notification_jobs (firm_id, scheduled_at);
create index notification_jobs_due on public.notification_jobs (status, scheduled_at) where status = 'pending';

create table public.metering_events (
  id bigint generated always as identity primary key,
  firm_id uuid not null references public.firms(id),
  kind public.meter_kind not null,
  quantity bigint not null,
  occurred_at timestamptz not null default now(),
  meta jsonb
);
create index metering_events_firm_kind on public.metering_events (firm_id, kind, occurred_at);

create table public.audit_log (
  id bigint generated always as identity primary key,
  firm_id uuid not null references public.firms(id),
  actor uuid,
  action text not null,
  entity text not null,
  entity_id uuid,
  occurred_at timestamptz not null default now(),
  meta jsonb
);
create index audit_log_firm_time on public.audit_log (firm_id, occurred_at);

-- Money views: one definition of aging, consumed by dashboard and weekly digest.
create view public.v_invoice_balances with (security_invoker = true) as
select i.id, i.firm_id, i.matter_id, i.number, i.amount_centavos, i.issued_at, i.due_at, i.status,
       i.amount_centavos - coalesce(sum(p.amount_centavos), 0) as balance_centavos,
       greatest(0, (now() at time zone 'Asia/Manila')::date - i.due_at) as days_overdue
from public.invoices i
left join public.payments p on p.invoice_id = i.id
where i.status = 'sent'
group by i.id;

create view public.v_firm_aging with (security_invoker = true) as
select firm_id,
       sum(balance_centavos) as total_owed,
       sum(balance_centavos) filter (where days_overdue = 0)              as current_bucket,
       sum(balance_centavos) filter (where days_overdue between 1 and 30) as d30,
       sum(balance_centavos) filter (where days_overdue between 31 and 60) as d60,
       sum(balance_centavos) filter (where days_overdue > 60)             as d60_plus
from public.v_invoice_balances
where balance_centavos > 0
group by firm_id;

create view public.v_unbilled with (security_invoker = true) as
select firm_id, matter_id, sum(amount_centavos) as unbilled_centavos
from public.fee_entries
where invoice_id is null
group by firm_id, matter_id;
