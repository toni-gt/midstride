-- Cardio finishers, machine settings memory, equipment on single-workout items,
-- and plans that ease off or step up when two sessions in a row feel too hard or too easy.

-- ---------- Cardio finishers ----------
alter table profiles add column if not exists cardio_finisher boolean not null default false;

create or replace function private._seed_cardio(p_name text, p_equipment text[], p_instructions text[], p_c1 text, p_c2 text, p_c3 text, p_k1 variation_kind default 'low_impact')
returns void language plpgsql set search_path = public as $$
declare v_id uuid;
begin
  insert into exercises (name, pattern, category, equipment, is_floor, impact_level, loads_joints, muscle_groups, unilateral, measure, instructions)
  values (p_name, 'cardio', 'cardio', p_equipment, false, 0, '{}', '{legs}', false, 'seconds', p_instructions)
  on conflict (name) do nothing returning id into v_id;
  if v_id is null then return; end if;
  insert into exercise_variations (exercise_id, kind, level, cue, uses_load) values
    (v_id, p_k1, 1, p_c1, false), (v_id, 'standard', 2, p_c2, false), (v_id, 'harder', 3, p_c3, false);
end $$;

select private._seed_cardio('Incline treadmill walk', '{machine}',
  '{"Start the treadmill at a slow walk","Raise the incline a few levels","Walk tall, holding the rails only lightly"}',
  'Flat or a small incline, easy pace', 'Pick an incline where you can still talk', 'Raise the incline every 2 minutes');
select private._seed_cardio('Stationary bike', '{machine}',
  '{"Set the seat so your knee is slightly bent at the bottom","Pedal at a steady pace","Keep your shoulders relaxed"}',
  'Light resistance, easy pace', 'Steady pace where you can still talk', '1 minute harder, 1 minute easier', 'seated');
select private._seed_cardio('Elliptical', '{machine}',
  '{"Step on and hold the handles","Push and pull with arms and legs together","Keep a steady rhythm"}',
  'Low resistance, short strides', 'Steady pace where you can still talk', 'Add resistance every 2 minutes');
select private._seed_cardio('Rowing machine', '{machine}',
  '{"Strap your feet in and hold the handle","Push with your legs, then pull the handle to your ribs","Return arms first, then bend your knees"}',
  'Easy strokes, legs only', 'Smooth, steady strokes', '1 minute harder, 1 minute easier');
select private._seed_cardio('Brisk walk', '{}',
  '{"Walk outside, in a hallway or on the spot","Swing your arms","Walk fast enough to breathe a little harder"}',
  'Easy pace', 'Brisk pace where you can still talk', 'Add a few short faster bursts');
select private._seed_cardio('Seated marching', '{}',
  '{"Sit tall at the front of a chair","March your knees up and down","Swing or punch your arms to raise your heart rate"}',
  'Slow marching, arms resting', 'Steady marching with arm swings', 'Faster marching with arm punches', 'seated');
select private._seed_cardio('Standing step-touch cardio', '{}',
  '{"Step side to side","Swing your arms or reach them overhead","Keep a rhythm you can hold"}',
  'Small steps, hold a counter if you like', 'Steady rhythm, bigger arm swings', 'Wider, faster steps');

drop function private._seed_cardio(text, text[], text[], text, text, text, variation_kind);

-- generate_plan: a 5-10 minute finisher before the cool-down, when she turns it on
do $$
declare
  v_def text := pg_get_functiondef('public.generate_plan(integer, date, text)'::regprocedure);
  v_anchor text := '      if v_p.minutes_pref >= 30 or v_style.cool_always then';
  v_add text := $add$      -- Optional cardio finisher (5 to 10 minutes) before the cool-down
      if v_p.cardio_finisher then
        v_ex := private.choose_exercise(v_uid, 'cardio', v_seq, v_equipment, v_used, v_has_machines, v_impact);
        if v_ex is not null then
          v_used := v_used || v_ex;
          v_pos := v_pos + 1;
          insert into planned_exercises (user_id, planned_workout_id, position, variation_id, sets, reps_min, reps_max, target_rir, rest_seconds)
          values (v_uid, v_pw, v_pos,
                  (select id from exercise_variations where exercise_id = v_ex and level = case when v_style.gentle then 1 else 2 end limit 1),
                  1, 300, case when v_is_deload or v_p.minutes_pref < 30 then 300 else 600 end, 4, 0);
        end if;
      end if;

$add$;
begin
  if position(v_anchor in v_def) = 0 then raise exception 'generate_plan: cool-down anchor not found'; end if;
  if position('cardio_finisher' in v_def) = 0 then
    execute replace(v_def, v_anchor, v_add || v_anchor);
  end if;
