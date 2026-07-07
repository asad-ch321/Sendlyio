-- Tier 1 advanced inbox health.
-- Store the composite-score component breakdown so the UI can explain WHY a
-- mailbox scored the way it did, and record daily opens for the engagement signal.
alter table public.inboxes
  add column if not exists health_breakdown jsonb;

alter table public.mailbox_health_log
  add column if not exists opened_count integer not null default 0;
