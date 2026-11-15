-- Usage notes from friends' tests (table "events", see lib/usage-log.ts).
-- Copy one query into Supabase → SQL Editor → Run.

-- 1. Everything, newest first, with Tbilisi time
select created_at at time zone 'Asia/Tbilisi' as time,
       visit, type,
       data->>'text' as said,
       data->>'main' as shown,
       data->>'what' as tapped,
       data->>'place' as place
from events
order by id desc;

-- 2. Only what people asked, and which place Spotly showed
select created_at at time zone 'Asia/Tbilisi' as time,
       data->>'text' as said,
       data->>'voice' as voice,
       data->>'main' as shown,
       data->>'question' as asked_back
from events
where type = 'turn'
order by id desc;

-- 3. Counts: how many visits, messages and taps of each kind
select coalesce(data->>'what', type) as what, count(*) as times, count(distinct visit) as visits
from events
group by 1
order by 2 desc;

-- 4. Who comes back (only visits since 2026-11-15 have a browser ID).
--    One row per browser: on how many different days it used Spotly, how many visits, first and last time.
--    days > 1 = came back on another day.
select left(data->>'browser', 6) as browser,
       count(distinct (created_at at time zone 'Asia/Tbilisi')::date) as days,
       count(distinct visit) as visits,
       count(*) filter (where type = 'turn') as messages,
       to_char(min(created_at) at time zone 'Asia/Tbilisi', 'DD Mon HH24:MI') as first_time,
       to_char(max(created_at) at time zone 'Asia/Tbilisi', 'DD Mon HH24:MI') as last_time
from events
where data ? 'browser'
group by data->>'browser'
order by days desc, visits desc;

-- 5. How many come back, in one line
select count(*) as browsers,
       count(*) filter (where days > 1) as came_back_another_day,
       count(*) filter (where visits > 1) as came_back_at_all
from (
  select data->>'browser' as browser,
         count(distinct (created_at at time zone 'Asia/Tbilisi')::date) as days,
         count(distinct visit) as visits
  from events
  where data ? 'browser'
  group by 1
) per_browser;
