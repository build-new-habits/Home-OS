-- 045_event_shopping.sql — 4 Dec 2026
-- Shopping days for an event list (Graeme: "Lists are for events like
-- planning meals over Christmas, but I should be able to assign shopping
-- days too").
--
-- plan_lists.shopping: { "days": [{ "id", "on", "label", "sent_at" }],
-- "moved": { "<food id>": "<day id>" } }, or null. The list's own row
-- policies already decide who sees it. Until this runs, the phone keeps the
-- shopping days and everything else about the list still syncs.
--
-- Safe to run twice.

alter table plan_lists add column if not exists shopping jsonb;
alter table plan_lists drop constraint if exists plan_lists_shopping_check;
alter table plan_lists add constraint plan_lists_shopping_check
  check (shopping is null or (jsonb_typeof(shopping) = 'object' and jsonb_typeof(shopping -> 'days') = 'array' and jsonb_array_length(shopping -> 'days') <= 4));
