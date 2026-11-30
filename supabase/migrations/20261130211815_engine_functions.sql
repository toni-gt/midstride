-- engine_functions
-- Migration 8: engine_functions
-- Plan generator, RIR progression, PRs, badges, re-sequencing, check-in adaptation, swap options.

-- ---------- Supporting columns ----------
alter table profiles add column timezone text not null default 'America/Toronto';
alter table profiles drop constraint profiles_minutes_pref_check;
alter table profiles add constraint profiles_minutes_pref_check check (minutes_pref in (10, 20, 30, 45, 60));
alter table workout_logs add column finished_at timestamptz;
alter table planned_workouts add column adapted boolean not null default false;

-- ---------- Private helpers (not reachable through the API) ----------
create function private.default_days(p_dpw int) returns int[]
  language sql immutable as $$
  select case least(greatest(p_dpw, 1), 6)
    when 1 then array[1] when 2 then array[1, 4] when 3 then array[1, 3, 5]
    when 4 then array[1, 2, 4, 5] when 5 then array[1, 2, 3, 5, 6] else array[1, 2, 3, 4, 5, 6] end
$$;

create function private.round_load(x numeric) returns numeric
  language sql immutable as $$
  select case when x is null then null
              when x < 20 then greatest(1, round(x))
              else round(x / 2.5) * 2.5 end
$$;

-- A day is blocked if a night shift ends that morning, or a 10h+ shift starts that day
create function private.is_blocked(p_user uuid, p_day date) returns boolean
  language sql stable set search_path = public as $$
  select exists (
    select 1 from shifts s join profiles p on p.id = s.user_id
    where s.user_id = p_user and (
      (s.kind = 'night' and (s.ends_at at time zone p.timezone)::date = p_day)
      or ((s.starts_at at time zone p.timezone)::date = p_day and s.ends_at - s.starts_at >= interval '10 hours')))
$$;

-- Pick up to p_n training dates in the 7 days from p_start: usual weekdays first, then free days
create function private.week_dates(p_user uuid, p_start date, p_n int, p_dpw int) returns date[]
  language plpgsql stable set search_path = public as $$
declare
  v_pref int[] := private.default_days(p_dpw);
  v_out date[] := '{}';
  v_day date;
begin
  for v_day in
    select p_start + i from generate_series(0, 6) i
    order by (extract(isodow from p_start + i)::int = any(v_pref)) desc, i
  loop
    exit when cardinality(v_out) >= p_n;
    if v_day >= current_date and not private.is_blocked(p_user, v_day) then
      v_out := v_out || v_day;
    end if;
  end loop;
  return coalesce((select array_agg(d order by d) from unnest(v_out) d), '{}');
end $$;

-- Best exercise for a movement slot, respecting equipment, exclusions, joint limits and floor preference
create function private.choose_exercise(p_user uuid, p_pattern text, p_rot int, p_equipment text[], p_avoid uuid[])
  returns uuid language sql stable set search_path = public as $$
  select e.id
  from exercises e
  join profiles p on p.id = p_user
  left join exercise_prefs ep on ep.user_id = p_user and ep.exercise_id = e.id
  where e.pattern = p_pattern
    and e.equipment <@ (coalesce(p_equipment, '{}') || array['chair', 'wall', 'mat'])
    and ep.pref is distinct from 'excluded'
    and not (e.is_floor and 'no_floor' = any (p.mobility_limits))
    and not (e.muscle_groups && p.excluded_muscles)
    and e.id <> all (coalesce(p_avoid, '{}'))
  order by
    (ep.pref = 'favorite') desc nulls last,
    (e.loads_joints && p.mobility_limits) asc,
    (case when p.experience = 'new' then 0 else cardinality(e.equipment) end) desc,
    (e.muscle_groups && p.focus_muscles) desc,
    mod(abs(hashtext(e.name)) + p_rot, 997)
  limit 1
$$;

