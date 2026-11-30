-- 036_cooked_portions.sql — 30 Nov 2026
-- Revision 36. Cooked, not eaten yet: leftovers, a double batch, the
-- freezer, a ready meal in the fridge.
--
-- Graeme, 30 Nov 2026: these are "all vital ... all the elements of real
-- life". Tuesday's spare chilli is a meal waiting for a day, so it lives in
-- the pool beside the lists: a plan_list_items row with where it is kept,
-- how many portions, and when to eat it by. Put on a day, it becomes a
-- leftover plan entry (is_leftover), so it is never bought or cooked again.
--
-- Until this runs the app keeps these three on the phone and the rest of
-- the item still syncs.
--
-- Safe to run more than once.

alter table plan_list_items add column if not exists kept text;
alter table plan_list_items add column if not exists portions smallint;
alter table plan_list_items add column if not exists use_by date;

alter table plan_list_items drop constraint if exists plan_list_items_kept_check;
alter table plan_list_items add constraint plan_list_items_kept_check
  check (kept is null or kept in ('fridge','freezer'));
alter table plan_list_items drop constraint if exists plan_list_items_portions_check;
alter table plan_list_items add constraint plan_list_items_portions_check
  check (portions is null or portions between 1 and 20);
