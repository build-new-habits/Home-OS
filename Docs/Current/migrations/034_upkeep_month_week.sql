-- Docs/Current/migrations/034_upkeep_month_week.sql
-- Home-OS schema revision 34 — 29 Nov 2026
--
-- CONFIRM THE PROJECT IS "Home OS". No outer BEGIN/COMMIT.
--
-- Which week of the month a monthly job comes round: 1 to 4, or 5 for the
-- last week. Null means "whenever it's due", as before. Graeme, 29 Nov
-- 2026: "if the task is once a month, which day or week of the month."
-- The day, if any, uses the existing weekdays column.
-- Until this runs, the choice is kept on the phone and everything else
-- still syncs.

alter table upkeep_jobs add column if not exists month_week smallint
  check (month_week between 1 and 5);

comment on column upkeep_jobs.month_week is
  'Week of the month a monthly job comes round: 1-4, or 5 for the last week. Null: whenever due.';
