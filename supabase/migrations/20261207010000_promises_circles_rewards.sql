-- Promises, circles and rewards: reasons to come back every week, all year.
--
-- 1. Weekly promise: "I'll show up N times this week". A kept week grows the streak. A missed week is
--    covered once a month by the rest pass; otherwise it puts the streak AT RISK, and one extra workout
--    the next week (a comeback) wins it back. A "life happens" pause (sick, injured, travelling...) takes
--    a week out of the count entirely, up to 6 weeks a year.
-- 2. Circles: up to 6 friends who see each other's week (days shown up, streak), never weights, body or
--    photos. Cheers and nudges, and a circle streak that only grows when everyone keeps their promise.
-- 3. Rewards: Glow points worked out from what she has done (no ledger to drift), levels that unlock
--    share-card themes, a challenge every month, and a free month for bringing a friend who joins.

-- ---------- Weekly promises ----------
create table if not exists weekly_promises (
  user_id uuid not null references profiles on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  days smallint not null check (days between 1 and 7),
  paused boolean not null default false,
  pause_reason text check (pause_reason in ('unwell', 'injury', 'travel', 'family', 'busy', 'other')),
  updated_at timestamptz not null default now(),
  primary key (user_id, week_start)
);
alter table weekly_promises enable row level security;
drop policy if exists own_read on weekly_promises;
create policy own_read on weekly_promises for select to authenticated using (user_id = (select auth.uid()));
grant select on weekly_promises to authenticated;

