-- 037_household_lists_VERIFY.sql — run after 037_household_lists.sql. Every row should say PASS.
select 'lists have who can see them' as check_name,
       case when (select count(*) from information_schema.columns
                   where table_name = 'plan_lists' and column_name in ('visibility','hidden_from')) = 2
       then 'PASS' else 'FAIL' end as result
union all
select 'the database decides who sees a list',
       case when exists (select 1 from pg_policies where tablename = 'plan_lists' and policyname = 'household, and who may see it')
        and exists (select 1 from pg_proc where proname = 'can_see_plan_list')
       then 'PASS' else 'FAIL' end
union all
select 'items follow their list',
       case when exists (select 1 from pg_policies where tablename = 'plan_list_items' and policyname = 'household, and its list')
       then 'PASS' else 'FAIL' end
union all
select 'things can be ticked off',
       case when exists (select 1 from information_schema.columns where table_name = 'plan_list_items' and column_name = 'done')
       then 'PASS' else 'FAIL' end
union all
select 'shared ticks and trips, with row level security',
       case when (select count(*) from pg_class where relname in ('prep_done','shop_trips','shop_trip_moves') and relrowsecurity) = 3
       then 'PASS' else 'FAIL' end;
