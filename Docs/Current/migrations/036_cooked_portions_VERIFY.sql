-- 036_cooked_portions_VERIFY.sql — run after 036_cooked_portions.sql. Every row should say PASS.
select 'kept, portions and use_by exist' as check_name,
       case when (select count(*) from information_schema.columns
                   where table_name = 'plan_list_items' and column_name in ('kept','portions','use_by')) = 3
       then 'PASS' else 'FAIL' end as result
union all
select 'kept is fridge or freezer',
       case when exists (select 1 from pg_constraint where conname = 'plan_list_items_kept_check')
       then 'PASS' else 'FAIL' end
union all
select 'portions between 1 and 20',
       case when exists (select 1 from pg_constraint where conname = 'plan_list_items_portions_check')
       then 'PASS' else 'FAIL' end;
