-- 043_recipe_detail_VERIFY.sql — run after 043_recipe_detail.sql. Every row should say PASS.
select 'meal_steps has how, look_for, technique and about_min' as check_name,
       case when (select count(*) from information_schema.columns where table_name = 'meal_steps'
                  and column_name in ('how','look_for','technique','about_min')) = 4 then 'PASS' else 'FAIL' end as result
union all
select 'meal_ingredients has prep',
       case when exists (select 1 from information_schema.columns where table_name = 'meal_ingredients'
                         and column_name = 'prep') then 'PASS' else 'FAIL' end
union all
select 'length and range checks are in place',
       case when (select count(*) from pg_constraint where conname in
                  ('meal_steps_how_len','meal_steps_look_for_len','meal_steps_technique_len',
                   'meal_steps_about_min_range','meal_ingredients_prep_len')) = 5 then 'PASS' else 'FAIL' end;
