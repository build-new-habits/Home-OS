-- 038_claim_jobs_VERIFY.sql — run after 038_claim_jobs.sql. Both rows should say PASS.
select 'who is cooking' as check_name,
       case when exists (select 1 from information_schema.columns
                          where table_name = 'weekly_meal_plan' and column_name = 'cook_member_id')
       then 'PASS' else 'FAIL' end as result
union all
select 'who is doing the shop',
       case when exists (select 1 from information_schema.columns
                          where table_name = 'shop_trips' and column_name = 'shopper_member_id')
       then 'PASS' else 'FAIL' end;
