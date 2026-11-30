-- Docs/Current/migrations/ALL_MIGRATIONS_VERIFY.sql — 28 Nov 2026 v2
-- v2: shows only failures. "Success. No rows returned" = every migration in.
-- First run 28 Nov 2026: only 016 failed (onboarded_at); re-run, then clean.
-- For every documented column, not just each migration's markers, see
-- SCHEMA_VERIFY.sql.
-- One check for every migration, 001 to 033. Read-only: it changes nothing.
-- Run in the "Home OS" project (not Alongside-Learn). One row per migration:
-- PASS, or FAIL with what is missing. One statement, because the editor
-- shows only the last statement's result.

with expected(step, kind, obj, detail) as (values
  ('001 base tables', 'table', 'exercises', null),
  ('001 base tables', 'table', 'exercise_logs', null),
  ('001 base tables', 'table', 'chore_projects', null),
  ('001 base tables', 'table', 'chore_tasks', null),
  ('001 base tables', 'table', 'calendar_events', null),
  ('001 base tables', 'table', 'weight_logs', null),
  ('001 base tables', 'table', 'water_logs', null),
  ('001 base tables', 'table', 'foods', null),
  ('001 base tables', 'table', 'meals', null),
  ('001 base tables', 'table', 'meal_ingredients', null),
  ('001 base tables', 'table', 'weekly_meal_plan', null),
  ('001 base tables', 'table', 'pantry_stock', null),
  ('001 base tables', 'table', 'shopping_list_items', null),
  ('001 base tables', 'table', 'holidays', null),
  ('001 base tables', 'table', 'holiday_checklist_items', null),
  ('001 base tables', 'table', 'holiday_purchase_items', null),
  ('001 base tables', 'table', 'user_settings', null),
  ('001 base tables', 'function', 'set_updated_at', null),
  ('003 shopping revision', 'column', 'foods', 'category'),
  ('003 shopping revision', 'column', 'pantry_stock', 'unit'),
  ('003 shopping revision', 'column', 'shopping_list_items', 'unit'),
  ('003 shopping revision', 'column', 'pantry_stock', 'last_restocked'),
  ('004 recipe units', 'column', 'meal_ingredients', 'unit'),
  ('004 recipe units', 'column', 'foods', 'grams_per_ml'),
  ('004 recipe units', 'column', 'foods', 'grams_per_item'),
  ('005 occurrences', 'table', 'chore_task_completions', null),
  ('005 occurrences', 'column', 'meals', 'is_favourite'),
  ('005 occurrences', 'column', 'meals', 'meal_type'),
  ('006 holiday to-dos', 'column', 'holiday_checklist_items', 'kind'),
  ('006b household library', 'column', 'meals', 'method'),
  ('006b household library', 'column', 'meals', 'prep_minutes'),
  ('006b household library', 'column', 'meals', 'cook_minutes'),
  ('006b household library', 'column', 'meal_ingredients', 'display_text'),
  ('006b household library', 'column', 'meal_ingredients', 'component_meal_id'),
  ('007 pantry use-by', 'column', 'pantry_stock', 'use_by'),
  ('008 households', 'table', 'households', null),
  ('008 households', 'table', 'household_members', null),
  ('008 households', 'column', 'meals', 'household_id'),
  ('008 households', 'column', 'foods', 'household_id'),
  ('008 households', 'function', 'my_household_ids', null),
  ('008 households', 'function', 'my_household_id', null),
  ('008 households', 'function', 'handle_new_user', null),
  ('009 pack labels', 'column', 'foods', 'item_label'),
  ('010 reference source', 'check', 'foods_source_check', 'reference'),
  ('011 meal steps', 'table', 'meal_steps', null),
  ('011 meal steps', 'column', 'meals', 'method_note'),
  ('012 ingredient options', 'column', 'meal_ingredients', 'option_group'),
  ('012 ingredient options', 'column', 'meal_ingredients', 'is_selected'),
  ('012 ingredient options', 'column', 'meal_ingredients', 'option_label'),
  ('013 plan members', 'column', 'weekly_meal_plan', 'member_ids'),
  ('014 recipe library', 'column', 'meals', 'cuisine'),
  ('014 recipe library', 'column', 'meals', 'budget_tier'),
  ('014 recipe library', 'column', 'meals', 'default_slot'),
  ('014 recipe library', 'column', 'meals', 'dietary_tags'),
  ('014 recipe library', 'column', 'meals', 'library_ref'),
  ('015 density', 'column', 'user_settings', 'density'),
  ('016 onboarding', 'column', 'user_settings', 'onboarded_at'),
  ('017 reorder points', 'column', 'pantry_stock', 'reorder_at'),
  ('018 pantry level', 'column', 'pantry_stock', 'level'),
  ('019 household invites', 'table', 'household_invites', null),
  ('019 household invites', 'column', 'pantry_stock', 'level_set_at'),
  ('019 household invites', 'function', 'redeem_household_invite', null),
  ('020 focus areas', 'column', 'user_settings', 'focus_areas'),
  ('021 prices', 'column', 'foods', 'typical_price'),
  ('021 prices', 'column', 'foods', 'price_updated_at'),
  ('022 rotation mode', 'column', 'user_settings', 'rotation_mode'),
  ('023 pantry repair', 'column', 'pantry_stock', 'reorder_at'),
  ('023 pantry repair', 'column', 'pantry_stock', 'level'),
  ('023 pantry repair', 'column', 'pantry_stock', 'level_set_at'),
  ('024 plan weeks', 'column', 'weekly_meal_plan', 'week_start'),
  ('025 recipe notes', 'table', 'recipe_library_notes', null),
  ('025 recipe notes', 'table', 'planning_notes', null),
  ('026 kitchen rebuild', 'column', 'foods', 'fibre_g'),
  ('026 kitchen rebuild', 'column', 'foods', 'shelf'),
  ('026 kitchen rebuild', 'column', 'user_settings', 'show_nutrition'),
  ('026 kitchen rebuild', 'column', 'user_settings', 'nutrition_targets'),
  ('026 kitchen rebuild', 'column', 'weekly_meal_plan', 'is_leftover'),
  ('026 kitchen rebuild', 'column', 'weekly_meal_plan', 'eaten_at'),
  ('026 kitchen rebuild', 'column', 'meals', 'course'),
  ('027 recipe source', 'column', 'meals', 'source_url'),
  ('028 hearth', 'table', 'household_entitlements', null),
  ('029 shop favourites', 'table', 'shop_favourites', null),
  ('030 week shapes', 'table', 'week_shapes', null),
  ('031 ai imports', 'table', 'ai_imports', null),
  ('032 upkeep', 'table', 'upkeep_jobs', null),
  ('032 upkeep', 'table', 'upkeep_done', null),
  ('032 upkeep', 'column', 'upkeep_jobs', 'months'),
  ('033 text size', 'column', 'user_settings', 'text_size'),
  ('035 lists', 'table', 'plan_lists', null),
  ('035 lists', 'table', 'plan_list_items', null),
  ('035 lists', 'column', 'plan_list_items', 'placed_entry_id'),
  ('036 cooked', 'column', 'plan_list_items', 'kept'),
  ('036 cooked', 'column', 'plan_list_items', 'use_by'),
  ('037 household', 'column', 'plan_lists', 'visibility'),
  ('037 household', 'column', 'plan_list_items', 'done'),
  ('037 household', 'function', 'can_see_plan_list', null),
  ('037 household', 'table', 'prep_done', null),
  ('037 household', 'table', 'shop_trips', null),
  ('037 household', 'table', 'shop_trip_moves', null),
  ('038 claims', 'column', 'weekly_meal_plan', 'cook_member_id'),
  ('038 claims', 'column', 'shop_trips', 'shopper_member_id'),
  ('039 upkeep moves', 'table', 'upkeep_moves', null)
),
found as (
  select e.*,
    case e.kind
      when 'table' then to_regclass('public.' || e.obj) is not null
      when 'column' then exists (
        select 1 from information_schema.columns c
         where c.table_schema = 'public' and c.table_name = e.obj and c.column_name = e.detail)
      when 'function' then exists (
        select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname = e.obj)
      when 'check' then exists (
        select 1 from information_schema.check_constraints k
         where k.constraint_name = e.obj and k.check_clause like '%' || e.detail || '%')
    end as ok
  from expected e
)
select step as migration,
       'FAIL' as result,
       string_agg(case when not ok then coalesce(obj || '.' || detail, obj) end, ', ') as missing
from found
group by step
having not bool_and(ok)
order by step;
