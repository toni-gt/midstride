-- 90-day plans: generate_plan defaults to 13 weeks (91 days) with a lighter week every 4th week
-- for plans of 9+ weeks. Also fixes plans under 4 weeks (is_deload was null).
create or replace function public.generate_plan(p_weeks int default 13, p_start date default null)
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
  -- 9+ weeks: a lighter week every 4th week (4, 8, 12). Shorter plans: the last week. First one stored.
  v_deload := case when p_weeks >= 9 then 4 when p_weeks >= 4 then p_weeks else null end;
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
    v_is_deload := case when p_weeks >= 9 then w % 4 = 0 else coalesce(w = v_deload, false) end;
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

      -- Postpartum: gentle pelvic floor work right after the warm-up, every session
      if v_p.life_stage = 'postpartum' then
        v_ex := private.choose_exercise(v_uid, 'pelvic_floor', v_seq, v_equipment, v_used);
        if v_ex is not null then
          v_used := v_used || v_ex;
          v_pos := v_pos + 1;
          insert into planned_exercises (user_id, planned_workout_id, position, variation_id, sets, reps_min, reps_max, target_rir, rest_seconds)
          values (v_uid, v_pw, v_pos, (select id from exercise_variations where exercise_id = v_ex and level = 1 limit 1), 2, 8, 10, 5, 30);
        end if;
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

