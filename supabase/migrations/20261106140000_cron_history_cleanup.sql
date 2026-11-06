-- pg_cron keeps a row per job run forever. With jobs running every few
-- minutes this grew past 1 GB and pushed the project over the free-plan
-- database limit. Keep only the last 7 days, cleaned up weekly.

select cron.unschedule('cron-history-cleanup')
where exists (select 1 from cron.job where jobname = 'cron-history-cleanup');

select cron.schedule(
  'cron-history-cleanup',
  '0 4 * * 0', -- Sundays 04:00 UTC
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$
);
