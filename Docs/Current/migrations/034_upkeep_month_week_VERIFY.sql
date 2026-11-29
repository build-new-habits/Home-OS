-- Docs/Current/migrations/034_upkeep_month_week_VERIFY.sql — every row should say PASS.
select 'upkeep_jobs.month_week exists' as check_name,
       case when exists (
         select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'upkeep_jobs' and column_name = 'month_week')
       then 'PASS' else 'FAIL' end as result
union all
select 'limited to 1 to 5',
       case when exists (
         select 1 from information_schema.check_constraints
          where check_clause like '%month_week%1%5%')
       then 'PASS' else 'FAIL' end;
