-- 040_sharing_VERIFY.sql — run after 040_sharing.sql. Every row should say PASS.
select 'households.share_style' as check_name,
       case when exists (select 1 from information_schema.columns where table_name = 'households' and column_name = 'share_style') then 'PASS' else 'FAIL' end as result
union all
select 'share_style can only be board, own or turns',
       case when exists (select 1 from pg_constraint where conname = 'households_share_style_check') then 'PASS' else 'FAIL' end
union all
select 'upkeep_done.done_by',
       case when exists (select 1 from information_schema.columns where table_name = 'upkeep_done' and column_name = 'done_by') then 'PASS' else 'FAIL' end
union all
select 'upkeep_done.done_at',
       case when exists (select 1 from information_schema.columns where table_name = 'upkeep_done' and column_name = 'done_at') then 'PASS' else 'FAIL' end
union all
select 'upkeep_jobs.turn_member_ids',
       case when exists (select 1 from information_schema.columns where table_name = 'upkeep_jobs' and column_name = 'turn_member_ids') then 'PASS' else 'FAIL' end;
