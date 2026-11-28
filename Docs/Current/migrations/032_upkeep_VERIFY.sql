-- Docs/Current/migrations/032_upkeep_VERIFY.sql — every row should say PASS.
-- One UNION, because the editor shows only the last statement's result.
select 'upkeep_jobs exists' as check_name,
       case when to_regclass('public.upkeep_jobs') is not null then 'PASS' else 'FAIL' end as result
union all
select 'upkeep_done exists',
       case when to_regclass('public.upkeep_done') is not null then 'PASS' else 'FAIL' end
union all
select 'row level security on both',
       case when (select count(*) from pg_class where relname in ('upkeep_jobs','upkeep_done') and relrowsecurity) = 2
       then 'PASS' else 'FAIL' end
union all
select 'one record per job per day',
       case when exists (
         select 1 from pg_constraint con join pg_class rel on rel.oid = con.conrelid
          where rel.relname = 'upkeep_done' and con.contype = 'u')
       then 'PASS' else 'FAIL' end
union all
select 'done rows go with their job',
       case when exists (
         select 1 from pg_constraint con join pg_class rel on rel.oid = con.conrelid
          where rel.relname = 'upkeep_done' and con.contype = 'f' and con.confdeltype = 'c')
       then 'PASS' else 'FAIL' end
union all
select 'kinds limited to full, part, setup, guess',
       case when exists (
         select 1 from information_schema.check_constraints
          where check_clause like '%full%part%setup%guess%')
       then 'PASS' else 'FAIL' end;
