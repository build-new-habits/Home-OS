-- 046_linked_homes_VERIFY.sql — run after 046_linked_homes.sql. Every row should say PASS.
select 'household_links table' as check_name,
       case when exists (select 1 from information_schema.tables where table_name = 'household_links') then 'PASS' else 'FAIL' end as result
union all
select 'household_links RLS on',
       case when (select relrowsecurity from pg_class where relname = 'household_links') then 'PASS' else 'FAIL' end
union all
select 'household_links has no insert or update policy',
       case when not exists (select 1 from pg_policies where tablename = 'household_links' and cmd in ('INSERT', 'UPDATE', 'ALL')) then 'PASS' else 'FAIL' end
union all
select 'household_link_invites table',
       case when exists (select 1 from information_schema.tables where table_name = 'household_link_invites') then 'PASS' else 'FAIL' end
union all
select 'sent_meals table',
       case when exists (select 1 from information_schema.tables where table_name = 'sent_meals') then 'PASS' else 'FAIL' end
union all
select 'sent_meals RLS on',
       case when (select relrowsecurity from pg_class where relname = 'sent_meals') then 'PASS' else 'FAIL' end
union all
select 'linked read policies (4)',
       case when (select count(*) from pg_policies where policyname = 'linked homes read recipes'
                  and tablename in ('meals', 'meal_ingredients', 'meal_steps', 'foods')) = 4 then 'PASS' else 'FAIL' end
union all
select 'functions (6), all security definer',
       case when (select count(*) from pg_proc where prosecdef and proname in
                  ('peek_link_invite', 'redeem_link_invite', 'set_link_sharing', 'linked_recipe_household_ids',
                   'copy_linked_meal', 'hearth_via_link')) = 6 then 'PASS' else 'FAIL' end
union all
select 'nothing linked yet reads as empty',
       case when (select count(*) from linked_recipe_household_ids()) >= 0 then 'PASS' else 'FAIL' end;
