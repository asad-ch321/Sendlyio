-- Catch-all ("risky") and role addresses are now sendable by default; only
-- provably bad addresses are held back. Spamtrap and disabled mailboxes,
-- which used to be stored as "unknown", are now treated as invalid.

-- "Skip catch-all emails" becomes opt-in.
alter table public.campaigns alter column block_risky_sends set default false;
update public.campaigns set block_risky_sends = false where block_risky_sends = true;

-- Release leads that were held back only for being catch-all or role-based.
update public.leads
   set approved = true
 where approved = false
   and excluded = false
   and lower(coalesce(reoon_status, '')) in ('risky', 'role', 'catch_all', 'catchall', 'accept_all');

-- Re-classify earlier spamtrap / disabled results (saved as "unknown") and never email them.
update public.leads
   set reoon_status = 'invalid', excluded = true
 where lower(coalesce(custom_fields->>'reoon_raw', '')) in ('spamtrap', 'disabled')
   and coalesce(reoon_status, '') <> 'invalid';

update public.emails e
   set status = 'failed', error_message = 'blocked: lead invalid (spamtrap or disabled mailbox)'
  from public.leads l
 where e.lead_id = l.id
   and e.status = 'queued'
   and lower(coalesce(l.custom_fields->>'reoon_raw', '')) in ('spamtrap', 'disabled');
