-- 040_sharing.sql — 30 Nov 2026
-- Revision 40. How a household shares jobs, and who ticked a job off.
--
-- Graeme: "The way we work at home is writing a job on the white board and
-- just doing them, crossing them off ... My wife just does whatever and I
-- guess jobs around hers." So:
--   * households.share_style: 'board' (a shared board, the default),
--     'own' (we each have our jobs) or 'turns' (jobs take turns, Hearth);
--   * upkeep_done.done_by / done_at: who ticked a job off, and when, so
--     Today can say "Done by Sarah, 10:20" and you can work around it;
--   * upkeep_jobs.turn_member_ids: who a job takes turns between (used by
--     the 'turns' style, next).
-- The app works before this runs: the style is kept on the phone, and
-- ticks are sent without who and when.
--
-- Safe to run more than once. Do not wrap in BEGIN/COMMIT.

alter table households add column if not exists share_style text not null default 'board';
alter table households drop constraint if exists households_share_style_check;
alter table households add constraint households_share_style_check check (share_style in ('board', 'own', 'turns'));

alter table upkeep_done add column if not exists done_by uuid references household_members(id) on delete set null;
alter table upkeep_done add column if not exists done_at timestamptz;

alter table upkeep_jobs add column if not exists turn_member_ids uuid[] not null default '{}';