end $$;

-- ---------- Single-workout items carry their equipment (machine weight steps, settings) ----------
create or replace function private.single_item(p_ex uuid, p_var uuid, p_sets integer, p_rmin integer, p_rmax integer, p_rir integer, p_rest integer, p_weighted boolean)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_array(jsonb_build_object(
    'variation_id', v.id, 'exercise_id', e.id, 'name', e.name, 'measure', e.measure, 'category', e.category,
    'muscle_groups', e.muscle_groups, 'equipment', e.equipment, 'kind', v.kind, 'cue', v.cue, 'uses_load', v.uses_load,
    'sets', p_sets,
    'reps_min', case when e.measure = 'seconds' then case when p_weighted then 20 else 60 end else p_rmin end,
    'reps_max', case when e.measure = 'seconds' then case when p_weighted then 40 else 90 end else p_rmax end,
    'target_rir', p_rir, 'rest_seconds', p_rest,
    'target_weight_kg', case when p_weighted then private.target_weight(auth.uid(), v.id, false) end))
  from exercises e join exercise_variations v on v.id = p_var
  where e.id = p_ex
$$;

-- ---------- Machine settings memory: "seat 4, pad 2" ----------
create table if not exists machine_settings (
  user_id uuid not null references profiles on delete cascade default auth.uid(),
  exercise_id uuid not null references exercises on delete cascade,
  note text not null check (char_length(note) between 1 and 80),
  updated_at timestamptz not null default now(),
  primary key (user_id, exercise_id)
);
alter table machine_settings enable row level security;
drop policy if exists own_rows on machine_settings;
create policy own_rows on machine_settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on machine_settings to authenticated;

-- ---------- Ease off / step up from session ratings ----------
create table if not exists plan_adjustments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles on delete cascade,
  kind text not null check (kind in ('eased', 'stepped_up')),
  created_at timestamptz not null default now()
);
alter table plan_adjustments enable row level security;
drop policy if exists own_read on plan_adjustments;
create policy own_read on plan_adjustments for select to authenticated using (user_id = (select auth.uid()));
grant select on plan_adjustments to authenticated;

-- Two finished sessions in a row rated too hard: the next 7 days get one set fewer and one more rep in reserve.
-- Two in a row rated too easy: the next 7 days get one rep less in reserve (weights already rise per exercise).
-- At most once a week, so one bad week can't spiral.
create or replace function private.adjust_from_ratings()
returns text language plpgsql security definer set search_path = public as $$
declare p_user uuid := auth.uid(); v_last session_rating[]; v_kind text; v_today date := private.local_today(p_user);
begin
  if p_user is null then return null; end if;
  select array_agg(rating order by finished_at desc) into v_last
    from (select rating, finished_at from workout_logs
           where user_id = p_user and finished_at is not null
           order by finished_at desc limit 2) x;
  if coalesce(cardinality(v_last), 0) < 2 then return null; end if;
  v_kind := case when v_last[1] = 'too_hard' and v_last[2] = 'too_hard' then 'eased'
                 when v_last[1] = 'too_easy' and v_last[2] = 'too_easy' then 'stepped_up' end;
  if v_kind is null then return null; end if;
  if exists (select 1 from plan_adjustments where user_id = p_user and created_at > now() - interval '7 days') then return null; end if;

  update planned_exercises pe
     set sets = case when v_kind = 'eased' then greatest(1, pe.sets - 1) else pe.sets end,
         target_rir = case when v_kind = 'eased' then least(5, pe.target_rir + 1) else greatest(1, pe.target_rir - 1) end
    from planned_workouts pw
    join user_plans up on up.id = pw.plan_id
    join exercise_variations v on true
    join exercises e on e.id = v.exercise_id
   where pe.planned_workout_id = pw.id and v.id = pe.variation_id
     and pe.user_id = p_user and up.is_active and pw.status = 'scheduled'
     and pw.scheduled_on between v_today and v_today + 6
     and e.category in ('strength', 'balance');

  insert into plan_adjustments (user_id, kind) values (p_user, v_kind);
  return v_kind;
end $$;
revoke all on function private.adjust_from_ratings() from public, anon;
grant execute on function private.adjust_from_ratings() to authenticated;

create or replace function public.finish_workout(p_workout uuid, p_rating session_rating default null)
returns jsonb language plpgsql set search_path = public as $$
declare v jsonb;
begin
  perform private.require_access();
  v := private.finish_workout_impl(p_workout, p_rating);
  return v || jsonb_build_object('adjustment', private.adjust_from_ratings());
end $$;
