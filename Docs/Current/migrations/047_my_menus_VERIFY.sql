-- 047_my_menus_VERIFY.sql — run after 047_my_menus.sql. Every row should say PASS.
select 'my_menus table' as check_name,
       case when exists (select 1 from information_schema.tables where table_name = 'my_menus') then 'PASS' else 'FAIL' end as result
union all
select 'my_menus RLS on',
       case when (select relrowsecurity from pg_class where relname = 'my_menus') then 'PASS' else 'FAIL' end
union all
select 'my_menus household policy',
       case when exists (select 1 from pg_policies where tablename = 'my_menus' and policyname = 'household access only') then 'PASS' else 'FAIL' end
union all
select 'my_menus columns (name, serves, courses, from_menu)',
       case when (select count(*) from information_schema.columns where table_name = 'my_menus'
                  and column_name in ('name', 'serves', 'courses', 'from_menu')) = 4 then 'PASS' else 'FAIL' end;
