-- 048_shopping_days.sql — 15 Dec 2026
-- Revision 48. Up to four shopping days.
--
-- Graeme, 15 Dec 2026: "I want to be able to set simply a day for shopping.
-- Eg, Saturday 19th, Tuesday 22nd December." A shopping day is just a date
-- now (data/shopTrips.js v5), and a household can have up to four, as
-- Christmas often needs. Until this runs, the household shares the first
-- two days and the phone keeps the rest.
--
-- Run in the "Home OS" project (not Alongside-Learn). No BEGIN/COMMIT.
-- Safe to run more than once.

alter table shop_trips drop constraint if exists shop_trips_position_check;
alter table shop_trips add constraint shop_trips_position_check check (position between 0 and 3);

alter table shop_trip_moves drop constraint if exists shop_trip_moves_trip_check;
alter table shop_trip_moves add constraint shop_trip_moves_trip_check check (trip between 0 and 3);
