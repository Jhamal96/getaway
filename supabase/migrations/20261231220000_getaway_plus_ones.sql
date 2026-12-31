-- Plus ones, cruise guest numbers, payments people report, and offers the organizer shares, with the daily offers list.
-- Everything is kept inside the trip, as before. Run the whole file once. It changes no saved trip.
begin;

create or replace function getaway_v2.small_number(v jsonb) returns int
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'number' and v::text ~ '^[0-9]$' then v::text::int end
$$;

-- What a traveler may save about the people they bring.
create or replace function getaway_v2.clean_guests(v jsonb, p_most int) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', q.name)
      || case when q.g ->> 'vifp' ~ '^[0-9A-Za-z-]{4,20}$' then jsonb_build_object('vifp', q.g ->> 'vifp') else '{}'::jsonb end
      || case when q.g -> 'baby' = 'true'::jsonb then '{"baby":true}'::jsonb else '{}'::jsonb end order by q.n), '[]'::jsonb)
  from (select x.g, x.n, left(btrim(regexp_replace(coalesce(x.g ->> 'name', ''), '\s+', ' ', 'g')), 40) as name, row_number() over (order by x.n) as place
    from jsonb_array_elements(v) with ordinality x(g, n) where jsonb_typeof(x.g) = 'object' and btrim(coalesce(x.g ->> 'name', '')) <> '') q
  where q.place <= p_most
$$;

