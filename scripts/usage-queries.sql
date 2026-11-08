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
