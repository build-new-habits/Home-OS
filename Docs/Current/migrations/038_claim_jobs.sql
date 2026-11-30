-- 038_claim_jobs.sql — 30 Nov 2026
-- Revision 38. Sharing the work: who is cooking, who is doing the shop.
--
-- From the research the planning model was built on: the invisible load of
-- running a home is not the doing, it is the deciding who does it. Anyone
-- in the household can say "I'll cook tonight" or "I'll do the shop", and
-- everyone sees it, rather than one person handing jobs out.
--
-- Both nullable: nobody yet is the normal state. A member who leaves takes
-- their claims with them (on delete set null), never the meal or the trip.
--
-- Safe to run more than once.

alter table weekly_meal_plan add column if not exists cook_member_id uuid
  references household_members(id) on delete set null;

alter table shop_trips add column if not exists shopper_member_id uuid
  references household_members(id) on delete set null;