-- Easier version if the exercise loads a sore joint; harder for experienced members; else standard
create function private.choose_variation(p_user uuid, p_exercise uuid) returns uuid
  language sql stable set search_path = public as $$
  select v.id
  from exercise_variations v
  join exercises e on e.id = v.exercise_id
  join profiles p on p.id = p_user
  where v.exercise_id = p_exercise
  order by case
    when e.loads_joints && p.mobility_limits then case v.level when 1 then 0 when 2 then 1 else 2 end
    when p.experience = 'experienced' then case v.level when 3 then 0 when 2 then 1 else 2 end
    else case v.level when 2 then 0 when 1 then 1 else 2 end end
  limit 1
$$;

-- Starting or current working weight; 85% in a deload week
create function private.target_weight(p_user uuid, p_variation uuid, p_deload boolean) returns numeric
  language sql stable set search_path = public as $$
  select private.round_load(
           coalesce(pr.working_weight_kg,
                    e.start_weight_kg * case p.experience when 'new' then 1.0 when 'some' then 1.25 else 1.5 end)
           * case when p_deload then 0.85 else 1 end)
  from exercise_variations v
  join exercises e on e.id = v.exercise_id
  join profiles p on p.id = p_user
  left join exercise_progress pr on pr.user_id = p_user and pr.variation_id = v.id
  where v.id = p_variation
$$;

-- Awards every badge the signed-in member has earned. SECURITY DEFINER because members cannot write badges.
create function private.check_achievements() returns text[]
  language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_p profiles%rowtype;
  v_done int;
  v_week_start timestamptz;
  v_new text[] := '{}';
  v_code text;
  v_earned text[] := '{}';
begin
  if v_uid is null then return '{}'; end if;
  select * into v_p from profiles where id = v_uid;
  select count(*) into v_done from workout_logs where user_id = v_uid and finished_at is not null;
  v_week_start := date_trunc('week', now() at time zone v_p.timezone) at time zone v_p.timezone;

  if v_done >= 1 then v_earned := array_append(v_earned, 'first_workout'); end if;
  if v_done >= 10 then v_earned := array_append(v_earned, 'ten_workouts'); end if;
  if v_done >= 50 then v_earned := array_append(v_earned, 'fifty_workouts'); end if;
  if exists (select 1 from personal_records where user_id = v_uid
             group by variation_id, kind having count(*) >= 2) then
    v_earned := array_append(v_earned, 'first_pr'); end if;
  if exists (select 1 from workout_logs where user_id = v_uid and adapted and finished_at is not null) then
    v_earned := array_append(v_earned, 'adapted_day'); end if;
  if (select count(*) from workout_logs where user_id = v_uid and finished_at >= v_week_start) >= v_p.weekly_target then
    v_earned := array_append(v_earned, 'week_target'); end if;
  if (select count(*) from generate_series(0, 3) w
      where (select count(*) from workout_logs
             where user_id = v_uid
               and finished_at >= v_week_start - make_interval(weeks => w)
               and finished_at <  v_week_start - make_interval(weeks => w - 1)) >= v_p.weekly_target) = 4 then
    v_earned := array_append(v_earned, 'four_weeks'); end if;
  if v_p.protein_target_g is not null and
     (select count(*) from (select day from protein_logs
                            where user_id = v_uid and day >= (v_week_start at time zone v_p.timezone)::date
                            group by day having sum(grams) >= v_p.protein_target_g) d) >= 5 then
    v_earned := array_append(v_earned, 'protein_week'); end if;
  if exists (select 1 from cohort_posts where author_id = v_uid) then
    v_earned := array_append(v_earned, 'cohort_hello'); end if;
  if (select count(*) from shifts where user_id = v_uid and kind = 'night' and starts_at >= v_week_start) >= 3
     and exists (select 1 from workout_logs where user_id = v_uid and finished_at >= v_week_start) then
    v_earned := array_append(v_earned, 'shift_survivor'); end if;

  foreach v_code in array v_earned loop
    insert into user_achievements (user_id, code) values (v_uid, v_code)
    on conflict do nothing;
    if found then v_new := v_new || v_code; end if;
  end loop;
  return v_new;
