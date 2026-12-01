-- 044_upkeep_pace.sql — 1 Dec 2026
-- Upkeep, how often (Graeme: "I want to change the frequency ... maybe 5-7
-- days or every 3-5 days or every week (then choose which day)").
--
-- upkeep_jobs.max_days: the top of a "roughly every" range. interval_days
-- stays the soonest; slack_days is the gap. Null for an exact pace.
-- Set days each week already use schedule_mode 'fixed' with weekdays.
-- Until this runs, the phone keeps max_days and everything else syncs.
--
-- Safe to run twice.

alter table upkeep_jobs add column if not exists max_days smallint;
alter table upkeep_jobs drop constraint if exists upkeep_jobs_max_days_check;
alter table upkeep_jobs add constraint upkeep_jobs_max_days_check
  check (max_days is null or (max_days between 1 and 730 and max_days > interval_days));
