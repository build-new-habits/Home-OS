-- 042_your_home_VERIFY.sql — run after 042_your_home.sql. Every row should say PASS.
select 'upkeep_jobs.room takes any room name' as check_name,
       case when exists (select 1 from pg_constraint where conname = 'upkeep_jobs_room_check'
                         and pg_get_constraintdef(oid) like '%char_length%') then 'PASS' else 'FAIL' end as result
union all
select 'upkeep_home table',
       case when exists (select 1 from information_schema.tables where table_name = 'upkeep_home') then 'PASS' else 'FAIL' end
union all
select 'upkeep_home has rooms, custom_rooms and pets',
       case when (select count(*) from information_schema.columns where table_name = 'upkeep_home'
                  and column_name in ('rooms','custom_rooms','pets')) = 3 then 'PASS' else 'FAIL' end
union all
select 'upkeep_home is household only',
       case when exists (select 1 from pg_policies where tablename = 'upkeep_home' and policyname = 'household access only')
             and (select relrowsecurity from pg_class where relname = 'upkeep_home') then 'PASS' else 'FAIL' end;