end $$;

-- ---------- Public API (SECURITY INVOKER: every read and write goes through Row Level Security) ----------

-- Build a fresh multi-week plan from the member's profile and default gym profile
create function public.generate_plan(p_weeks int default 6, p_start date default current_date)
  returns uuid language plpgsql set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_p profiles%rowtype;
  v_equipment text[];
  v_gym uuid;
  v_dpw int;
  v_split training_split;
  v_slots int;
  v_deload smallint;
  v_plan uuid;
  v_ndays int;
  v_seq int := 0;
  v_dates date[];
  v_dayidx int;
  v_title text;
  v_focus text;
  v_pw uuid;
  v_pos int;
  v_used uuid[];
  v_ex uuid;
  v_var uuid;
  v_measure text;
  v_sets int;
  v_is_deload boolean;
  v_slot record;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if p_weeks not between 1 and 16 then raise exception 'Plans run 1 to 16 weeks'; end if;
  select * into v_p from profiles where id = v_uid;

  select id, equipment into v_gym, v_equipment from gym_profiles
  where user_id = v_uid order by is_default desc, created_at limit 1;

  v_dpw := least(v_p.days_per_week, 6);
  v_split := case when v_dpw <= 3 then 'full_body' when v_dpw = 4 then 'upper_lower' else 'push_pull_legs' end;
  v_slots := case v_p.minutes_pref when 10 then 2 when 20 then 3 when 30 then 5 when 45 then 6 else 7 end;
  v_deload := case when p_weeks >= 4 then p_weeks else null end;
  select count(distinct day_index) into v_ndays from split_templates where split = v_split;

  -- Retire the old plan and clear its future sessions
  delete from planned_workouts pw using user_plans up
   where pw.plan_id = up.id and up.user_id = v_uid and up.is_active
     and pw.status = 'scheduled' and pw.scheduled_on >= current_date;
  update user_plans set is_active = false where user_id = v_uid and is_active;

  insert into user_plans (user_id, gym_profile_id, split, days_per_week, minutes, weeks, deload_week, starts_on)
  values (v_uid, v_gym, v_split, v_dpw, v_p.minutes_pref, p_weeks, v_deload, p_start)
  returning id into v_plan;

  for w in 1 .. p_weeks loop
    v_is_deload := (w = v_deload);
    v_dates := private.week_dates(v_uid, p_start + (w - 1) * 7, v_dpw, v_dpw);
    for i in 1 .. coalesce(cardinality(v_dates), 0) loop
      v_seq := v_seq + 1;
      v_dayidx := ((v_seq - 1) % v_ndays) + 1;
      select title, focus into v_title, v_focus from split_templates
       where split = v_split and day_index = v_dayidx limit 1;

      insert into planned_workouts (user_id, plan_id, week, sequence, scheduled_on, title, focus, is_deload)
      values (v_uid, v_plan, w, v_seq, v_dates[i], v_title, v_focus, v_is_deload)
      returning id into v_pw;

      v_pos := 0;
      v_used := '{}';

      -- Warm-up first
      v_ex := private.choose_exercise(v_uid, 'warmup', v_seq, v_equipment, v_used);
      if v_ex is not null then
        v_used := v_used || v_ex;
        select measure into v_measure from exercises where id = v_ex;
        insert into planned_exercises (user_id, planned_workout_id, position, variation_id, sets, reps_min, reps_max, target_rir, rest_seconds)
        values (v_uid, v_pw, v_pos, (select id from exercise_variations where exercise_id = v_ex and level = 2 limit 1), 1,
                case when v_measure = 'seconds' then 60 else 10 end,
                case when v_measure = 'seconds' then 90 else 12 end, 5, 0);
      end if;

      -- Main slots, trimmed to the session length
      for v_slot in select * from split_templates
                    where split = v_split and day_index = v_dayidx
                    order by position limit v_slots loop
        v_ex := private.choose_exercise(v_uid, v_slot.pattern, v_seq + v_slot.position, v_equipment, v_used);
        continue when v_ex is null;
        v_used := v_used || v_ex;
        v_var := private.choose_variation(v_uid, v_ex);
        select measure into v_measure from exercises where id = v_ex;
        v_sets := case when v_p.experience = 'new' then greatest(2, v_slot.sets - 1) else v_slot.sets end;
        if v_is_deload then v_sets := greatest(1, v_sets - 1); end if;
        v_pos := v_pos + 1;
        insert into planned_exercises (user_id, planned_workout_id, position, variation_id, sets,
                                       reps_min, reps_max, target_rir, target_weight_kg, rest_seconds)
        values (v_uid, v_pw, v_pos, v_var, v_sets,
                case when v_measure = 'seconds' then 20 else v_slot.reps_min end,
                case when v_measure = 'seconds' then 40 else v_slot.reps_max end,
                least(5, (case when v_p.experience = 'new' then 3 else 2 end) + (case when v_is_deload then 2 else 0 end)),
                private.target_weight(v_uid, v_var, v_is_deload),
                v_slot.rest_seconds);
      end loop;

      -- Cool-down stretch for sessions of 30 minutes or more
      if v_p.minutes_pref >= 30 then
        v_ex := private.choose_exercise(v_uid, 'stretch', v_seq, v_equipment, v_used);
        if v_ex is not null then
          v_pos := v_pos + 1;
          insert into planned_exercises (user_id, planned_workout_id, position, variation_id, sets, reps_min, reps_max, target_rir, rest_seconds)
          values (v_uid, v_pw, v_pos, (select id from exercise_variations where exercise_id = v_ex and level = 2 limit 1), 1, 30, 45, 5, 0);
        end if;
      end if;
    end loop;
  end loop;

  return v_plan;
