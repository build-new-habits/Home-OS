-- 045_event_shopping_VERIFY.sql — run after 045_event_shopping.sql. Every row should say PASS.
select 'plan_lists.shopping column' as check_name,
       case when exists (select 1 from information_schema.columns where table_name = 'plan_lists'
                         and column_name = 'shopping' and data_type = 'jsonb' and is_nullable = 'YES') then 'PASS' else 'FAIL' end as result
union all
select 'plan_lists.shopping check',
       case when exists (select 1 from pg_constraint where conname = 'plan_lists_shopping_check') then 'PASS' else 'FAIL' end;
