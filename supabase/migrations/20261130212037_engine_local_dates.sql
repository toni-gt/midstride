-- engine_local_dates
-- Migration 9: engine_local_dates
-- "Today" now means the member's local date everywhere, and missed sessions never land on a day she already trained.

create function private.local_today(p_user uuid) returns date
  language sql stable set search_path = public as $$
  select (now() at time zone coalesce((select timezone from profiles where id = p_user), 'UTC'))::date
$$;
revoke all on function private.local_today(uuid) from public, anon;
grant execute on function private.local_today(uuid) to authenticated;

create or replace function private.week_dates(p_user uuid, p_start date, p_n int, p_dpw int) returns date[]
  language plpgsql stable set search_path = public as $$
declare
  v_pref int[] := private.default_days(p_dpw);
  v_today date := private.local_today(p_user);
  v_out date[] := '{}';
  v_day date;
begin
  for v_day in
    select p_start + i from generate_series(0, 6) i
    order by (extract(isodow from p_start + i)::int = any(v_pref)) desc, i
  loop
    exit when cardinality(v_out) >= p_n;
    if v_day >= v_today and not private.is_blocked(p_user, v_day) then
      v_out := v_out || v_day;
    end if;
  end loop;
  return coalesce((select array_agg(d order by d) from unnest(v_out) d), '{}');
end $$;

create or replace function public.resequence_missed() returns int
  language plpgsql set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_today date;
  v_plan user_plans%rowtype;
  v_ids uuid[];
  v_dates date[] := '{}';
  v_start date;
  v_moved int := 0;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  v_today := private.local_today(v_uid);
  select * into v_plan from user_plans where user_id = v_uid and is_active;
  if not found then return 0; end if;
  if not exists (select 1 from planned_workouts where plan_id = v_plan.id and status = 'scheduled'
                 and scheduled_on < v_today) then
    return 0;
  end if;

  -- Start tomorrow if she already trained today
  v_start := v_today + case when exists (
               select 1 from planned_workouts where plan_id = v_plan.id and status = 'done' and scheduled_on = v_today)
             then 1 else 0 end;

  select array_agg(id order by sequence) into v_ids
    from planned_workouts where plan_id = v_plan.id and status = 'scheduled';

  while cardinality(v_dates) < cardinality(v_ids) and v_start < v_today + 365 loop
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

create or replace function public.generate_plan(p_weeks int default 6, p_start date default null)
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
  v_today date;
  v_start date;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if p_weeks not between 1 and 16 then raise exception 'Plans run 1 to 16 weeks'; end if;
  select * into v_p from profiles where id = v_uid;
  v_today := private.local_today(v_uid);
  v_start := greatest(coalesce(p_start, v_today), v_today);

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
     and pw.status = 'scheduled' and pw.scheduled_on >= v_today;
  update user_plans set is_active = false where user_id = v_uid and is_active;

  insert into user_plans (user_id, gym_profile_id, split, days_per_week, minutes, weeks, deload_week, starts_on)
  values (v_uid, v_gym, v_split, v_dpw, v_p.minutes_pref, p_weeks, v_deload, v_start)
  returning id into v_plan;

  for w in 1 .. p_weeks loop
    v_is_deload := (w = v_deload);
    v_dates := private.week_dates(v_uid, v_start + (w - 1) * 7, v_dpw, v_dpw);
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

create or replace function public.finish_workout(p_workout uuid, p_rating session_rating default null)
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
         and up.is_active and pw.status = 'scheduled' and pw.scheduled_on >= private.local_today(v_uid)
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
