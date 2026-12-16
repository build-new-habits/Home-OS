-- 048_shopping_days_VERIFY.sql — run after 048_shopping_days.sql. Every row should say PASS.
select 'shop_trips allows positions 0 to 3' as check_name,
       case when pg_get_constraintdef(oid) ilike '%position >= 0%' and pg_get_constraintdef(oid) ilike '%position <= 3%' then 'PASS' else 'FAIL' end as result
from pg_constraint where conname = 'shop_trips_position_check'
union all
select 'shop_trip_moves allows days 0 to 3',
       case when pg_get_constraintdef(oid) ilike '%trip >= 0%' and pg_get_constraintdef(oid) ilike '%trip <= 3%' then 'PASS' else 'FAIL' end
from pg_constraint where conname = 'shop_trip_moves_trip_check';
