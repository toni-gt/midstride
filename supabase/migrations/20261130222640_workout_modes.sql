-- workout_modes
-- Guided player, single workouts and custom workouts.

-- ---------- Where a logged workout came from ----------
alter table workout_logs
  add column source text not null default 'plan' check (source in ('plan', 'single', 'custom')),
  add column title  text check (char_length(title) <= 80);

-- Targets travel with each logged set, so progression works for single and custom workouts too
alter table set_logs
  add column target_reps_min smallint check (target_reps_min between 1 and 600),
  add column target_reps_max smallint check (target_reps_max between 1 and 600),
  add column target_rir      smallint check (target_rir between 0 and 5);

-- ---------- Saved custom workouts ----------
create table custom_workouts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, user_id)
);
create index custom_workouts_user on custom_workouts (user_id, updated_at desc);

create table custom_workout_exercises (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null,
  custom_workout_id  uuid not null,
  position           smallint not null check (position between 0 and 40),
  variation_id       uuid not null references exercise_variations,
  sets               smallint not null default 3 check (sets between 1 and 10),
  reps_min           smallint not null default 8 check (reps_min between 1 and 600),
  reps_max           smallint not null default 12 check (reps_max between 1 and 600),
  rest_seconds       smallint not null default 90 check (rest_seconds between 0 and 600),
  check (reps_max >= reps_min),
  unique (custom_workout_id, position) deferrable initially deferred,
  foreign key (custom_workout_id, user_id) references custom_workouts (id, user_id) on delete cascade
);
create index custom_workout_exercises_workout on custom_workout_exercises (custom_workout_id, user_id);
create index custom_workout_exercises_variation on custom_workout_exercises (variation_id);

alter table custom_workouts enable row level security;
alter table custom_workout_exercises enable row level security;
create policy own_rows on custom_workouts for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_rows on custom_workout_exercises for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on custom_workouts, custom_workout_exercises from anon;
grant select, insert, update, delete on custom_workouts, custom_workout_exercises to authenticated;

-- ---------- Suggested starting weights for any list of exercise versions ----------
create function public.suggested_weights(p_variations uuid[])
  returns table (variation_id uuid, weight_kg numeric)
  language sql stable set search_path = public as $$
  select v, private.target_weight((select auth.uid()), v, false)
  from unnest(p_variations) as v
  where (select auth.uid()) is not null
$$;

