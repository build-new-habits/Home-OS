-- 044_upkeep_pace_VERIFY.sql — run after 044_upkeep_pace.sql. Every row should say PASS.
select 'upkeep_jobs.max_days column' as check_name,
       case when exists (select 1 from information_schema.columns where table_name = 'upkeep_jobs'
                         and column_name = 'max_days' and data_type = 'smallint' and is_nullable = 'YES') then 'PASS' else 'FAIL' end as result
union all
select 'upkeep_jobs.max_days check',
       case when exists (select 1 from pg_constraint where conname = 'upkeep_jobs_max_days_check') then 'PASS' else 'FAIL' end;