-- Every week from her first to this one, oldest first, with what was asked, what she did and how it went:
--   kept       she did what she promised
--   comeback   she did one more than promised, the week after a miss, and won the streak back
--   covered    a missed week that a comeback won back
--   passed     a missed week covered by the monthly rest pass
--   paused     a "life happens" week, out of the count
--   at_risk    last week was missed: this week's comeback decides it
--   broken     missed, with no pass and no comeback: the streak ended here
--   missed     missed with no streak running (nothing to protect, nothing asked)
--   open       this week, not done yet
-- Security definer: circles read their members' weeks through it. Never granted to the app directly.
create or replace function private.week_statuses(p_user uuid, p_today date default null)
returns table (week_start date, need int, done int, status text, promised boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  v_tz text; v_default int; v_start date; v_today date; v_this date; v_week date;
  v_weeks date[] := '{}'; v_needs int[] := '{}'; v_dones int[] := '{}'; v_stats text[] := '{}'; v_prom boolean[] := '{}';
  v_used text[] := '{}';
  v_need int; v_done int; v_stat text; v_p weekly_promises%rowtype; v_last_days int;
  v_prev int := 0;  -- index of the last week that was not paused
  v_run int := 0;   -- streak so far
  i int;
begin
  select p.timezone,
         coalesce((select u.days_per_week from user_plans u where u.user_id = p_user and u.is_active), p.weekly_target, 3),
         coalesce((select min(u.starts_on) from user_plans u where u.user_id = p_user), (p.created_at at time zone p.timezone)::date)
    into v_tz, v_default, v_start
    from profiles p where p.id = p_user;
  if v_tz is null then return; end if;
  v_today := coalesce(p_today, (now() at time zone v_tz)::date);
  v_this := date_trunc('week', v_today)::date;
  v_start := least(v_start, v_today);
  v_week := date_trunc('week', v_start)::date;
  v_last_days := v_default;

  while v_week <= v_this loop
    select * into v_p from weekly_promises wp where wp.user_id = p_user and wp.week_start = v_week;
    if found then v_last_days := v_p.days; end if;   -- a promise carries forward until she changes it
    v_need := greatest(1, least(coalesce(v_p.days, v_last_days), (v_week + 7) - greatest(v_week, v_start)));
    select count(*) into v_done from workout_logs w
     where w.user_id = p_user and w.finished_at is not null
       and (w.finished_at at time zone v_tz)::date >= v_week
       and (w.finished_at at time zone v_tz)::date <  v_week + 7;

    if coalesce(v_p.paused, false) then
      v_stat := 'paused';
    else
      -- The week after a miss asks for one more
      if v_prev > 0 and v_stats[v_prev] = 'at_risk' then v_need := least(7, v_need + 1); end if;
      if v_done >= v_need then
        if v_prev > 0 and v_stats[v_prev] = 'at_risk' then
          v_stat := 'comeback';
          v_stats[v_prev] := 'covered';
        else
          v_stat := 'kept';
        end if;
        v_run := v_run + 1;
      elsif v_week = v_this then
        v_stat := 'open';
      elsif v_prev > 0 and v_stats[v_prev] = 'at_risk' then
        -- no comeback: the streak ends, and this week is simply missed
        v_stats[v_prev] := 'broken';
        v_run := 0;
        v_stat := 'missed';
      elsif v_run = 0 then
        v_stat := 'missed';   -- no streak to protect: no pass used, no comeback asked
      elsif not (to_char(v_week, 'YYYY-MM') = any(v_used)) then
        v_stat := 'passed'; v_used := v_used || to_char(v_week, 'YYYY-MM');
      else
        v_stat := 'at_risk';
      end if;
    end if;

    v_weeks := v_weeks || v_week; v_needs := v_needs || v_need; v_dones := v_dones || v_done;
    v_stats := v_stats || v_stat; v_prom := v_prom || (v_p.user_id is not null);
    if v_stat <> 'paused' then v_prev := cardinality(v_stats); end if;
    v_week := v_week + 7;
  end loop;

  -- An at-risk week whose comeback week is over without one is broken (handled above); one whose
  -- comeback week is this week stays at risk.
  for i in 1 .. cardinality(v_weeks) loop
    week_start := v_weeks[i]; need := v_needs[i]; done := v_dones[i]; status := v_stats[i]; promised := v_prom[i];
    return next;
  end loop;
end $$;
revoke all on function private.week_statuses(uuid, date) from public, anon, authenticated;

-- Streak summary for any member (used for herself and, inside circles, for her friends).
create or replace function private.streak_summary(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  r record; v_streak int := 0; v_best int := 0; v_prev_stat text; v_tz text; v_this date;
  v_last timestamptz; v_used text[] := '{}'; v_pauses int; v_any boolean := false;
  v_need int; v_done int; v_stat text; v_promised boolean;
begin
  for r in select * from private.week_statuses(p_user) loop
    if r.status in ('kept', 'comeback') then v_streak := v_streak + 1;
    elsif r.status in ('broken', 'missed') then v_streak := 0;
    end if;
    if r.status = 'passed' then v_used := v_used || to_char(r.week_start, 'YYYY-MM'); end if;
    v_best := greatest(v_best, v_streak);
    -- what last week ended as (this week is the last row, so its own status never counts here)
    v_any := true; v_need := r.need; v_done := r.done; v_stat := r.status; v_promised := r.promised;
  end loop;
  if not v_any then return null; end if;
  select status into v_prev_stat from private.week_statuses(p_user)
   where status not in ('paused', 'open') and week_start < date_trunc('week', (now() at time zone (select timezone from profiles where id = p_user))::date)::date
   order by week_start desc limit 1;
  select timezone into v_tz from profiles where id = p_user;
  v_this := date_trunc('week', (now() at time zone v_tz)::date)::date;
  select max(finished_at) into v_last from workout_logs where user_id = p_user and finished_at is not null;
  select count(*) into v_pauses from weekly_promises
   where user_id = p_user and paused and extract(year from week_start) = extract(year from v_this);

  return jsonb_build_object(
    'weeks', v_streak,
    'best', v_best,
    'this_week_done', v_done,
    'this_week_target', v_need,
    'week_complete', v_stat in ('kept', 'comeback'),
    'promised', v_promised,
    'paused', v_stat = 'paused',
    'comeback', v_prev_stat = 'at_risk' or v_stat = 'comeback',
    'at_risk', v_prev_stat = 'at_risk' and v_stat <> 'comeback',
    'target', v_need,
    'pass_available', not (to_char(v_this, 'YYYY-MM') = any(v_used)),
    'passes_used', to_jsonb(v_used),
    'pauses_left', greatest(0, 6 - v_pauses),
    'last_workout_at', v_last,
    'today', (now() at time zone v_tz)::date);
end $$;
revoke all on function private.streak_summary(uuid) from public, anon, authenticated;

-- my_streak keeps its name and keys; it now also says promised, paused, comeback, best and pauses_left.
create or replace function private.my_streak_impl() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then return null; end if;
  return private.streak_summary(auth.uid());
end $$;

-- "I'll show up N times this week." She can raise it any time, and lower it only down to what she has done.
create or replace function public.make_promise(p_days int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_tz text; v_week date; v_done int;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  perform private.require_access();
  if p_days not between 1 and 7 then raise exception 'Choose 1 to 7 days'; end if;
  select timezone into v_tz from profiles where id = v_uid;
  v_week := date_trunc('week', (now() at time zone v_tz)::date)::date;
  select count(*) into v_done from workout_logs
   where user_id = v_uid and finished_at is not null and (finished_at at time zone v_tz)::date >= v_week;
  insert into weekly_promises (user_id, week_start, days)
  values (v_uid, v_week, greatest(p_days, least(v_done, 7)))
  on conflict (user_id, week_start) do update set days = excluded.days, paused = false, pause_reason = null, updated_at = now();
  return private.streak_summary(v_uid);
end $$;

-- Life happens: take this week out of the count. Up to 6 weeks a calendar year.
create or replace function public.pause_week(p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_tz text; v_week date; v_n int; v_days int;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  perform private.require_access();
  if p_reason not in ('unwell', 'injury', 'travel', 'family', 'busy', 'other') then raise exception 'Unknown reason'; end if;
  select timezone into v_tz from profiles where id = v_uid;
  v_week := date_trunc('week', (now() at time zone v_tz)::date)::date;
  select count(*) into v_n from weekly_promises
   where user_id = v_uid and paused and extract(year from week_start) = extract(year from v_week) and week_start <> v_week;
  if v_n >= 6 then raise exception 'You have used your 6 pauses for this year' using hint = 'no_pauses_left'; end if;
  v_days := (private.streak_summary(v_uid) ->> 'this_week_target')::int;
  insert into weekly_promises (user_id, week_start, days, paused, pause_reason)
  values (v_uid, v_week, least(7, greatest(1, coalesce(v_days, 3))), true, p_reason)
  on conflict (user_id, week_start) do update set paused = true, pause_reason = excluded.pause_reason, updated_at = now();
  return private.streak_summary(v_uid);
end $$;

create or replace function public.unpause_week()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_tz text;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  select timezone into v_tz from profiles where id = v_uid;
  update weekly_promises set paused = false, pause_reason = null, updated_at = now()
   where user_id = v_uid and week_start = date_trunc('week', (now() at time zone v_tz)::date)::date;
  return private.streak_summary(v_uid);
end $$;

revoke all on function public.make_promise(int), public.pause_week(text), public.unpause_week() from public, anon;
grant execute on function public.make_promise(int), public.pause_week(text), public.unpause_week() to authenticated;

-- ---------- Circles ----------
create or replace function private.new_code() returns text language sql volatile set search_path = '' as $$
  -- 6 characters, no look-alikes (0/O, 1/I/L)
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '')
  from generate_series(1, 6)
$$;

create table if not exists circles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  owner uuid not null references profiles on delete cascade,
  invite_code text not null unique default private.new_code(),
  created_at timestamptz not null default now()
);
create table if not exists circle_members (
  circle_id uuid not null references circles on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);
create index if not exists circle_members_user on circle_members (user_id);
create table if not exists circle_cheers (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references circles on delete cascade,
  from_user uuid not null references profiles on delete cascade,
  to_user uuid not null references profiles on delete cascade,
  kind text not null check (kind in ('cheer', 'nudge')),
  created_at timestamptz not null default now(),
  seen_at timestamptz
);
create index if not exists circle_cheers_to on circle_cheers (to_user, created_at desc);

create or replace function private.in_circle(p_circle uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from circle_members where circle_id = p_circle and user_id = auth.uid())
$$;
revoke all on function private.in_circle(uuid) from public, anon;
grant execute on function private.in_circle(uuid) to authenticated;

alter table circles enable row level security;
alter table circle_members enable row level security;
alter table circle_cheers enable row level security;
drop policy if exists members_read on circles;
create policy members_read on circles for select to authenticated using (private.in_circle(id));
drop policy if exists members_read on circle_members;
create policy members_read on circle_members for select to authenticated using (private.in_circle(circle_id));
drop policy if exists own_read on circle_cheers;
create policy own_read on circle_cheers for select to authenticated
  using (to_user = (select auth.uid()) or from_user = (select auth.uid()));
grant select on circles, circle_members, circle_cheers to authenticated;

-- Friends see a first name only
create or replace function private.first_name(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(split_part(btrim(display_name), ' ', 1), ''), 'Friend') from profiles where id = p_user
$$;
revoke all on function private.first_name(uuid) from public, anon, authenticated;

-- Weeks in a row where everyone in the circle kept their promise (or was covered or paused).
-- This week counts once everyone has kept it; an unfinished week never breaks it.
create or replace function private.circle_streak(p_circle uuid) returns int
language plpgsql stable security definer set search_path = public as $$
declare v_created date; r record; v_n int := 0; v_first boolean := true;
begin
  select date_trunc('week', created_at)::date into v_created from circles where id = p_circle;
  for r in
    with s as (
      select m.user_id, m.joined_at, w.week_start, w.status
        from circle_members m cross join lateral private.week_statuses(m.user_id) w
       where m.circle_id = p_circle and w.week_start >= v_created
    )
    select week_start,
           bool_and(status in ('kept', 'comeback', 'covered', 'passed', 'paused') or week_start < date_trunc('week', joined_at)::date) as ok,
           bool_or(status in ('open', 'at_risk')) as pending
      from s group by week_start order by week_start desc
  loop
    if v_first and r.pending then v_first := false; continue; end if;   -- this week, still in progress
    v_first := false;
    exit when not r.ok;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke all on function private.circle_streak(uuid) from public, anon, authenticated;

create or replace function public.create_circle(p_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_id uuid; v_code text;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  perform private.require_access();
  if (select count(*) from circle_members where user_id = v_uid) >= 3 then
    raise exception 'You can be in up to 3 circles' using hint = 'too_many_circles';
  end if;
  loop
    begin
      insert into circles (name, owner) values (btrim(p_name), v_uid) returning id, invite_code into v_id, v_code;
      exit;
    exception when unique_violation then null;  -- code taken, draw another
    end;
  end loop;
  insert into circle_members (circle_id, user_id) values (v_id, v_uid);
  return jsonb_build_object('id', v_id, 'code', v_code);
end $$;

-- Joining with a friend's code. A new member (account under 30 days old) who joins a circle is that
-- circle owner's referral: when she becomes a paying member, the owner gets a free month.
create or replace function public.join_circle(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_c circles%rowtype;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  perform private.require_access();
  select * into v_c from circles where invite_code = upper(btrim(p_code));
  if not found then raise exception 'That code doesn''t match a circle' using hint = 'bad_code'; end if;
  if exists (select 1 from circle_members where circle_id = v_c.id and user_id = v_uid) then
    return jsonb_build_object('id', v_c.id, 'already', true);
  end if;
  if (select count(*) from circle_members where circle_id = v_c.id) >= 6 then
    raise exception 'This circle is full (6 people)' using hint = 'circle_full';
  end if;
  if (select count(*) from circle_members where user_id = v_uid) >= 3 then
    raise exception 'You can be in up to 3 circles' using hint = 'too_many_circles';
  end if;
  insert into circle_members (circle_id, user_id) values (v_c.id, v_uid);
  update profiles set referred_by = v_c.owner
   where id = v_uid and referred_by is null and v_c.owner <> v_uid and created_at > now() - interval '30 days';
  return jsonb_build_object('id', v_c.id, 'already', false);
end $$;

create or replace function public.leave_circle(p_circle uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_next uuid;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  delete from circle_members where circle_id = p_circle and user_id = v_uid;
  if not found then return; end if;
  select user_id into v_next from circle_members where circle_id = p_circle order by joined_at limit 1;
  if v_next is null then
    delete from circles where id = p_circle;
  else
    update circles set owner = v_next where id = p_circle and owner = v_uid;
  end if;
end $$;

create or replace function public.my_circles()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then return '[]'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', c.id, 'name', c.name, 'code', c.invite_code,
             'members', (select count(*) from circle_members x where x.circle_id = c.id),
             'streak', private.circle_streak(c.id)) order by m.joined_at)
      from circle_members m join circles c on c.id = m.circle_id
     where m.user_id = v_uid), '[]');
end $$;

-- One circle as she sees it: each friend's first name, streak and this week's days. Nothing else.
create or replace function public.circle_view(p_circle uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_c circles%rowtype;
begin
  if v_uid is null or not private.in_circle(p_circle) then raise exception 'Not in this circle'; end if;
  select * into v_c from circles where id = p_circle;
  return jsonb_build_object(
    'id', v_c.id, 'name', v_c.name, 'code', v_c.invite_code, 'is_owner', v_c.owner = v_uid,
    'streak', private.circle_streak(p_circle),
    'members', (
      select jsonb_agg(jsonb_build_object(
               'user_id', m.user_id, 'name', private.first_name(m.user_id), 'me', m.user_id = v_uid,
               'weeks', (s ->> 'weeks')::int, 'done', (s ->> 'this_week_done')::int,
               'target', (s ->> 'this_week_target')::int, 'kept', (s ->> 'week_complete')::boolean,
               'paused', (s ->> 'paused')::boolean,
               'cheered_today', exists (select 1 from circle_cheers ch where ch.circle_id = p_circle and ch.from_user = v_uid
                                         and ch.to_user = m.user_id and ch.created_at > now() - interval '20 hours'))
             order by (m.user_id = v_uid) desc, m.joined_at)
        from circle_members m cross join lateral (select private.streak_summary(m.user_id) as s) x
       where m.circle_id = p_circle),
    'cheers', coalesce((
      select jsonb_agg(jsonb_build_object('from', private.first_name(ch.from_user), 'kind', ch.kind, 'at', ch.created_at,
                                          'new', ch.seen_at is null) order by ch.created_at desc)
        from (select * from circle_cheers where circle_id = p_circle and to_user = v_uid
               and created_at > now() - interval '7 days' order by created_at desc limit 20) ch), '[]'));
end $$;

-- A cheer ("Proud of you") or a nudge ("Your week is waiting"), at most one of each per friend per day.
create or replace function public.send_cheer(p_circle uuid, p_to uuid, p_kind text)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if p_kind not in ('cheer', 'nudge') then raise exception 'Unknown kind'; end if;
  if p_to = v_uid then raise exception 'That''s you!'; end if;
  if not private.in_circle(p_circle)
     or not exists (select 1 from circle_members where circle_id = p_circle and user_id = p_to) then
    raise exception 'Not in this circle';
  end if;
  if exists (select 1 from circle_cheers where circle_id = p_circle and from_user = v_uid and to_user = p_to
             and kind = p_kind and created_at > now() - interval '20 hours') then
    raise exception 'Already sent today' using hint = 'already_sent';
  end if;
  insert into circle_cheers (circle_id, from_user, to_user, kind) values (p_circle, v_uid, p_to, p_kind);
end $$;

create or replace function public.unseen_cheers()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('circle_id', circle_id, 'from', private.first_name(from_user), 'kind', kind, 'at', created_at)
                            order by created_at desc), '[]')
    from (select * from circle_cheers where to_user = auth.uid() and seen_at is null
           and created_at > now() - interval '7 days' order by created_at desc limit 10) c
