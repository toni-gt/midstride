-- feelings_streak
-- 1. How she wants to feel (picked in onboarding, up to two) drives the tone of her messages.
-- 2. One tap before and after each workout records how she felt, so the app can show her the change.
-- 3. A weekly streak: weeks in a row where she finished her planned workouts. Rest days never break it,
--    and one missed week a month is covered automatically (a "life happens" pass).

create type mood as enum ('drained', 'stressed', 'low', 'okay', 'good', 'calm', 'energized', 'proud');

alter table profiles
  add column feeling_goals text[] not null default '{}',
  add constraint profiles_feeling_goals_valid check (
    cardinality(feeling_goals) <= 2
    and feeling_goals <@ array['confident', 'strong', 'calm', 'energized', 'proud', 'clothes']
  );

alter table workout_logs
  add column mood_before mood,
  add column mood_after mood;

-- Weekly streak for the signed-in member, in her own time zone (weeks start on Monday).
-- A week counts when she finished as many workouts as her plan asks for (fewer in the week she
-- started). The current week only adds to the streak once it is complete; until then it is
-- "in progress", never broken. A missed week is forgiven once per calendar month, but only when
-- the streak carries on past it.
create function private.my_streak_impl() returns jsonb
  language plpgsql stable set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_tz text;
  v_target int;
  v_start date;
  v_today date;
  v_week date;
  v_this_week date;
  v_done int;
  v_need int;
  v_weeks int := 0;
  v_used text[] := '{}';     -- months whose pass covered a week inside the streak
  v_pending text[] := '{}';  -- passes waiting for an older completed week to confirm them
  v_month text;
  v_this_done int;
  v_this_need int;
  v_last timestamptz;
  i int;
begin
  if v_uid is null then return null; end if;
  select p.timezone,
         coalesce((select u.days_per_week from user_plans u where u.user_id = v_uid and u.is_active), p.weekly_target, 3),
         coalesce((select min(u.starts_on) from user_plans u where u.user_id = v_uid),
                  (p.created_at at time zone p.timezone)::date)
    into v_tz, v_target, v_start
  from profiles p where p.id = v_uid;
  if v_tz is null then return null; end if;

  v_today := (now() at time zone v_tz)::date;
  v_this_week := date_trunc('week', v_today)::date;
  v_start := least(v_start, v_today);
  select max(finished_at) into v_last from workout_logs where user_id = v_uid and finished_at is not null;

  select count(*) into v_this_done from workout_logs
   where user_id = v_uid and finished_at is not null
     and (finished_at at time zone v_tz)::date >= v_this_week
     and (finished_at at time zone v_tz)::date <  v_this_week + 7;
  v_this_need := greatest(1, least(v_target, (v_this_week + 7) - greatest(v_this_week, v_start)));
  if v_this_done >= v_this_need then v_weeks := 1; end if;

  v_week := v_this_week;
  for i in 1..260 loop
    v_week := v_week - 7;
    exit when v_week + 7 <= v_start;  -- that week ended before she started
    v_need := greatest(1, least(v_target, (v_week + 7) - greatest(v_week, v_start)));
    select count(*) into v_done from workout_logs
     where user_id = v_uid and finished_at is not null
       and (finished_at at time zone v_tz)::date >= v_week
       and (finished_at at time zone v_tz)::date <  v_week + 7;
    if v_done >= v_need then
      v_weeks := v_weeks + 1;
      v_used := v_used || v_pending;
      v_pending := '{}';
    else
      v_month := to_char(v_week, 'YYYY-MM');
      exit when v_month = any(v_used || v_pending);
      v_pending := v_pending || v_month;
    end if;
  end loop;

  return jsonb_build_object(
    'weeks', v_weeks,
    'this_week_done', v_this_done,
    'this_week_target', v_this_need,
    'week_complete', v_this_done >= v_this_need,
    'target', v_target,
    'pass_available', not (to_char(v_this_week, 'YYYY-MM') = any(v_used)),
    'passes_used', v_used,
    'last_workout_at', v_last,
    'today', v_today
  );
end $$;

create function public.my_streak() returns jsonb
  language plpgsql stable set search_path = public as $$
begin
  perform private.require_access();
  return private.my_streak_impl();
end $$;

revoke all on function private.my_streak_impl() from public, anon;
grant execute on function private.my_streak_impl() to authenticated;
revoke all on function public.my_streak() from public, anon;
grant execute on function public.my_streak() to authenticated;
