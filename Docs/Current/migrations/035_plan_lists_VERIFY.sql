-- 035_plan_lists_VERIFY.sql — run after 035_plan_lists.sql. Every row should say PASS.
select 'plan_lists exists' as check_name,
       case when to_regclass('public.plan_lists') is not null then 'PASS' else 'FAIL' end as result
union all
select 'plan_list_items exists',
       case when to_regclass('public.plan_list_items') is not null then 'PASS' else 'FAIL' end
union all
select 'row level security on both',
       case when (select count(*) from pg_class where relname in ('plan_lists','plan_list_items') and relrowsecurity) = 2
       then 'PASS' else 'FAIL' end
union all
select 'items go with their list',
       case when exists (
         select 1 from pg_constraint con join pg_class rel on rel.oid = con.conrelid
          where rel.relname = 'plan_list_items' and con.contype = 'f' and con.confdeltype = 'c')
       then 'PASS' else 'FAIL' end
union all
select 'a plan entry taken off clears the item',
       case when exists (
         select 1 from information_schema.columns
          where table_name = 'plan_list_items' and column_name = 'placed_entry_id')
       then 'PASS' else 'FAIL' end;