$$;

create or replace function public.mark_cheers_seen()
returns void language sql security definer set search_path = public as $$
  update circle_cheers set seen_at = now() where to_user = auth.uid() and seen_at is null
$$;

revoke all on function public.create_circle(text), public.join_circle(text), public.leave_circle(uuid), public.my_circles(),
  public.circle_view(uuid), public.send_cheer(uuid, uuid, text), public.unseen_cheers(), public.mark_cheers_seen() from public, anon;
grant execute on function public.create_circle(text), public.join_circle(text), public.leave_circle(uuid), public.my_circles(),
  public.circle_view(uuid), public.send_cheer(uuid, uuid, text), public.unseen_cheers(), public.mark_cheers_seen() to authenticated;

-- ---------- Rewards ----------
alter table profiles add column if not exists referred_by uuid references profiles on delete set null;
alter table profiles add column if not exists referral_rewarded_at timestamptz;
alter table profiles add column if not exists share_theme text not null default 'peach'
  check (share_theme in ('peach', 'sunset', 'berry', 'ocean', 'gold'));

create table if not exists challenges (
  id text primary key,
  title text not null,
  blurb text not null,
  starts_on date not null,
  ends_on date not null,
  goal smallint not null check (goal between 1 and 31)
);
alter table challenges enable row level security;
drop policy if exists read_all on challenges;
create policy read_all on challenges for select to authenticated using (true);
grant select on challenges to authenticated;

