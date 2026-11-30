-- 039_upkeep_moves_VERIFY.sql — run after 039_upkeep_moves.sql. Every row should say PASS.
select 'upkeep_moves exists' as check_name,
       case when to_regclass('public.upkeep_moves') is not null then 'PASS' else 'FAIL' end as result
union all
select 'row level security on it',
       case when exists (select 1 from pg_class where relname = 'upkeep_moves' and relrowsecurity) then 'PASS' else 'FAIL' end
union all
select 'one move per job',
       case when exists (select 1 from pg_constraint con join pg_class rel on rel.oid = con.conrelid
                          where rel.relname = 'upkeep_moves' and con.contype = 'u') then 'PASS' else 'FAIL' end;
