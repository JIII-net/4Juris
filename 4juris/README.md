# 4JURIS

Docket safety and money clarity for Philippine solo and small law firms.
M1 scope per docs/4juris-ceo-plan.md: matters, docket + reminders (email/SMS
via a pgmq-backed outbox), money view (fees, invoices, aging), delivery trail,
per-tenant metering capture.

## Setup
1. `npm install`
2. Create a Supabase project (Singapore region). `supabase link`, then
   `supabase db push` to apply migrations 0001–0003.
3. Deploy the consumer: `supabase functions deploy notify-consumer`, then
   `supabase secrets set SEMAPHORE_API_KEY=... RESEND_API_KEY=... EMAIL_FROM=...`
4. Store the cron secrets in Vault (see migrations/0003) so the per-minute
   tick can invoke the function.
5. Copy `.env.example` to `.env.local`, fill in the URL + anon key.
6. `npm run dev`

## Tests
- `npm test` — schedule math, money parsing, client-SMS privacy contract
- `supabase test db` — pgTAP RLS suite (cross-tenant access must fail)

## First data
Create a firm + profile for your user (RLS requires it):
```sql
insert into firms (name) values ('Your Law Office') returning id;
insert into profiles (user_id, firm_id, full_name)
values ('<auth.users id>', '<firm id>', 'Atty. You');
```
