-- Docs/Current/migrations/033_text_size.sql
-- Home-OS schema revision 33 — 28 Nov 2026
--
-- CONFIRM THE PROJECT IS "Home OS". No outer BEGIN/COMMIT.
--
-- Text size, a fifth display preference beside theme, contrast, brightness
-- and spacing. Settings has said "Themes, text size and your account" for
-- months, and there was no text size. Graeme, 28 Nov 2026: "I can't find
-- how to change size of text in settings."
--
-- Every type size in the app is in rem, so one root size scales all of it:
--   standard 100%, large 115%, largest 130%.
-- Phone zoom and the phone's own font size still work on top of this.
-- Until this runs, the choice is kept on the phone only.

alter table user_settings add column if not exists text_size text
  not null default 'standard'
  check (text_size in ('standard', 'large', 'largest'));

comment on column user_settings.text_size is
  'Text size: standard, large (115%) or largest (130%). Scales every rem size.';
