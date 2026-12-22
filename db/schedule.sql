-- The bell. Every five minutes the database asks itself whether somebody should be working, and only then
-- calls the app. A free web service sleeps, and its first answer after a nap is often an error page, so the
-- bell keeps ringing until the work has been picked up.
--
-- Run once, after replacing the two values. The secret is kept in Supabase Vault, not in the job.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select vault.create_secret('https://YOUR-APP.onrender.com/api/cron', 'nightcrew_cron_url');
select vault.create_secret('YOUR_CRON_SECRET', 'nightcrew_cron_secret');

select cron.unschedule(jobname) from cron.job where jobname in ('nightcrew-hourly', 'nightcrew-bell');
select cron.schedule('nightcrew-bell', '*/5 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'nightcrew_cron_url'),
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'nightcrew_cron_secret')),
    timeout_milliseconds := 90000)
  where nightcrew.work_due()
$$);
