-- Prune orphaned inbox references from campaigns.inbox_ids.
--
-- Deleting an inbox used to leave its id behind in campaigns.inbox_ids. When a user
-- then reconnected the same mailbox it was stored as a new row with a new id, so the
-- inbox showed as "connected" on /inboxes while the campaign still pointed at the old,
-- now-deleted id. Launching such a campaign failed ("No active inboxes available") and
-- the send hook could throw "Inbox not found" — even though an inbox was connected.
--
-- Application code now prunes these references on delete and self-heals on launch. This
-- migration cleans up any references that were already orphaned before that fix shipped.
update campaigns c
set inbox_ids = coalesce(
  (
    select array_agg(x)
    from unnest(c.inbox_ids) as x
    where exists (select 1 from inboxes i where i.id = x)
  ),
  '{}'::uuid[]
)
where c.inbox_ids is not null
  and exists (
    select 1
    from unnest(c.inbox_ids) as x
    where not exists (select 1 from inboxes i where i.id = x)
  );
