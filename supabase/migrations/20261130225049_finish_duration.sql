-- finish_duration
-- A workout paused and finished days later failed to save (its length overflowed). Measure to the last logged set, capped at 4 hours.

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
           avg(coalesce(s.rir, pe.target_rir, s.target_rir, 2)) as avg_rir,
           max(s.weight_kg) as top_w,
           max(coalesce(s.weight_kg, 0) * coalesce(s.reps, 0)) as best_set_vol,
           max(case when s.weight_kg is not null
                    then s.weight_kg * (1 + (coalesce(s.reps, 0) + coalesce(s.rir, 0)) / 30.0) end) as e1rm,
           coalesce(max(pe.reps_min), max(s.target_reps_min)) as rmin,
           coalesce(max(pe.reps_max), max(s.target_reps_max)) as rmax,
           coalesce(max(pe.target_rir), max(s.target_rir)) as trir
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

    if v_new_w is not null then
      update planned_exercises pe
         set target_weight_kg = case when pw.is_deload then private.round_load(v_new_w * 0.85) else v_new_w end
        from planned_workouts pw join user_plans up on up.id = pw.plan_id
       where pe.planned_workout_id = pw.id and pe.user_id = v_uid and pe.variation_id = v_r.variation_id
         and up.is_active and pw.status = 'scheduled' and pw.scheduled_on >= private.local_today(v_uid)
         and pw.id is distinct from v_wl.planned_workout_id;
    end if;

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
         -- Duration runs to her last logged set (not to now), so a workout paused and finished later is still sensible.
         minutes = coalesce(minutes, least(240, greatest(1, round(extract(epoch from
                     coalesce((select max(logged_at) from set_logs where workout_id = p_workout), now()) - started_at) / 60))))
   where id = p_workout;

  if v_wl.planned_workout_id is not null then
    update planned_workouts set status = 'done' where id = v_wl.planned_workout_id;
  end if;

  v_badges := private.check_achievements();

  return jsonb_build_object('volume_kg', v_vol, 'changes', v_changes, 'new_prs', v_prs, 'badges', to_jsonb(v_badges));
end $$;
