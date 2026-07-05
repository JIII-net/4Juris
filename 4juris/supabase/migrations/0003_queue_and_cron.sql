-- Notification pipeline backbone: Supabase Queues (pgmq) + pg_cron (CEO plan F1).
-- Domain write + enqueue are one transaction via the trigger below.

create extension if not exists pgmq;
create extension if not exists pg_cron;
create extension if not exists pg_net;

select pgmq.create('notifications');

-- Transactional enqueue: inserting a notification_jobs row places the message.
create or replace function public.enqueue_notification()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform pgmq.send('notifications', jsonb_build_object('job_id', new.id), 
    greatest(0, extract(epoch from (new.scheduled_at - now()))::int));
  return new;
end $$;
create trigger notification_jobs_enqueue after insert on public.notification_jobs
  for each row execute function public.enqueue_notification();

-- Consumer tick: pg_cron invokes the notify-consumer Edge Function every minute.
-- ONE-TIME SETUP after deploying the function (values live in Vault, not in git):
--   select vault.create_secret('<PROJECT_URL>', 'project_url');
--   select vault.create_secret('<SERVICE_ROLE_KEY>', 'service_role_key');
select cron.schedule('notify-consumer-tick', '* * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
           || '/functions/v1/notify-consumer',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' ||
        (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')
    ),
    body := '{}'::jsonb
  )
$$);
