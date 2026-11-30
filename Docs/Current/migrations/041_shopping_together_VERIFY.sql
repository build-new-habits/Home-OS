-- 041_shopping_together_VERIFY.sql — run after 041_shopping_together.sql. Every row should say PASS.
select 'shopping_list_items.got_by' as check_name,
       case when exists (select 1 from information_schema.columns where table_name = 'shopping_list_items' and column_name = 'got_by') then 'PASS' else 'FAIL' end as result
union all
select 'shopping_list_items.got_at',
       case when exists (select 1 from information_schema.columns where table_name = 'shopping_list_items' and column_name = 'got_at') then 'PASS' else 'FAIL' end
union all
select 'shopping_list_items.for_member_id',
       case when exists (select 1 from information_schema.columns where table_name = 'shopping_list_items' and column_name = 'for_member_id') then 'PASS' else 'FAIL' end;
