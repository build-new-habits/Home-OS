-- 041_shopping_together.sql — 30 Nov 2026
-- Revision 41. Shopping together.
--
-- Who got a thing off the list and when (so a household sees the milk was
-- bought on the way home before the big shop), and who is getting it when
-- the list is split (the bakery and the chemist on someone's way home).
-- The list works before this runs; splitting it waits for it.
--
-- Safe to run more than once. Do not wrap in BEGIN/COMMIT.

alter table shopping_list_items add column if not exists got_by uuid references household_members(id) on delete set null;
alter table shopping_list_items add column if not exists got_at timestamptz;
alter table shopping_list_items add column if not exists for_member_id uuid references household_members(id) on delete set null;