end $$;

-- After a workout: volume, RIR-based weight changes, personal records, badges
create function public.finish_workout(p_workout uuid, p_rating session_rating default null)
  returns jsonb language plpgsql set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_wl workout_logs%rowtype;
  v_exp experience_level;
  v_r record;
  v_prog exercise_progress%rowtype;
  v_rmin int; v_rmax int; v_trir int;
  v_success boolean; v_fail boolean;
  v_stall int; v_new_w numeric; v_action text;
  v_vol numeric;
  v_changes jsonb := '[]';
  v_prs jsonb := '[]';
  v_kind pr_kind; v_val numeric; v_prev numeric; v_set uuid;
  v_badges text[];
  v_rating session_rating;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  select * into v_wl from workout_logs where id = p_workout and user_id = v_uid;
  if not found then raise exception 'Workout not found'; end if;
  if v_wl.finished_at is not null then raise exception 'Workout already finished'; end if;
  select experience into v_exp from profiles where id = v_uid;
  v_rating := coalesce(p_rating, v_wl.rating);

  for v_r in
    select s.variation_id, e.name, e.measure,
           min(s.reps) as min_reps, max(s.reps) as max_reps,
           avg(coalesce(s.rir, pe.target_rir, 2)) as avg_rir,
           max(s.weight_kg) as top_w,
           max(coalesce(s.weight_kg, 0) * coalesce(s.reps, 0)) as best_set_vol,
           max(case when s.weight_kg is not null
                    then s.weight_kg * (1 + (coalesce(s.reps, 0) + coalesce(s.rir, 0)) / 30.0) end) as e1rm,
           max(pe.reps_min) as rmin, max(pe.reps_max) as rmax, max(pe.target_rir) as trir
    from set_logs s
    join exercise_variations v on v.id = s.variation_id
    join exercises e on e.id = v.exercise_id
    left join planned_exercises pe on pe.planned_workout_id = v_wl.planned_workout_id and pe.variation_id = s.variation_id
    where s.workout_id = p_workout and not s.is_warmup and e.category in ('strength', 'balance')
    group by s.variation_id, e.name, e.measure
  loop
    v_rmin := coalesce(v_r.rmin, 8); v_rmax := coalesce(v_r.rmax, 12); v_trir := coalesce(v_r.trir, 2);
    select * into v_prog from exercise_progress where user_id = v_uid and variation_id = v_r.variation_id;
    v_stall := coalesce(v_prog.stall_count, 0);

    v_success := v_r.min_reps >= v_rmax and v_r.avg_rir >= v_trir + (case when v_exp = 'new' then 1 else 0 end);
    v_fail := v_r.min_reps < v_rmin or v_r.avg_rir < v_trir - 1;
    if v_rating = 'too_hard' then v_fail := true; v_success := false;
    elsif v_rating = 'too_easy' and not v_fail then v_success := true; end if;

    if v_r.top_w is null then
      v_new_w := null; v_stall := 0;
      v_action := case when v_success then 'try_harder_version' else 'hold' end;
    elsif v_success then
      v_new_w := private.round_load(v_r.top_w + case when v_r.top_w < 10 then 1 when v_r.top_w < 30 then 2 else 2.5 end);
      v_stall := 0; v_action := 'increase';
    elsif v_fail then
      v_stall := v_stall + 1;
      if v_stall >= 2 then
        v_new_w := private.round_load(v_r.top_w * 0.9); v_stall := 0; v_action := 'decrease';
      else
        v_new_w := v_r.top_w; v_action := 'hold';
      end if;
    else
      v_new_w := v_r.top_w; v_stall := 0; v_action := 'hold';
    end if;

    insert into exercise_progress (user_id, variation_id, working_weight_kg, working_reps, est_1rm_kg, last_rir, stall_count, updated_at)
    values (v_uid, v_r.variation_id, v_new_w, v_r.max_reps, round(v_r.e1rm, 1), round(v_r.avg_rir), v_stall, now())
    on conflict (user_id, variation_id) do update set
      working_weight_kg = excluded.working_weight_kg, working_reps = excluded.working_reps,
      est_1rm_kg = excluded.est_1rm_kg, last_rir = excluded.last_rir,
      stall_count = excluded.stall_count, updated_at = now();

    v_changes := v_changes || jsonb_build_object('exercise', v_r.name, 'action', v_action,
                                                 'from_kg', v_r.top_w, 'to_kg', v_new_w);

    -- Carry the new weight into upcoming sessions of the active plan
    if v_new_w is not null then
      update planned_exercises pe
         set target_weight_kg = case when pw.is_deload then private.round_load(v_new_w * 0.85) else v_new_w end
        from planned_workouts pw join user_plans up on up.id = pw.plan_id
       where pe.planned_workout_id = pw.id and pe.user_id = v_uid and pe.variation_id = v_r.variation_id
         and up.is_active and pw.status = 'scheduled' and pw.scheduled_on >= current_date
         and pw.id is distinct from v_wl.planned_workout_id;
    end if;

    -- Personal records (the first log sets a silent baseline)
    foreach v_kind in array array['max_weight', 'est_1rm', 'max_reps', 'max_volume']::pr_kind[] loop
      v_val := case v_kind
                 when 'max_weight' then v_r.top_w
                 when 'est_1rm' then round(v_r.e1rm, 1)
                 when 'max_reps' then case when v_r.top_w is null then v_r.max_reps end
                 when 'max_volume' then nullif(v_r.best_set_vol, 0) end;
      continue when v_val is null;
      select max(value) into v_prev from personal_records
       where user_id = v_uid and variation_id = v_r.variation_id and kind = v_kind;
      if v_prev is null or v_val > v_prev then
        select id into v_set from set_logs
         where workout_id = p_workout and variation_id = v_r.variation_id and not is_warmup
         order by coalesce(weight_kg, 0) desc, reps desc nulls last limit 1;
        insert into personal_records (user_id, variation_id, kind, value, set_log_id)
        values (v_uid, v_r.variation_id, v_kind, v_val, v_set);
        if v_prev is not null then
          v_prs := v_prs || jsonb_build_object('exercise', v_r.name, 'kind', v_kind, 'value', v_val, 'previous', v_prev);
        end if;
      end if;
    end loop;
  end loop;

  select coalesce(sum(weight_kg * reps), 0) into v_vol
    from set_logs where workout_id = p_workout and not is_warmup and weight_kg is not null;

  update workout_logs
     set total_volume_kg = v_vol, rating = v_rating, finished_at = now(),
         minutes = coalesce(minutes, greatest(1, round(extract(epoch from now() - started_at) / 60)))
   where id = p_workout;

  if v_wl.planned_workout_id is not null then
    update planned_workouts set status = 'done' where id = v_wl.planned_workout_id;
  end if;

  v_badges := private.check_achievements();

  return jsonb_build_object('volume_kg', v_vol, 'changes', v_changes, 'new_prs', v_prs, 'badges', to_jsonb(v_badges));
