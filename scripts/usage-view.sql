-- "friends_activity": the usage notes (table "events") in plain words, newest first.
-- Run this in Supabase → SQL Editor → Run (again after it changes: new columns go at the end). Then open Table Editor → friends_activity (it updates by itself).
--
-- A view stores nothing: it's a saved way of looking at "events".
-- security_invoker: it follows the table's own access rules (RLS), so the public API can't read it;
-- you see it in the dashboard, and our server keeps writing to "events" as before.

create or replace view public.friends_activity
with (security_invoker = true) as
select
  id,
  to_char(created_at at time zone 'Asia/Tbilisi', 'DD Mon HH24:MI:SS') as time,
  left(visit, 6) as visit,
  case type
    when 'open' then case data->>'page' when '/' then 'Opened Home' else 'Opened chat' end
    when 'tap' then 'Tapped ' || case data->>'what'
      when 'directions' then 'Directions'
      when 'map' then 'the map'
      when 'alternative' then 'an alternative'
      when 'reviews' then 'What people say'
      when 'google_reviews' then 'Google reviews'
      when 'after' then 'After this'
      when 'event' then 'the event link'
      when 'suggestion' then 'a Home chip'
      when 'talk' then 'the talk button'
      when 'back' then 'Back to ...'
      else data->>'what'
    end
    when 'turn' then case
      when (data->>'showAnother')::boolean then 'Show another'
      when (data->>'voice')::boolean then 'Said (voice)'
      else 'Typed / chip'
    end
  end as action,
  case when type = 'turn' then data->>'text' end as user_said,
  case when type = 'turn' then data->>'reply' end as spotly_reply,
  coalesce(data->>'main', data->>'place') as place,
  case when type = 'turn' then array_to_string(array(select jsonb_array_elements_text(data->'alternatives')), ', ') end as alternatives,
  case when type = 'turn' then nullif(data->>'question', '') end as asked_back,
  case when type = 'turn' then nullif(data->>'nudge', '') end as nudge,
  -- How long the answer took and which AI model gave it (added 2026-11-09; older rows are empty).
  -- "tries": every model tried on the way, e.g. "gemini-3.5-flash busy 15.0s, gemini-3.8-flash ok 8.2s"
  (data->>'seconds')::numeric as seconds,
  data->>'model' as model,
  data->>'tries' as tries,
  -- The event shown on the main card today, if any (added 2026-11-10)
  data->>'event' as event,
  -- The same on every visit from one browser (added 2026-11-15), to see who comes back
  left(data->>'browser', 6) as browser
from public.events
order by id desc;

-- Only the dashboard (and our server) may read it, never the public API
revoke all on public.friends_activity from anon, authenticated;
