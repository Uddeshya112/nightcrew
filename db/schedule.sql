-- Calls the app every hour with the database's own scheduler. The app decides whose shift is due.
-- One call an hour also keeps free projects from being paused, while letting a free web service sleep in between.
-- Run once, after replacing the two values. The secret is kept in Supabase Vault, not in the job.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select vault.create_secret('https://YOUR-APP.onrender.com/api/cron', 'nightcrew_cron_url');
select vault.create_secret('YOUR_CRON_SECRET', 'nightcrew_cron_secret');
select cron.schedule('nightcrew-hourly', '7 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'nightcrew_cron_url'),
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'nightcrew_cron_secret')),
    timeout_milliseconds := 90000)
$$);
