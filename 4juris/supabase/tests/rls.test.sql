-- pgTAP RLS policy tests (CI-blocking): cross-tenant access MUST fail.
-- Run with: supabase test db
begin;
select plan(6);

insert into public.firms (id, name) values
  ('00000000-0000-0000-0000-00000000000a', 'Firm A'),
  ('00000000-0000-0000-0000-00000000000b', 'Firm B');

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@firm-a.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'b@firm-b.test');

insert into public.profiles (user_id, firm_id, full_name) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'Atty A'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', 'Atty B');

insert into public.matters (id, firm_id, title) values
  ('00000000-0000-0000-0000-0000000000m1', '00000000-0000-0000-0000-00000000000a', 'Santos v. Cruz');

-- Act as Firm A's lawyer
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select is((select count(*) from public.matters)::int, 1, 'Firm A sees its own matter');
select lives_ok(
  $$insert into public.fee_entries (firm_id, matter_id, kind, description, amount_centavos)
    values ('00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000m1','appearance','Hearing appearance',350000)$$,
  'Firm A can append to its ledger');
select throws_ok(
  $$update public.fee_entries set amount_centavos = 1$$,
  null, null, 'Ledger is append-only: UPDATE fails');
select throws_ok(
  $$delete from public.fee_entries$$,
  null, null, 'Ledger is append-only: DELETE fails');

-- Act as Firm B's lawyer: Firm A's data must be invisible and unreachable
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is((select count(*) from public.matters)::int, 0, 'Firm B sees zero Firm A matters');
select throws_ok(
  $$insert into public.docket_events (firm_id, matter_id, kind, title, due_at)
    values ('00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000m1','hearing','sneaky', now())$$,
  null, null, 'Firm B cannot write into Firm A');

select * from finish();
rollback;