end $$;

-- Missed sessions slide forward in order instead of restarting the plan
create function public.resequence_missed() returns int
  language plpgsql set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_plan user_plans%rowtype;
  v_ids uuid[];
  v_dates date[] := '{}';
  v_start date := current_date;
  v_moved int := 0;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  select * into v_plan from user_plans where user_id = v_uid and is_active;
  if not found then return 0; end if;
  if not exists (select 1 from planned_workouts where plan_id = v_plan.id and status = 'scheduled'
                 and scheduled_on < current_date) then
    return 0;
  end if;

  select array_agg(id order by sequence) into v_ids
    from planned_workouts where plan_id = v_plan.id and status = 'scheduled';

  while cardinality(v_dates) < cardinality(v_ids) and v_start < current_date + 365 loop
    v_dates := v_dates || private.week_dates(v_uid, v_start, v_plan.days_per_week, v_plan.days_per_week);
    v_start := v_start + 7;
  end loop;

  for i in 1 .. least(cardinality(v_ids), cardinality(v_dates)) loop
    update planned_workouts set scheduled_on = v_dates[i]
     where id = v_ids[i] and scheduled_on is distinct from v_dates[i];
    if found then v_moved := v_moved + 1; end if;
  end loop;
  return v_moved;
end $$;

-- Apply today's check-in to today's session: lighter when tired or nauseous, easier versions on sore joints
create function public.adapt_today() returns jsonb
  language plpgsql set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_p profiles%rowtype;
  v_c checkins%rowtype;
  v_pw planned_workouts%rowtype;
  v_today date;
  v_low boolean; v_pain boolean; v_nausea boolean;
  v_trimmed int := 0; v_swaps int := 0;
  v_pe record; v_easier uuid;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  select * into v_p from profiles where id = v_uid;
  v_today := (now() at time zone v_p.timezone)::date;
  select * into v_c from checkins where user_id = v_uid and day = v_today;
  if not found then return jsonb_build_object('adapted', false, 'reason', 'no check-in today'); end if;

  select pw.* into v_pw from planned_workouts pw join user_plans up on up.id = pw.plan_id
   where pw.user_id = v_uid and up.is_active and pw.scheduled_on = v_today and pw.status = 'scheduled'
   order by pw.sequence limit 1;
  if not found then return jsonb_build_object('adapted', false, 'reason', 'no session today'); end if;
  if v_pw.adapted then return jsonb_build_object('adapted', true, 'reason', 'already adapted'); end if;

  v_low := coalesce(v_c.energy, 3) <= 2 or coalesce(v_c.sleep, 3) <= 2;
  v_pain := 'joint_pain' = any (v_c.symptoms);
  v_nausea := 'nausea' = any (v_c.symptoms);

  if not (v_low or v_pain or v_nausea) then
    return jsonb_build_object('adapted', false, 'reason', 'feeling OK: full session');
  end if;

  if v_low or v_nausea then
    update planned_exercises set sets = greatest(1, sets - 1), target_rir = least(5, target_rir + 1)
     where planned_workout_id = v_pw.id and position > 0;
    if v_nausea then
      delete from planned_exercises where planned_workout_id = v_pw.id and position > 3;
      get diagnostics v_trimmed = row_count;
    end if;
  end if;

  if v_pain then
    for v_pe in
      select pe.id, v.exercise_id from planned_exercises pe
      join exercise_variations v on v.id = pe.variation_id
      join exercises e on e.id = v.exercise_id
      where pe.planned_workout_id = v_pw.id and v.level > 1
        and cardinality(e.loads_joints) > 0
        and (cardinality(v_p.mobility_limits) = 0 or e.loads_joints && v_p.mobility_limits)
    loop
      select id into v_easier from exercise_variations where exercise_id = v_pe.exercise_id and level = 1 limit 1;
      if v_easier is not null then
        update planned_exercises set variation_id = v_easier where id = v_pe.id;
        v_swaps := v_swaps + 1;
      end if;
    end loop;
  end if;

  update planned_workouts set adapted = true where id = v_pw.id;
  return jsonb_build_object('adapted', true, 'lighter', v_low or v_nausea,
                            'exercises_removed', v_trimmed, 'easier_swaps', v_swaps);
