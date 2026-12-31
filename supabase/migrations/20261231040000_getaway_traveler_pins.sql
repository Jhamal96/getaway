-- Traveler PINs and trip share links for the planner.
-- The tables sit in a schema the API does not expose, and are only reached through the functions below.
-- A PIN is kept as a keyed hash, a sign-in token as a hash. Neither can be read back.

create table getaway_v2.pin_key (
  only_row boolean primary key default true check (only_row),
  secret bytea not null default extensions.gen_random_bytes(32)
);
insert into getaway_v2.pin_key default values;

create table getaway_v2.traveler_pins (
  owner_id uuid not null references auth.users(id) on delete cascade,
  person_id text not null check (person_id ~ '^[A-Za-z0-9_-]{1,40}$'),
  pin_hash bytea not null unique,
  set_at timestamptz not null default now(),
  used_at timestamptz,
  primary key (owner_id, person_id)
);

create table getaway_v2.traveler_sessions (
  token_hash bytea primary key,
  owner_id uuid not null,
  person_id text not null,
  expires_at timestamptz not null default now() + interval '90 days',
  foreign key (owner_id, person_id) references getaway_v2.traveler_pins(owner_id, person_id) on delete cascade
);
create index traveler_sessions_person on getaway_v2.traveler_sessions (owner_id, person_id);

create table getaway_v2.pin_tries (
  id bigint generated always as identity primary key,
  tried_at timestamptz not null default now(),
  visitor bytea not null
);
create index pin_tries_at on getaway_v2.pin_tries (tried_at);

create table getaway_v2.trip_links (
  trip_id uuid primary key references public.getaway_trips(id) on delete cascade,
  link_key text not null unique,
  created_at timestamptz not null default now()
);

alter table getaway_v2.pin_key enable row level security;
alter table getaway_v2.traveler_pins enable row level security;
alter table getaway_v2.traveler_sessions enable row level security;
alter table getaway_v2.pin_tries enable row level security;
alter table getaway_v2.trip_links enable row level security;
revoke all on getaway_v2.pin_key, getaway_v2.traveler_pins, getaway_v2.traveler_sessions, getaway_v2.pin_tries, getaway_v2.trip_links from public, anon, authenticated;

create function getaway_v2.pin_scramble(p text) returns bytea
language sql stable security definer set search_path = '' as $$
  select extensions.hmac(convert_to(p, 'UTF8'), (select secret from getaway_v2.pin_key), 'sha256')
$$;

