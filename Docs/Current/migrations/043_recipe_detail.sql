-- 043_recipe_detail.sql — 1 Dec 2026
-- The full-detail recipe standard (RECIPE_STEP_STYLE.md v2). A library
-- recipe saved to your meals keeps the detail it was written with:
--
-- meal_steps:       how (how to do it), look_for (what success looks like),
--                   technique (a how-to in data/techniques.json),
--                   about_min (rough hands-on minutes, no timer).
-- meal_ingredients: prep ("finely chopped", "drained and rinsed").
--
-- Additive only. The app saves without these until they exist.
-- Safe to run twice.

alter table meal_steps add column if not exists how text;
alter table meal_steps add column if not exists look_for text;
alter table meal_steps add column if not exists technique text;
alter table meal_steps add column if not exists about_min int;

alter table meal_steps drop constraint if exists meal_steps_how_len;
alter table meal_steps add constraint meal_steps_how_len check (how is null or char_length(how) between 1 and 400);
alter table meal_steps drop constraint if exists meal_steps_look_for_len;
alter table meal_steps add constraint meal_steps_look_for_len check (look_for is null or char_length(look_for) between 1 and 400);
alter table meal_steps drop constraint if exists meal_steps_technique_len;
alter table meal_steps add constraint meal_steps_technique_len check (technique is null or char_length(technique) between 1 and 60);
alter table meal_steps drop constraint if exists meal_steps_about_min_range;
alter table meal_steps add constraint meal_steps_about_min_range check (about_min is null or about_min between 1 and 240);

alter table meal_ingredients add column if not exists prep text;
alter table meal_ingredients drop constraint if exists meal_ingredients_prep_len;
alter table meal_ingredients add constraint meal_ingredients_prep_len check (prep is null or char_length(prep) between 1 and 80);