end $$;

-- Alternatives for one planned exercise: other versions first, then other exercises for the same movement
create function public.swap_options(p_planned_exercise uuid)
  returns table (variation_id uuid, exercise text, kind variation_kind, level smallint, cue text, same_exercise boolean)
  language sql stable set search_path = public as $$
  select v.id, e.name, v.kind, v.level, v.cue, (e.id = ce.id)
  from planned_exercises pe
  join exercise_variations cv on cv.id = pe.variation_id
  join exercises ce on ce.id = cv.exercise_id
  join profiles p on p.id = pe.user_id
  join exercises e on e.pattern = ce.pattern
  join exercise_variations v on v.exercise_id = e.id
  left join exercise_prefs ep on ep.user_id = pe.user_id and ep.exercise_id = e.id
  left join lateral (select g.equipment from gym_profiles g where g.user_id = pe.user_id
                     order by g.is_default desc, g.created_at limit 1) gym on true
  where pe.id = p_planned_exercise
    and v.id <> pe.variation_id
    and ep.pref is distinct from 'excluded'
    and (e.id = ce.id or e.equipment <@ (coalesce(gym.equipment, '{}') || array['chair', 'wall', 'mat']))
    and not (e.is_floor and 'no_floor' = any (p.mobility_limits))
  order by (e.id = ce.id) desc, (e.loads_joints && p.mobility_limits), v.level, e.name
$$;

-- ---------- Permissions ----------
revoke all on function private.default_days(int), private.round_load(numeric), private.is_blocked(uuid, date),
  private.week_dates(uuid, date, int, int), private.choose_exercise(uuid, text, int, text[], uuid[]),
  private.choose_variation(uuid, uuid), private.target_weight(uuid, uuid, boolean),
  private.check_achievements() from public, anon;
grant execute on function private.default_days(int), private.round_load(numeric), private.is_blocked(uuid, date),
  private.week_dates(uuid, date, int, int), private.choose_exercise(uuid, text, int, text[], uuid[]),
  private.choose_variation(uuid, uuid), private.target_weight(uuid, uuid, boolean),
  private.check_achievements() to authenticated;

revoke all on function public.generate_plan(int, date), public.finish_workout(uuid, session_rating),
  public.resequence_missed(), public.adapt_today(), public.swap_options(uuid) from public, anon;
grant execute on function public.generate_plan(int, date), public.finish_workout(uuid, session_rating),
  public.resequence_missed(), public.adapt_today(), public.swap_options(uuid) to authenticated;