insert into challenges (id, title, blurb, starts_on, ends_on, goal) values
  ('2026-12', 'Holiday Glow', 'Ten workouts in December, busy season and all.', '2026-12-01', '2026-12-31', 10),
  ('2027-01', 'Same You, Stronger', 'Twelve workouts in January. No resolutions, just reps.', '2027-01-01', '2027-01-31', 12),
  ('2027-02', 'Self-Love Sets', 'Ten workouts in February, for you.', '2027-02-01', '2027-02-28', 10),
  ('2027-03', 'March On', 'Twelve workouts in March, when everyone else quits.', '2027-03-01', '2027-03-31', 12),
  ('2027-04', 'Spring Strong', 'Twelve workouts in April.', '2027-04-01', '2027-04-30', 12),
  ('2027-05', 'Bloom', 'Twelve workouts in May.', '2027-05-01', '2027-05-31', 12),
  ('2027-06', 'Summer Glow', 'Twelve workouts in June.', '2027-06-01', '2027-06-30', 12),
  ('2027-07', 'Heatwave', 'Ten workouts in July, summer plans and all.', '2027-07-01', '2027-07-31', 10),
  ('2027-08', 'Golden Hour', 'Ten workouts in August.', '2027-08-01', '2027-08-31', 10),
  ('2027-09', 'Back to You', 'Twelve workouts in September.', '2027-09-01', '2027-09-30', 12),
  ('2027-10', 'Cozy Strong', 'Twelve workouts in October.', '2027-10-01', '2027-10-31', 12),
  ('2027-11', 'Thankful Body', 'Twelve workouts in November.', '2027-11-01', '2027-11-30', 12),
  ('2027-12', 'Holiday Glow', 'Ten workouts in December, busy season and all.', '2027-12-01', '2027-12-31', 10)
