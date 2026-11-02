-- Remove the AppSumo lifetime deal entirely (no sales came from it).
-- Credit ledger history is kept as an audit trail; balances already granted stay.

select cron.unschedule('appsumo-monthly-grant')
where exists (select 1 from cron.job where jobname = 'appsumo-monthly-grant');

drop function if exists public.redeem_appsumo_code(uuid, text);
drop function if exists public.grant_appsumo_monthly();

-- Keep protecting credits_balance from client writes; drop the AppSumo column.
create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if auth.role() is distinct from 'service_role' then
    new.credits_balance := old.credits_balance;
  end if;
  return new;
end;
$$;

alter table public.profiles drop column if exists appsumo_inboxes;

drop table if exists public.appsumo_entitlements;
drop table if exists public.appsumo_codes;

-- New cron timings.
select cron.alter_job((select jobid from cron.job where jobname = 'send-emails-loop'), schedule := '*/5 * * * *');
select cron.alter_job((select jobid from cron.job where jobname = 'process-email-queue'), schedule := '*/3 * * * *');
select cron.alter_job((select jobid from cron.job where jobname = 'check-replies-loop'), schedule := '0 */2 * * *');