-- Payments a traveler says they sent. One the organizer has answered cannot be changed or removed by the traveler.
create or replace function getaway_v2.merge_sent(p_old jsonb, p_new jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  with kept as (select o.x, o.n from jsonb_array_elements(case when jsonb_typeof(p_old) = 'array' then p_old else '[]'::jsonb end) with ordinality o(x, n) where o.x ->> 'done' is not null),
  added as (select distinct on (a.x ->> 'id') jsonb_build_object('id', a.x ->> 'id', 'amount', a.x -> 'amount', 'at', a.x ->> 'at',
      'how', case when a.x ->> 'how' in ('venmo', 'cashapp', 'paypal', 'zelle') then a.x ->> 'how' else 'other' end) as x, 1000 + a.n as n
    from jsonb_array_elements(p_new) with ordinality a(x, n)
    where jsonb_typeof(a.x) = 'object' and a.x ->> 'id' ~ '^[A-Za-z0-9_-]{1,40}$' and jsonb_typeof(a.x -> 'amount') = 'number' and a.x ->> 'amount' ~ '^[1-9][0-9]{0,7}$'
      and a.x ->> 'at' ~ '^\d{4}-\d{2}-\d{2}$' and not exists (select 1 from kept where kept.x ->> 'id' = a.x ->> 'id'))
  select coalesce(jsonb_agg(q.x order by q.n), '[]'::jsonb) from (select * from kept union all select * from (select * from added order by n limit 20) l) q
$$;

-- Other travelers see who is coming, never anyone's guest number.
create or replace function getaway_v2.guest_names(v jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', x.g -> 'name') || case when x.g -> 'baby' = 'true'::jsonb then '{"baby":true}'::jsonb else '{}'::jsonb end order by x.n), '[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(v) = 'array' then v else '[]'::jsonb end) with ordinality x(g, n)
$$;

create or replace function getaway_v2.shown_offers(v jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(x.o order by x.n), '[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(v) = 'array' then v else '[]'::jsonb end) with ordinality x(o, n) where x.o -> 'on' is distinct from 'false'::jsonb
$$;

revoke all on function getaway_v2.small_number(jsonb), getaway_v2.clean_guests(jsonb, int), getaway_v2.merge_sent(jsonb, jsonb),
  getaway_v2.guest_names(jsonb), getaway_v2.shown_offers(jsonb) from public, anon, authenticated;

-- Only trips the traveler is on. Other people's payments, guest numbers, gratuity and insurance choices are left out.
create or replace function public.getaway_pin_trips(p_token text, p_seen text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s getaway_v2.traveler_sessions; v_now text; v_trips jsonb;
begin
  select * into s from getaway_v2.traveler_sessions where token_hash = extensions.digest(coalesce(p_token, ''), 'sha256') and expires_at > now();
  if s.person_id is null then return jsonb_build_object('error', 'signed_out'); end if;
  select coalesce(string_agg(t.id::text || t.updated_at::text, ',' order by t.id), '-') into v_now from public.getaway_trips t
    where t.owner_id = s.owner_id and t.cruise_details -> 'planner' -> 'people' ? s.person_id;
  if v_now = p_seen then return jsonb_build_object('seen', v_now); end if;
  select coalesce(jsonb_agg(jsonb_set(jsonb_set(jsonb_set(q.p, '{offers}', getaway_v2.shown_offers(q.p -> 'offers')), '{people}', (
      select jsonb_object_agg(e.key, case when e.key = s.person_id then e.value else jsonb_build_object('status', e.value -> 'status', 'paid', 0, 'guests', getaway_v2.guest_names(e.value -> 'guests'), 'picks', coalesce(
        (select jsonb_object_agg(k.key, case when jsonb_typeof(k.value) = 'object' then k.value - 'tips' - 'ins' else k.value end) from jsonb_each(e.value -> 'picks') k), '{}'::jsonb)) end)
      from jsonb_each(q.p -> 'people') e)),
    '{names}', (select coalesce(jsonb_object_agg(n.key, n.value), '{}'::jsonb) from jsonb_each(coalesce(q.p -> 'names', '{}'::jsonb)) n where (q.p -> 'people') ? n.key))), '[]'::jsonb)
    into v_trips from public.getaway_trips t cross join lateral (select t.cruise_details -> 'planner' as p) q
    where t.owner_id = s.owner_id and q.p -> 'people' ? s.person_id;
  return jsonb_build_object('seen', v_now, 'trips', v_trips);
end $$;

-- A traveler can change only their own answer, choices, guests and guest number. Pages from before this change send no p_about, and nothing about guests changes then.
drop function if exists public.getaway_pin_save(text, text, text, jsonb);
create or replace function public.getaway_pin_save(p_token text, p_trip text, p_status text, p_picks jsonb, p_about jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s getaway_v2.traveler_sessions; v_id uuid; p jsonb; mine jsonb; clean jsonb := '{}'::jsonb; it jsonb; k text; v jsonb; q record;
  v_room text; v_mate text; theirs jsonb; v_guests jsonb;
begin
  select * into s from getaway_v2.traveler_sessions where token_hash = extensions.digest(coalesce(p_token, ''), 'sha256') and expires_at > now();
  if s.person_id is null then return jsonb_build_object('error', 'signed_out'); end if;
  select t.id, t.cruise_details -> 'planner' into v_id, p from public.getaway_trips t
    where t.owner_id = s.owner_id and t.cruise_details -> 'planner' ->> 'id' = p_trip and t.cruise_details -> 'planner' -> 'people' ? s.person_id for update;
  if v_id is null then return jsonb_build_object('error', 'no_trip'); end if;
  mine := p -> 'people' -> s.person_id;
  if p_status in ('in', 'maybe', 'out') then mine := jsonb_set(mine, '{status}', to_jsonb(p_status)); end if;
  if jsonb_typeof(p_about) = 'object' then
    if jsonb_typeof(p_about -> 'guests') = 'array' then
      mine := jsonb_set(mine, '{guests}', getaway_v2.clean_guests(p_about -> 'guests', greatest(
        least(7, coalesce(getaway_v2.small_number(mine -> 'plus'), getaway_v2.small_number(p -> 'plus'), 0)),
        case when jsonb_typeof(mine -> 'guests') = 'array' then jsonb_array_length(mine -> 'guests') else 0 end)));
    end if;
    if p_about ->> 'vifp' ~ '^([0-9A-Za-z-]{4,20})?$' then mine := jsonb_set(mine, '{vifp}', to_jsonb(p_about ->> 'vifp')); end if;
    if jsonb_typeof(p_about -> 'sent') = 'array' then mine := jsonb_set(mine, '{sent}', getaway_v2.merge_sent(mine -> 'sent', p_about -> 'sent')); end if;
  end if;
  v_guests := case when jsonb_typeof(mine -> 'guests') = 'array' then mine -> 'guests' else '[]'::jsonb end;
  for it in select value from jsonb_array_elements(p -> 'items') loop
    k := it ->> 'id'; v := p_picks -> k; v_mate := null;
    if it ->> 'kind' <> 'cruise' then
      if jsonb_typeof(v) = 'boolean' and (it ->> 'kind' = 'activity' or v = 'false'::jsonb) then clean := clean || jsonb_build_object(k, v); end if;
      continue;
    end if;
    if v = 'false'::jsonb then clean := clean || jsonb_build_object(k, false);
    elsif jsonb_typeof(v) = 'object' then
      select r ->> 'id' into v_room from jsonb_array_elements(it -> 'rooms') r where r ->> 'id' = v ->> 'room' limit 1;
      -- Someone who brings guests fills the room with them, so there is no roommate to link.
      v_mate := case when v_guests = '[]'::jsonb then v ->> 'mate' end;
      if v_mate is not null and v_mate <> 'solo' then
        theirs := p -> 'people' -> v_mate;
        if v_mate = s.person_id or theirs is null or theirs ->> 'status' not in ('in', 'maybe') or theirs -> 'picks' -> k = 'false'::jsonb
          or coalesce(theirs -> 'guests', '[]'::jsonb) <> '[]'::jsonb
          or coalesce(theirs -> 'picks' -> k ->> 'mate', s.person_id) <> s.person_id then v_mate := null;
        else
          v_room := coalesce(theirs -> 'picks' -> k ->> 'room', v_room);
          p := jsonb_set(p, array['people', v_mate, 'picks'], coalesce(theirs -> 'picks', '{}'::jsonb) || jsonb_build_object(k,
            coalesce(theirs -> 'picks' -> k, '{}'::jsonb) || jsonb_build_object('mate', s.person_id, 'room', v_room)));
        end if;
      end if;
      clean := clean || jsonb_build_object(k, jsonb_build_object('room', v_room, 'mate', v_mate)
        || case when v -> 'tips' = 'true'::jsonb then '{"tips":true}'::jsonb else '{}'::jsonb end
        || case when v -> 'ins' = 'true'::jsonb then '{"ins":true}'::jsonb else '{}'::jsonb end);
    end if;
    -- Anyone who was sharing with this traveler and no longer is needs a roommate again.
    for q in select e.key from jsonb_each(p -> 'people') e where e.key <> s.person_id and e.key is distinct from v_mate and e.value -> 'picks' -> k ->> 'mate' = s.person_id loop
      p := jsonb_set(p, array['people', q.key, 'picks', k, 'mate'], 'null'::jsonb);
    end loop;
  end loop;
  p := jsonb_set(p, array['people', s.person_id], mine || jsonb_build_object('picks', clean));
  update public.getaway_trips set cruise_details = jsonb_set(cruise_details, '{planner}', p), updated_at = now() where id = v_id;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.getaway_pin_save(text, text, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.getaway_pin_save(text, text, text, jsonb, jsonb) to anon, authenticated;

-- The list of current offers, refreshed every day. One row, the same for every trip, nothing private. Pages can only read it.
create table if not exists public.getaway_offers (
  only_row boolean primary key default true check (only_row),
  feed jsonb not null check (jsonb_typeof(feed -> 'list') = 'array' and feed ->> 'on' ~ '^\d{4}-\d{2}-\d{2}$'),
  updated_at timestamptz not null default now()
);
alter table public.getaway_offers enable row level security;
drop policy if exists "Anyone can read the offers" on public.getaway_offers;
create policy "Anyone can read the offers" on public.getaway_offers for select to anon, authenticated using (true);
revoke all on public.getaway_offers from public, anon, authenticated;
grant select on public.getaway_offers to anon, authenticated;

notify pgrst, 'reload schema';
commit;