on conflict (id) do nothing;

-- Points, worked out from what she has done:
--   10 a workout, 50 a kept week, 30 more for a comeback, 100 a completed monthly challenge,
--   200 a friend who joined through her and became a member.
create or replace function private.rewards_for(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_tz text; v_today date; v_workouts int; v_kept int; v_comebacks int; v_chal int; v_refs int; v_points int;
  v_levels int[] := array[0, 150, 400, 800, 1400, 2200, 3200, 4500];
  v_names text[] := array['Spark', 'Glow', 'Bloom', 'Radiant', 'Strong', 'Unstoppable', 'Legend', 'Icon'];
  v_level int := 1; v_c challenges%rowtype; v_cdone int; i int;
begin
  select timezone into v_tz from profiles where id = p_user;
  v_today := (now() at time zone coalesce(v_tz, 'UTC'))::date;
  select count(*) into v_workouts from workout_logs where user_id = p_user and finished_at is not null;
  select count(*) filter (where status in ('kept', 'comeback')), count(*) filter (where status = 'comeback')
    into v_kept, v_comebacks from private.week_statuses(p_user);
  select count(*) into v_chal from challenges c
   where c.starts_on <= v_today
     and (select count(*) from workout_logs w where w.user_id = p_user and w.finished_at is not null
           and (w.finished_at at time zone v_tz)::date between c.starts_on and c.ends_on) >= c.goal;
  select count(*) into v_refs from profiles where referred_by = p_user and referral_rewarded_at is not null;
  v_points := v_workouts * 10 + v_kept * 50 + v_comebacks * 30 + v_chal * 100 + v_refs * 200;
  for i in 1 .. cardinality(v_levels) loop
    if v_points >= v_levels[i] then v_level := i; end if;
  end loop;
  select * into v_c from challenges where v_today between starts_on and ends_on;
  if found then
    select count(*) into v_cdone from workout_logs w where w.user_id = p_user and w.finished_at is not null
       and (w.finished_at at time zone v_tz)::date between v_c.starts_on and v_c.ends_on;
  end if;
  return jsonb_build_object(
    'points', v_points, 'level', v_level, 'level_name', v_names[v_level],
    'level_start', v_levels[v_level],
    'next_level_at', case when v_level < cardinality(v_levels) then v_levels[v_level + 1] end,
    'next_level_name', case when v_level < cardinality(v_names) then v_names[v_level + 1] end,
    'breakdown', jsonb_build_object('workouts', v_workouts, 'kept_weeks', v_kept, 'comebacks', v_comebacks,
                                    'challenges', v_chal, 'friends', v_refs),
    'challenge', case when v_c.id is not null then jsonb_build_object(
        'id', v_c.id, 'title', v_c.title, 'blurb', v_c.blurb, 'goal', v_c.goal, 'done', v_cdone,
        'ends_on', v_c.ends_on, 'complete', v_cdone >= v_c.goal) end,
    'share_theme', (select share_theme from profiles where id = p_user));
end $$;
revoke all on function private.rewards_for(uuid) from public, anon, authenticated;

create or replace function public.my_rewards()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then return null; end if;
  return private.rewards_for(auth.uid());
end $$;

-- Share-card themes unlock with levels: peach 1, sunset 2, berry 3, ocean 4, gold 5.
create or replace function public.set_share_theme(p_theme text)
returns void language plpgsql security definer set search_path = public as $$
declare v_need int := case p_theme when 'peach' then 1 when 'sunset' then 2 when 'berry' then 3 when 'ocean' then 4 when 'gold' then 5 end;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if v_need is null then raise exception 'Unknown theme'; end if;
  if (private.rewards_for(auth.uid()) ->> 'level')::int < v_need then raise exception 'Not unlocked yet' using hint = 'locked'; end if;
  update profiles set share_theme = p_theme where id = auth.uid();
end $$;

revoke all on function public.my_rewards(), public.set_share_theme(text) from public, anon;
grant execute on function public.my_rewards(), public.set_share_theme(text) to authenticated;

-- A friend she invited becomes a paying member (past any free trial): the inviter gets 30 days of
-- membership added, once per friend.
create or replace function private.reward_referral() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_ref uuid;
begin
  if new.period_type is distinct from 'NORMAL' or coalesce(new.access_until, now()) <= now() then return new; end if;
  select referred_by into v_ref from profiles where id = new.user_id and referred_by is not null and referral_rewarded_at is null;
  if v_ref is null then return new; end if;
  update profiles set referral_rewarded_at = now() where id = new.user_id;
  insert into subscriptions (user_id, comp_until) values (v_ref, now() + interval '30 days')
  on conflict (user_id) do update
    set comp_until = greatest(coalesce(subscriptions.comp_until, now()), now()) + interval '30 days';
  return new;
end $$;
drop trigger if exists reward_referral on subscriptions;
create trigger reward_referral after insert or update of period_type, access_until on subscriptions
  for each row execute function private.reward_referral();

-- Members can edit their own profile, but who invited them, the referral reward and the unlocked theme
-- only change through the functions above.
create or replace function private.guard_reward_columns() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' and (
       new.referred_by is distinct from old.referred_by
    or new.referral_rewarded_at is distinct from old.referral_rewarded_at
    or new.share_theme is distinct from old.share_theme) then
    raise exception 'These fields can''t be changed directly';
  end if;
  return new;
end $$;
drop trigger if exists guard_reward_columns on profiles;
create trigger guard_reward_columns before update on profiles for each row execute function private.guard_reward_columns();
