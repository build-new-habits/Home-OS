-- Docs/Current/migrations/033_text_size_VERIFY.sql — every row should say PASS.
select 'user_settings.text_size exists' as check_name,
       case when exists (
         select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'user_settings' and column_name = 'text_size')
       then 'PASS' else 'FAIL' end as result
union all
select 'limited to standard, large, largest',
       case when exists (
         select 1 from information_schema.check_constraints
          where check_clause like '%standard%large%largest%')
       then 'PASS' else 'FAIL' end;