-- The visitor's address, hashed. It is only used to slow down guessing and is dropped after a day.
create function getaway_v2.pin_visitor() returns bytea
language sql stable security definer set search_path = '' as $$
  select getaway_v2.pin_scramble('ip:' || coalesce(
    nullif(current_setting('request.headers', true), '')::json ->> 'cf-connecting-ip',
    split_part(nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for', ',', 1), 'unknown'))
$$;

-- Eight wrong tries in 15 minutes stop one visitor. 200 in a day stop everyone from typing PINs; people already signed in stay in.
create function getaway_v2.pin_blocked() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(74011);
  delete from getaway_v2.pin_tries where tried_at < now() - interval '1 day';
  return (select count(*) from getaway_v2.pin_tries where visitor = getaway_v2.pin_visitor() and tried_at > now() - interval '15 minutes') >= 8
    or (select count(*) from getaway_v2.pin_tries) >= 200;
end $$;

create function getaway_v2.pin_weak(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p is null or p !~ '^[0-9]{6}$' or p ~ '^(.)\1+$' or strpos('01234567890', p) > 0 or strpos('09876543210', p) > 0
$$;

create function getaway_v2.traveler_enter(p_owner uuid, p_person text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  delete from getaway_v2.traveler_sessions where expires_at < now();
  insert into getaway_v2.traveler_sessions (token_hash, owner_id, person_id)
    values (extensions.digest(v_token, 'sha256'), p_owner, p_person);
  update getaway_v2.traveler_pins set used_at = now() where owner_id = p_owner and person_id = p_person;
  return v_token;
end $$;

create function getaway_v2.traveler_name(p_owner uuid, p_person text) returns text
language sql stable security definer set search_path = '' as $$
  select t.cruise_details -> 'planner' -> 'names' -> p_person ->> 'name' from public.getaway_trips t
  where t.owner_id = p_owner and t.cruise_details -> 'planner' -> 'people' ? p_person
  order by t.updated_at desc limit 1
$$;

revoke all on function getaway_v2.pin_scramble(text), getaway_v2.pin_visitor(), getaway_v2.pin_blocked(), getaway_v2.pin_weak(text),
  getaway_v2.traveler_enter(uuid, text), getaway_v2.traveler_name(uuid, text) from public, anon, authenticated;

-- For travelers -------------------------------------------------------------------------------------------------

create function public.getaway_pin_open(p_pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v getaway_v2.traveler_pins; v_name text;
begin
  if getaway_v2.pin_blocked() then return jsonb_build_object('error', 'wait'); end if;
  if p_pin ~ '^[0-9]{6}$' then
    select * into v from getaway_v2.traveler_pins where pin_hash = getaway_v2.pin_scramble(p_pin);
  end if;
  if v.person_id is null then
    insert into getaway_v2.pin_tries (visitor) values (getaway_v2.pin_visitor());
    return jsonb_build_object('error', 'wrong');
  end if;
  v_name := getaway_v2.traveler_name(v.owner_id, v.person_id);
  if v_name is null then return jsonb_build_object('error', 'no_trip'); end if;
  return jsonb_build_object('person', v.person_id, 'name', v_name, 'token', getaway_v2.traveler_enter(v.owner_id, v.person_id));
end $$;

-- What a share link shows before anyone has a PIN: the trip's name, dates and cover, and the names still to be claimed.
create function public.getaway_invite(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('trip', p ->> 'name', 'place', p ->> 'place', 'start', p ->> 'start', 'end', p ->> 'end', 'img', p ->> 'img',
    'host', p -> 'names' -> (p ->> 'owner') ->> 'name',
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', k, 'name', p -> 'names' -> k ->> 'name') order by (p -> 'names' -> k ->> 'n')::numeric nulls last)
      from jsonb_object_keys(p -> 'people') k
      where k <> p ->> 'owner' and p -> 'names' -> k ->> 'name' is not null
        and not exists (select 1 from getaway_v2.traveler_pins x where x.owner_id = t.owner_id and x.person_id = k)), '[]'::jsonb))
  from getaway_v2.trip_links l join public.getaway_trips t on t.id = l.trip_id
  cross join lateral (select t.cruise_details -> 'planner' as p) q
  where l.link_key = p_key and p is not null
$$;

-- Claims a name on the trip, or adds a new one, and gives it the PIN the visitor chose.
create function public.getaway_invite_claim(p_key text, p_person text, p_name text, p_pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_trip uuid; v_owner uuid; p jsonb; v_person text := p_person; v_name text; v_hash bytea;
begin
  if getaway_v2.pin_blocked() then return jsonb_build_object('error', 'wait'); end if;
  select t.id, t.owner_id, t.cruise_details -> 'planner' into v_trip, v_owner, p
    from getaway_v2.trip_links l join public.getaway_trips t on t.id = l.trip_id where l.link_key = p_key for update of t;
  if p is null then
    insert into getaway_v2.pin_tries (visitor) values (getaway_v2.pin_visitor());
    return jsonb_build_object('error', 'link');
  end if;
  if getaway_v2.pin_weak(p_pin) then return jsonb_build_object('error', 'weak'); end if;
  v_hash := getaway_v2.pin_scramble(p_pin);
  if exists (select 1 from getaway_v2.traveler_pins where pin_hash = v_hash) then
    -- Counted as a wrong try, so this answer cannot be used to search for other people's PINs.
    insert into getaway_v2.pin_tries (visitor) values (getaway_v2.pin_visitor());
    return jsonb_build_object('error', 'other_pin');
  end if;
  if v_person is not null then
    v_name := p -> 'names' -> v_person ->> 'name';
    if v_person = p ->> 'owner' or not (p -> 'people') ? v_person or v_name is null
      or exists (select 1 from getaway_v2.traveler_pins where owner_id = v_owner and person_id = v_person) then
      return jsonb_build_object('error', 'taken');
    end if;
  else
    v_name := left(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), 40);
    if v_name = '' then return jsonb_build_object('error', 'name'); end if;
    if (select count(*) from jsonb_object_keys(p -> 'people')) >= 40 then return jsonb_build_object('error', 'full'); end if;
    if exists (select 1 from jsonb_each(coalesce(p -> 'names', '{}'::jsonb)) n where lower(n.value ->> 'name') = lower(v_name) and (p -> 'people') ? n.key) then
      return jsonb_build_object('error', 'same_name');
    end if;
    v_person := 'j' || encode(extensions.gen_random_bytes(6), 'hex');
    p := jsonb_set(p, array['people', v_person], '{"status":"asked","paid":0,"picks":{}}'::jsonb);
    p := jsonb_set(p, '{names}', coalesce(p -> 'names', '{}'::jsonb) || jsonb_build_object(v_person, jsonb_build_object('name', v_name,
      'n', (select coalesce(max((n.value ->> 'n')::numeric), 0) + 1 from jsonb_each(coalesce(p -> 'names', '{}'::jsonb)) n))));
    update public.getaway_trips set cruise_details = jsonb_set(cruise_details, '{planner}', p), updated_at = now() where id = v_trip;
  end if;
  insert into getaway_v2.traveler_pins (owner_id, person_id, pin_hash) values (v_owner, v_person, v_hash);
  return jsonb_build_object('person', v_person, 'name', v_name, 'token', getaway_v2.traveler_enter(v_owner, v_person));
end $$;

-- Only trips the traveler is on. Other people's payments, gratuity and insurance choices are left out.
create function public.getaway_pin_trips(p_token text, p_seen text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s getaway_v2.traveler_sessions; v_now text; v_trips jsonb;
begin
  select * into s from getaway_v2.traveler_sessions where token_hash = extensions.digest(coalesce(p_token, ''), 'sha256') and expires_at > now();
  if s.person_id is null then return jsonb_build_object('error', 'signed_out'); end if;
  select coalesce(string_agg(t.id::text || t.updated_at::text, ',' order by t.id), '-') into v_now from public.getaway_trips t
    where t.owner_id = s.owner_id and t.cruise_details -> 'planner' -> 'people' ? s.person_id;
  if v_now = p_seen then return jsonb_build_object('seen', v_now); end if;
  select coalesce(jsonb_agg(jsonb_set(jsonb_set(q.p, '{people}', (
      select jsonb_object_agg(e.key, case when e.key = s.person_id then e.value else jsonb_build_object('status', e.value -> 'status', 'paid', 0, 'picks', coalesce(
        (select jsonb_object_agg(k.key, case when jsonb_typeof(k.value) = 'object' then k.value - 'tips' - 'ins' else k.value end) from jsonb_each(e.value -> 'picks') k), '{}'::jsonb)) end)
      from jsonb_each(q.p -> 'people') e)),
    '{names}', (select coalesce(jsonb_object_agg(n.key, n.value), '{}'::jsonb) from jsonb_each(coalesce(q.p -> 'names', '{}'::jsonb)) n where (q.p -> 'people') ? n.key))), '[]'::jsonb)
    into v_trips from public.getaway_trips t cross join lateral (select t.cruise_details -> 'planner' as p) q
    where t.owner_id = s.owner_id and q.p -> 'people' ? s.person_id;
  return jsonb_build_object('seen', v_now, 'trips', v_trips);
end $$;

-- A traveler can change only their own answer and choices. Sharing a stateroom links both people, and only with someone who is free.
create function public.getaway_pin_save(p_token text, p_trip text, p_status text, p_picks jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s getaway_v2.traveler_sessions; v_id uuid; p jsonb; mine jsonb; clean jsonb := '{}'::jsonb; it jsonb; k text; v jsonb; q record;
  v_room text; v_mate text; theirs jsonb;
begin
  select * into s from getaway_v2.traveler_sessions where token_hash = extensions.digest(coalesce(p_token, ''), 'sha256') and expires_at > now();
  if s.person_id is null then return jsonb_build_object('error', 'signed_out'); end if;
  select t.id, t.cruise_details -> 'planner' into v_id, p from public.getaway_trips t
    where t.owner_id = s.owner_id and t.cruise_details -> 'planner' ->> 'id' = p_trip and t.cruise_details -> 'planner' -> 'people' ? s.person_id for update;
  if v_id is null then return jsonb_build_object('error', 'no_trip'); end if;
  mine := p -> 'people' -> s.person_id;
  if p_status in ('in', 'maybe', 'out') then mine := jsonb_set(mine, '{status}', to_jsonb(p_status)); end if;
  for it in select value from jsonb_array_elements(p -> 'items') loop
    k := it ->> 'id'; v := p_picks -> k; v_mate := null;
    if it ->> 'kind' <> 'cruise' then
      if jsonb_typeof(v) = 'boolean' and (it ->> 'kind' = 'activity' or v = 'false'::jsonb) then clean := clean || jsonb_build_object(k, v); end if;
      continue;
    end if;
    if v = 'false'::jsonb then clean := clean || jsonb_build_object(k, false);
    elsif jsonb_typeof(v) = 'object' then
      select r ->> 'id' into v_room from jsonb_array_elements(it -> 'rooms') r where r ->> 'id' = v ->> 'room' limit 1;
      v_mate := v ->> 'mate';
      if v_mate is not null and v_mate <> 'solo' then
        theirs := p -> 'people' -> v_mate;
        if v_mate = s.person_id or theirs is null or theirs ->> 'status' not in ('in', 'maybe') or theirs -> 'picks' -> k = 'false'::jsonb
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

create function public.getaway_pin_close(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from getaway_v2.traveler_sessions where token_hash = extensions.digest(coalesce(p_token, ''), 'sha256')
$$;

-- For the organizer ---------------------------------------------------------------------------------------------

create function public.getaway_share_link(p_trip text, p_new boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_key text;
begin
  select id into v_id from public.getaway_trips where owner_id = (select auth.uid()) and cruise_details -> 'planner' ->> 'id' = p_trip limit 1;
  if v_id is null then return null; end if;
  insert into getaway_v2.trip_links as l (trip_id, link_key) values (v_id, encode(extensions.gen_random_bytes(12), 'hex'))
    on conflict (trip_id) do update set link_key = case when p_new then excluded.link_key else l.link_key end
    returning l.link_key into v_key;
  return v_key;
end $$;

create function public.getaway_pin_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(person_id, jsonb_build_object('at', set_at, 'used', used_at)), '{}'::jsonb)
  from getaway_v2.traveler_pins where owner_id = (select auth.uid())
$$;

create function public.getaway_pin_set(p_person text, p_pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_hash bytea;
begin
  if v_me is null or getaway_v2.traveler_name(v_me, p_person) is null then return jsonb_build_object('error', 'no_person'); end if;
  if getaway_v2.pin_blocked() then return jsonb_build_object('error', 'wait'); end if;
  if getaway_v2.pin_weak(p_pin) then return jsonb_build_object('error', 'weak'); end if;
  v_hash := getaway_v2.pin_scramble(p_pin);
  if exists (select 1 from getaway_v2.traveler_pins where pin_hash = v_hash and (owner_id, person_id) <> (v_me, p_person)) then
    insert into getaway_v2.pin_tries (visitor) values (getaway_v2.pin_visitor());
    return jsonb_build_object('error', 'other_pin');
  end if;
  delete from getaway_v2.traveler_sessions where owner_id = v_me and person_id = p_person;
  insert into getaway_v2.traveler_pins (owner_id, person_id, pin_hash) values (v_me, p_person, v_hash)
    on conflict (owner_id, person_id) do update set pin_hash = excluded.pin_hash, set_at = now(), used_at = null;
  return jsonb_build_object('ok', true);
end $$;

create function public.getaway_pin_clear(p_person text) returns void
language sql security definer set search_path = '' as $$
  delete from getaway_v2.traveler_pins where owner_id = (select auth.uid()) and person_id = p_person
$$;

revoke all on function public.getaway_pin_open(text), public.getaway_invite(text), public.getaway_invite_claim(text, text, text, text), public.getaway_pin_trips(text, text),
  public.getaway_pin_save(text, text, text, jsonb), public.getaway_pin_close(text), public.getaway_share_link(text, boolean), public.getaway_pin_list(),
  public.getaway_pin_set(text, text), public.getaway_pin_clear(text) from public, anon, authenticated;
grant execute on function public.getaway_pin_open(text), public.getaway_invite(text), public.getaway_invite_claim(text, text, text, text), public.getaway_pin_trips(text, text),
  public.getaway_pin_save(text, text, text, jsonb), public.getaway_pin_close(text) to anon, authenticated;
grant execute on function public.getaway_share_link(text, boolean), public.getaway_pin_list(), public.getaway_pin_set(text, text), public.getaway_pin_clear(text) to authenticated;
