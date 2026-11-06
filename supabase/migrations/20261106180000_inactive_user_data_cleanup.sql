-- Inactive trial/free users: warn after 7 days without activity, clean their
-- campaign data after 14. The account, profile, inboxes, integrations,
-- suppressions and unsubscribe tokens are kept. Paid users and admins are never touched.

alter table public.profiles
  add column if not exists inactivity_warned_at timestamptz,
  add column if not exists data_cleaned_at timestamptz;

-- Last time the user did anything: signed in, or the app changed their data
-- (a running campaign sending email counts as activity).
create or replace function public.user_last_activity(p_user uuid)
returns timestamptz
language sql
stable
security definer
set search_path to 'public'
as $$
  select greatest(
    (select coalesce(u.last_sign_in_at, u.created_at) from auth.users u where u.id = p_user),
    -- An already-open session refreshing its token also counts as using the app.
    (select max(coalesce(s.refreshed_at::timestamptz, s.updated_at)) from auth.sessions s where s.user_id = p_user),
    (select max(updated_at) from public.campaigns where user_id = p_user),
    (select max(updated_at) from public.leads where user_id = p_user),
    (select max(sent_at) from public.emails where user_id = p_user),
    (select max(updated_at) from public.agent_sessions where user_id = p_user),
    (select max(created_at) from public.inbound_replies where user_id = p_user)
  );
$$;

-- Trial/free users with campaign data, their last activity and warning state.
create or replace function public.inactivity_candidates()
returns table (user_id uuid, email text, last_activity timestamptz, warned_at timestamptz)
language sql
stable
security definer
set search_path to 'public'
as $$
  select p.id, coalesce(p.email, u.email), public.user_last_activity(p.id), p.inactivity_warned_at
  from public.profiles p
  join auth.users u on u.id = p.id
  where not exists (
          select 1 from public.user_roles r where r.user_id = p.id and r.role = 'admin')
    and not exists (
          select 1 from public.subscriptions s
          where s.user_id = p.id
            and s.plan_id not in ('trial', 'free')
            and s.status in ('active', 'trialing', 'past_due'))
    and (exists (select 1 from public.campaigns c where c.user_id = p.id)
         or exists (select 1 from public.leads l where l.user_id = p.id));
$$;

-- Delete one user's campaign data. Storage files are removed by the app first.
create or replace function public.purge_inactive_user_data(p_user uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  delete from public.reply_drafts where user_id = p_user;
  delete from public.inbound_replies where user_id = p_user;
  delete from public.email_events where user_id = p_user;
  delete from public.analytics_events where user_id = p_user;
  delete from public.emails where user_id = p_user;
  delete from public.campaign_reports where user_id = p_user;
  delete from public.campaigns where user_id = p_user;   -- sequences cascade
  delete from public.leads where user_id = p_user;
  delete from public.lead_lists where user_id = p_user;
  delete from public.agent_sessions where user_id = p_user;
  delete from public.mailbox_health_log where user_id = p_user;
  delete from public.warmup_stats where user_id = p_user;
  delete from public.warmup_messages where sender_user_id = p_user or recipient_user_id = p_user;
  update public.profiles
     set data_cleaned_at = now(), inactivity_warned_at = null
   where id = p_user;
end;
$$;

revoke execute on function public.user_last_activity(uuid) from public, anon, authenticated;
revoke execute on function public.inactivity_candidates() from public, anon, authenticated;
revoke execute on function public.purge_inactive_user_data(uuid) from public, anon, authenticated;
grant execute on function public.user_last_activity(uuid) to service_role;
grant execute on function public.inactivity_candidates() to service_role;
grant execute on function public.purge_inactive_user_data(uuid) to service_role;

-- Daily at 05:00 UTC.
select cron.unschedule('inactive-cleanup')
where exists (select 1 from cron.job where jobname = 'inactive-cleanup');

select cron.schedule('inactive-cleanup', '0 5 * * *', $cmd$
select net.http_post(
  url := (select decrypted_secret from vault.decrypted_secrets where name='app_base_url') || '/api/public/hooks/inactive-cleanup',
  headers := jsonb_build_object(
    'Content-Type','application/json',
    'x-cron-secret',(select decrypted_secret from vault.decrypted_secrets where name='cron_secret')),
  body := '{}'::jsonb,
  timeout_milliseconds := 30000
)
$cmd$);