-- ---------- One-off workout built from her profile (not saved to the plan) ----------
-- Focus: full_body, upper, lower, core_balance, gentle. Returns the exercises in order.
create function public.build_single_workout(p_focus text, p_minutes int default 20)
  returns jsonb language plpgsql set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_p profiles%rowtype;
  v_equipment text[];
  v_slots int;
  v_rot int := floor(random() * 997)::int;
  v_used uuid[] := '{}';
  v_out jsonb := '[]';
  v_ex uuid; v_var uuid;
  v_slot record;
  v_split training_split; v_day int;
  v_pattern text; v_i int := 0;
  v_title text;
  v_sets int;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if p_focus not in ('full_body', 'upper', 'lower', 'core_balance', 'gentle') then raise exception 'Unknown focus'; end if;
  if p_minutes not in (10, 20, 30, 45, 60) then raise exception 'Choose 10, 20, 30, 45 or 60 minutes'; end if;
  select * into v_p from profiles where id = v_uid;
  select equipment into v_equipment from gym_profiles where user_id = v_uid order by is_default desc, created_at limit 1;
  v_slots := case p_minutes when 10 then 2 when 20 then 3 when 30 then 5 when 45 then 6 else 7 end;

  -- Warm-up
  v_ex := private.choose_exercise(v_uid, 'warmup', v_rot, v_equipment, v_used);
  if v_ex is not null then
    v_used := v_used || v_ex;
    v_out := v_out || private.single_item(v_ex, (select id from exercise_variations where exercise_id = v_ex and level = 2 limit 1), 1, 10, 12, 5, 0, false);
  end if;

  if p_focus in ('full_body', 'upper', 'lower') then
    v_split := case p_focus when 'full_body' then 'full_body' else 'upper_lower' end;
    v_day := case p_focus when 'full_body' then 1 + v_rot % 3 when 'lower' then 1 + 2 * (v_rot % 2) else 2 + 2 * (v_rot % 2) end;
    v_title := case p_focus when 'full_body' then 'Full body' when 'upper' then 'Upper body' else 'Lower body' end;
    for v_slot in select * from split_templates where split = v_split and day_index = v_day order by position limit v_slots loop
      v_ex := private.choose_exercise(v_uid, v_slot.pattern, v_rot + v_slot.position, v_equipment, v_used);
      continue when v_ex is null;
      v_used := v_used || v_ex;
      v_var := private.choose_variation(v_uid, v_ex);
      v_sets := case when v_p.experience = 'new' then greatest(2, v_slot.sets - 1) else v_slot.sets end;
      v_out := v_out || private.single_item(v_ex, v_var, v_sets, v_slot.reps_min, v_slot.reps_max,
                                            case when v_p.experience = 'new' then 3 else 2 end, v_slot.rest_seconds, true);
    end loop;
  else
    v_title := case p_focus when 'core_balance' then 'Core & balance' else 'Gentle mobility' end;
    foreach v_pattern in array case p_focus
        when 'core_balance' then array['core', 'balance', 'core', 'glute', 'carry', 'balance', 'core']
        else array['mobility', 'pelvic_floor', 'mobility', 'balance', 'stretch', 'stretch', 'balance'] end loop
      v_i := v_i + 1;
      exit when v_i > v_slots;
      v_ex := private.choose_exercise(v_uid, v_pattern, v_rot + v_i, v_equipment, v_used);
      continue when v_ex is null;
      v_used := v_used || v_ex;
      v_var := case when p_focus = 'gentle' then (select id from exercise_variations where exercise_id = v_ex order by level limit 1)
                    else private.choose_variation(v_uid, v_ex) end;
      v_out := v_out || private.single_item(v_ex, v_var, case when p_focus = 'gentle' then 2 else 3 end, 10, 15,
                                            case when p_focus = 'gentle' then 4 else 2 end, case when p_focus = 'gentle' then 30 else 60 end, true);
    end loop;
  end if;

  -- Cool-down stretch for 30 minutes or more
  if p_minutes >= 30 and p_focus <> 'gentle' then
    v_ex := private.choose_exercise(v_uid, 'stretch', v_rot, v_equipment, v_used);
    if v_ex is not null then
      v_out := v_out || private.single_item(v_ex, (select id from exercise_variations where exercise_id = v_ex and level = 2 limit 1), 1, 30, 45, 5, 0, false);
    end if;
  end if;

  return jsonb_build_object('title', v_title, 'minutes', p_minutes, 'items', v_out);
end $$;

-- One exercise entry in the shape the app's player uses
create function private.single_item(p_ex uuid, p_var uuid, p_sets int, p_rmin int, p_rmax int, p_rir int, p_rest int, p_weighted boolean)
  returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_array(jsonb_build_object(
    'variation_id', v.id, 'exercise_id', e.id, 'name', e.name, 'measure', e.measure, 'category', e.category,
    'muscle_groups', e.muscle_groups, 'kind', v.kind, 'cue', v.cue, 'uses_load', v.uses_load,
    'sets', p_sets,
    'reps_min', case when e.measure = 'seconds' then case when p_weighted then 20 else 60 end else p_rmin end,
    'reps_max', case when e.measure = 'seconds' then case when p_weighted then 40 else 90 end else p_rmax end,
    'target_rir', p_rir, 'rest_seconds', p_rest,
    'target_weight_kg', case when p_weighted then private.target_weight(auth.uid(), v.id, false) end))
  from exercises e join exercise_variations v on v.id = p_var
  where e.id = p_ex
$$;

-- ---------- finish_workout: use the targets stored on each set when the workout is not from the plan ----------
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
         minutes = coalesce(minutes, greatest(1, round(extract(epoch from now() - started_at) / 60)))
   where id = p_workout;

  if v_wl.planned_workout_id is not null then
    update planned_workouts set status = 'done' where id = v_wl.planned_workout_id;
  end if;

  v_badges := private.check_achievements();

  return jsonb_build_object('volume_kg', v_vol, 'changes', v_changes, 'new_prs', v_prs, 'badges', to_jsonb(v_badges));
end $$;

-- ---------- Permissions ----------
revoke all on function private.single_item(uuid, uuid, int, int, int, int, int, boolean) from public, anon;
grant execute on function private.single_item(uuid, uuid, int, int, int, int, int, boolean) to authenticated;
revoke all on function public.build_single_workout(text, int), public.suggested_weights(uuid[]) from public, anon;
grant execute on function public.build_single_workout(text, int), public.suggested_weights(uuid[]) to authenticated;
