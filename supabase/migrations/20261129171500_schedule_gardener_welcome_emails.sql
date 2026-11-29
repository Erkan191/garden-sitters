-- Run delayed gardener welcome emails without relying on a paid Vercel cron plan.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

do $$
declare
  existing_job_id bigint;
begin
  select jobid
  into existing_job_id
  from cron.job
  where jobname = 'send-gardener-welcome-emails'
  limit 1;

  if existing_job_id is not null then
    perform cron.unschedule(existing_job_id);
  end if;
end;
$$;

select cron.schedule(
  'send-gardener-welcome-emails',
  '*/10 * * * *',
  $job$
    select net.http_get(
      url := 'https://watchmyplot.com/api/emails/gardener-welcome',
      headers := jsonb_build_object(
        'Authorization',
        'Bearer ' || (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'wmp_email_cron_secret'
          limit 1
        )
      ),
      timeout_milliseconds := 10000
    ) as request_id;
  $job$
);
