-- Plans that really follow the chosen program, and real variety:
--  * split_templates gain a style, so each Library program has its own sessions.
--  * program_styles says how each program builds: split, gentler versions, machine preference.
--  * choose_exercise rotates evenly through the best options (the old hash order
--    picked the same exercise almost every time), can prefer machines and cap impact.
--  * generate_plan keeps an exercise for a whole phase (weeks 1-4, 5-8, 9-13) so she can
--    progress on it, then rotates to a new one; warm-ups and cool-downs rotate every session.

-- ---------- Templates per style ----------
alter table split_templates add column if not exists style text not null default 'standard';
alter table split_templates drop constraint if exists split_templates_pkey;
alter table split_templates add primary key (style, split, day_index, position);

-- Standard lower-body days pick up the new hamstring and hip work.
delete from split_templates where style = 'standard' and split = 'upper_lower' and day_index in (1, 3);
delete from split_templates where style = 'standard' and split = 'push_pull_legs' and day_index = 3;

create or replace function private._tpl(p_style text, p_split training_split, p_day int, p_title text, p_focus text, p_slots text[])
returns void language plpgsql set search_path = public as $$
declare i int; v text[];
begin
  for i in 1 .. cardinality(p_slots) loop
    v := string_to_array(p_slots[i], ' ');  -- 'pattern sets reps_min reps_max rest'
    insert into split_templates (style, split, day_index, title, focus, position, pattern, sets, reps_min, reps_max, rest_seconds)
    values (p_style, p_split, p_day, p_title, p_focus, i, v[1], v[2]::int, v[3]::int, v[4]::int, v[5]::int)
    on conflict (style, split, day_index, position) do update
      set title = excluded.title, focus = excluded.focus, pattern = excluded.pattern, sets = excluded.sets,
          reps_min = excluded.reps_min, reps_max = excluded.reps_max, rest_seconds = excluded.rest_seconds;
  end loop;
end $$;

select private._tpl('standard', 'upper_lower', 1, 'Lower body A', 'lower',
  '{"squat 3 8 12 90","hinge 3 8 12 90","glute 2 10 15 60","lunge 3 8 12 90","hamstring 2 10 15 60","core 2 10 15 60","hips 2 12 15 45"}');
select private._tpl('standard', 'upper_lower', 3, 'Lower body B', 'lower',
  '{"hinge 3 8 12 90","lunge 3 8 12 90","glute 2 10 15 60","squat 3 8 12 90","hips 2 12 15 45","calf 2 10 15 60","balance 2 20 40 45"}');
select private._tpl('standard', 'push_pull_legs', 3, 'Legs', 'legs',
  '{"squat 3 8 12 90","hinge 3 8 12 90","lunge 3 8 12 90","glute 2 10 15 60","hamstring 2 10 15 60","calf 2 10 15 60","core 2 10 15 60"}');

-- Ten-Minute Start: two compound moves, short rests.
select private._tpl('ten_minute', 'full_body', 1, 'Quick strength A', 'full body',
  '{"squat 2 8 12 60","push_h 2 8 12 60","glute 2 10 15 45","core 2 10 15 45","pull_h 2 8 12 60"}');
select private._tpl('ten_minute', 'full_body', 2, 'Quick strength B', 'full body',
  '{"hinge 2 8 12 60","pull_h 2 8 12 60","lunge 2 8 12 60","push_v 2 8 12 60","core 2 10 15 45"}');
select private._tpl('ten_minute', 'full_body', 3, 'Quick strength C', 'full body',
  '{"squat 2 8 12 60","pull_v 2 8 12 60","glute 2 10 15 45","push_h 2 8 12 60","balance 2 20 40 45"}');

-- Strong Bones: heavier, weight-bearing, loaded carries and calves.
select private._tpl('strong_bones', 'full_body', 1, 'Strong bones A', 'full body',
  '{"squat 3 6 10 120","push_v 3 6 10 120","pull_h 3 8 12 90","carry 2 20 40 60","hamstring 2 10 15 60","calf 2 10 15 60","balance 2 20 40 45"}');
select private._tpl('strong_bones', 'full_body', 2, 'Strong bones B', 'full body',
  '{"hinge 3 6 10 120","push_h 3 6 10 120","lunge 3 8 12 90","pull_v 3 8 12 90","carry 2 20 40 60","calf 2 10 15 60","balance 2 20 40 45"}');
select private._tpl('strong_bones', 'full_body', 3, 'Strong bones C', 'full body',
  '{"lunge 3 8 12 90","pull_h 3 6 10 120","squat 3 6 10 120","push_v 3 8 12 90","hips 2 12 15 45","carry 2 20 40 60","core 2 10 15 60"}');

-- Muscle Keeper: big compound lifts first, every session.
select private._tpl('muscle_keeper', 'full_body', 1, 'Keep strong A', 'full body',
  '{"squat 3 8 12 75","pull_v 3 8 12 75","push_h 3 8 12 75","glute 2 10 15 60","core 2 10 15 60","arms 2 10 15 60","carry 2 20 40 45"}');
select private._tpl('muscle_keeper', 'full_body', 2, 'Keep strong B', 'full body',
  '{"hinge 3 8 12 75","push_v 3 8 12 75","pull_h 3 8 12 75","lunge 2 8 12 75","core 2 10 15 60","calf 2 10 15 60","balance 2 20 40 45"}');
select private._tpl('muscle_keeper', 'full_body', 3, 'Keep strong C', 'full body',
  '{"lunge 3 8 12 75","push_h 3 8 12 75","pull_v 3 8 12 75","hamstring 2 10 15 60","hips 2 12 15 45","arms 2 10 15 60","core 2 10 15 60"}');

-- Joint-Kind: higher reps, gentler moves, mobility in every session.
select private._tpl('joint_kind', 'full_body', 1, 'Gentle strength A', 'full body',
  '{"squat 2 10 15 75","pull_h 2 10 15 75","mobility 2 8 10 30","glute 2 10 15 60","push_h 2 10 15 75","balance 2 20 40 45","core 2 10 15 60"}');
select private._tpl('joint_kind', 'full_body', 2, 'Gentle strength B', 'full body',
  '{"hips 2 12 15 60","pull_v 2 10 15 75","mobility 2 8 10 30","hinge 2 10 15 75","push_v 2 10 15 75","balance 2 20 40 45","core 2 10 15 60"}');
select private._tpl('joint_kind', 'full_body', 3, 'Gentle strength C', 'full body',
  '{"squat 2 10 15 75","pull_h 2 10 15 75","mobility 2 8 10 30","hamstring 2 10 15 60","push_h 2 10 15 75","balance 2 20 40 45","quad 2 10 15 60"}');

-- Machine Confidence (gym): machines and cables first.
select private._tpl('machine_starter', 'full_body', 1, 'Machines A', 'full body',
  '{"squat 3 10 12 75","push_h 3 10 12 75","pull_v 3 10 12 75","hamstring 2 10 15 60","hips 2 12 15 45","core 2 10 15 60","calf 2 10 15 60"}');
select private._tpl('machine_starter', 'full_body', 2, 'Machines B', 'full body',
  '{"quad 3 10 12 75","pull_h 3 10 12 75","push_v 3 10 12 75","glute 2 10 15 60","hips 2 12 15 45","arms 2 10 15 60","core 2 10 15 60"}');
select private._tpl('machine_starter', 'full_body', 3, 'Machines C', 'full body',
  '{"squat 3 10 12 75","pull_v 3 10 12 75","push_h 3 10 12 75","hamstring 2 10 15 60","pull_h 2 10 12 75","hips 2 12 15 45","core 2 10 15 60"}');

-- Glutes & Legs (gym): two glute days and two upper days.
select private._tpl('glute_focus', 'upper_lower', 1, 'Glutes & hamstrings', 'lower',
  '{"glute 4 8 12 90","hinge 3 8 12 90","hamstring 3 10 15 60","hips 3 12 15 45","lunge 2 8 12 90","core 2 10 15 60","calf 2 10 15 60"}');
select private._tpl('glute_focus', 'upper_lower', 2, 'Upper body A', 'upper',
  '{"pull_v 3 8 12 90","push_h 3 8 12 90","pull_h 3 8 12 90","push_v 2 10 12 75","arms 2 10 15 60","core 2 10 15 60","carry 2 20 40 45"}');
select private._tpl('glute_focus', 'upper_lower', 3, 'Glutes & quads', 'lower',
  '{"squat 3 8 12 90","glute 3 10 15 75","lunge 3 8 12 90","quad 2 10 15 60","hips 3 12 15 45","calf 2 10 15 60","balance 2 20 40 45"}');
select private._tpl('glute_focus', 'upper_lower', 4, 'Upper body B', 'upper',
  '{"pull_h 3 8 12 90","push_v 3 8 12 90","pull_v 3 8 12 90","push_h 2 10 12 75","arms 2 10 15 60","carry 2 20 40 45","core 2 10 15 60"}');

-- Gym Strength: lower reps, longer rests on the big lifts.
select private._tpl('gym_strength', 'full_body', 1, 'Strength A', 'full body',
  '{"squat 4 5 8 150","push_h 4 5 8 150","pull_v 3 6 10 120","hinge 3 6 10 120","core 2 10 15 60","carry 2 20 40 60","calf 2 10 15 60"}');
select private._tpl('gym_strength', 'full_body', 2, 'Strength B', 'full body',
  '{"hinge 4 5 8 150","push_v 3 6 10 120","pull_h 4 6 10 120","lunge 3 8 10 90","hamstring 2 10 12 60","core 2 10 15 60","arms 2 10 15 60"}');
select private._tpl('gym_strength', 'full_body', 3, 'Strength C', 'full body',
  '{"squat 4 5 8 150","pull_h 3 6 10 120","push_h 3 6 10 120","glute 3 8 12 90","push_v 2 8 12 90","hips 2 12 15 45","core 2 10 15 60"}');

drop function private._tpl(text, training_split, int, text, text, text[]);

-- ---------- How each program builds ----------
create table if not exists program_styles (
  key text primary key,
  template_style text not null,
  split training_split,               -- null: from days per week
  gentle boolean not null default false,  -- easiest versions, no impact
  machines text not null default 'auto' check (machines in ('auto', 'always')),
  cool_always boolean not null default false
);
alter table program_styles enable row level security;
drop policy if exists read_styles on program_styles;
create policy read_styles on program_styles for select to authenticated using (true);
grant select on program_styles to authenticated;

insert into program_styles (key, template_style, split, gentle, machines, cool_always) values
  ('standard',          'standard',        null,             false, 'auto',   false),
  ('ten-minute-start',  'ten_minute',      'full_body',      false, 'auto',   false),
  ('strong-bones',      'strong_bones',    'full_body',      false, 'auto',   false),
  ('muscle-keeper',     'muscle_keeper',   'full_body',      false, 'auto',   false),
  ('joint-kind',        'joint_kind',      'full_body',      true,  'auto',   true),
  ('upper-lower',       'standard',        'upper_lower',    false, 'auto',   false),
  ('shift-worker',      'standard',        'full_body',      false, 'auto',   false),
  ('push-pull-legs',    'standard',        'push_pull_legs', false, 'auto',   false),
  ('machine-starter',   'machine_starter', 'full_body',      false, 'always', false),
  ('gym-glutes',        'glute_focus',     'upper_lower',    false, 'auto',   false),
  ('gym-strength',      'gym_strength',    'full_body',      false, 'auto',   false)
on conflict (key) do update set template_style = excluded.template_style, split = excluded.split,
  gentle = excluded.gentle, machines = excluded.machines, cool_always = excluded.cool_always;

alter table user_plans add column if not exists program_key text references program_styles(key);

-- ---------- Exercise choice: rotate evenly through the best options ----------
drop function if exists private.choose_exercise(uuid, text, integer, text[], uuid[]);
create function private.choose_exercise(p_user uuid, p_pattern text, p_rot integer, p_equipment text[], p_avoid uuid[],
                                        p_machines boolean default false, p_max_impact int default 3)
returns uuid language sql stable set search_path = public as $$
  with c as (
    select e.id, e.name,
        (case when ep.pref = 'favorite' then 0 else 10000 end)
      + (case when e.loads_joints && p.mobility_limits then 1000 else 0 end)
      + (case when p_machines and not (e.equipment && array['machine', 'cable']) then 100 else 0 end)
      -- She has equipment and some experience: equipped strength moves before bodyweight ones
      + (case when p.experience <> 'new' and e.category = 'strength' and cardinality(e.equipment) = 0
               and coalesce(p_equipment, '{}') && array['dumbbells', 'kettlebell', 'bands', 'cable', 'machine'] then 10 else 0 end)
      + (case when cardinality(p.focus_muscles) > 0 and not (e.muscle_groups && p.focus_muscles) then 1 else 0 end) as score
    from exercises e
    join profiles p on p.id = p_user
    left join exercise_prefs ep on ep.user_id = p_user and ep.exercise_id = e.id
    where e.pattern = p_pattern
      and e.equipment <@ (coalesce(p_equipment, '{}') || array['chair', 'wall', 'mat'])
      and ep.pref is distinct from 'excluded'
      and not (e.is_floor and 'no_floor' = any (p.mobility_limits))
      and not (e.muscle_groups && p.excluded_muscles)
      and e.id <> all (coalesce(p_avoid, '{}'))
      and e.impact_level <= p_max_impact
  ), top as (select * from c where score = (select min(score) from c))
  select id from top
  order by hashtext(name), name
  offset mod(abs(p_rot), greatest((select count(*) from top), 1)::int)
  limit 1
$$;
revoke all on function private.choose_exercise(uuid, text, integer, text[], uuid[], boolean, int) from public;
grant execute on function private.choose_exercise(uuid, text, integer, text[], uuid[], boolean, int) to authenticated;

-- Variation: gentle programs take the easiest; never a dumbbell version she has no dumbbells for.
drop function if exists private.choose_variation(uuid, uuid);
create function private.choose_variation(p_user uuid, p_exercise uuid, p_gentle boolean default false)
returns uuid language sql stable set search_path = public as $$
  select v.id
  from exercise_variations v
  join exercises e on e.id = v.exercise_id
  join profiles p on p.id = p_user
  left join lateral (select g.equipment from gym_profiles g where g.user_id = p_user
                     order by g.is_default desc, g.created_at limit 1) gym on true
  where v.exercise_id = p_exercise
  order by
    (v.uses_load and cardinality(e.equipment) = 0
       and not (coalesce(gym.equipment, '{}') && array['dumbbells', 'kettlebell'])) asc,
    case
      when p_gentle then v.level
      when e.loads_joints && p.mobility_limits then case v.level when 1 then 0 when 2 then 1 else 2 end
      when p.experience = 'experienced' then case v.level when 3 then 0 when 2 then 1 else 2 end
      else case v.level when 2 then 0 when 1 then 1 else 2 end end
  limit 1
$$;
revoke all on function private.choose_variation(uuid, uuid, boolean) from public;
grant execute on function private.choose_variation(uuid, uuid, boolean) to authenticated;

-- ---------- The plan builder ----------
drop function if exists public.generate_plan(integer, date);
create function public.generate_plan(p_weeks int default 13, p_start date default null, p_program text default null)
returns uuid language plpgsql set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_p profiles%rowtype;
  v_style program_styles%rowtype;
  v_tstyle text;
  v_equipment text[];
  v_gym uuid;
  v_has_machines boolean;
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
  v_phase int;
  v_occ int;
  v_total int;
  v_machines boolean;
  v_impact int;
  v_key text;
  v_map jsonb := '{}';
  v_slotkey text;
  v_prev uuid;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if p_weeks not between 1 and 16 then raise exception 'Plans run 1 to 16 weeks'; end if;
  select * into v_p from profiles where id = v_uid;
  v_today := private.local_today(v_uid);
  v_start := greatest(coalesce(p_start, v_today), v_today);

  -- Program: the one asked for, else the one she is already on, else standard
  v_key := coalesce(p_program,
                    (select program_key from user_plans where user_id = v_uid and is_active order by created_at desc limit 1),
                    'standard');
  select * into v_style from program_styles where key = v_key;
  if not found then raise exception 'Unknown program'; end if;
  v_impact := case when v_style.gentle then 0 else 3 end;

  select id, equipment into v_gym, v_equipment from gym_profiles
  where user_id = v_uid order by is_default desc, created_at limit 1;
  v_has_machines := coalesce(v_equipment, '{}') && array['machine', 'cable'];

  v_dpw := least(v_p.days_per_week, 6);
  v_split := coalesce(v_style.split,
                      (case when v_dpw <= 3 then 'full_body' when v_dpw = 4 then 'upper_lower' else 'push_pull_legs' end)::training_split);
  v_tstyle := case when exists (select 1 from split_templates where style = v_style.template_style and split = v_split)
                   then v_style.template_style else 'standard' end;
  v_slots := case when v_p.minutes_pref <= 10 then 2 when v_p.minutes_pref <= 20 then 3 when v_p.minutes_pref <= 30 then 5 when v_p.minutes_pref <= 45 then 6 else 7 end;
  -- 9+ weeks: a lighter week every 4th week (4, 8, 12). Shorter plans: the last week. First one stored.
  v_deload := case when p_weeks >= 9 then 4 when p_weeks >= 4 then p_weeks else null end;
  select count(distinct day_index) into v_ndays from split_templates where style = v_tstyle and split = v_split;

  -- Retire the old plan and clear its future sessions
  delete from planned_workouts pw using user_plans up
   where pw.plan_id = up.id and up.user_id = v_uid and up.is_active
     and pw.status = 'scheduled' and pw.scheduled_on >= v_today;
  update user_plans set is_active = false where user_id = v_uid and is_active;

  insert into user_plans (user_id, gym_profile_id, split, days_per_week, minutes, weeks, deload_week, starts_on, program_key)
  values (v_uid, v_gym, v_split, v_dpw, v_p.minutes_pref, p_weeks, v_deload, v_start, v_key)
  returning id into v_plan;

  for w in 1 .. p_weeks loop
    v_is_deload := case when p_weeks >= 9 then w % 4 = 0 else coalesce(w = v_deload, false) end;
    -- Phases: same exercises for about a month so she can progress, then fresh ones
    v_phase := case when p_weeks >= 9 then least(3, (w - 1) / 4 + 1)
                    when p_weeks >= 6 then case when w > p_weeks / 2 then 2 else 1 end
                    else 1 end;
    v_dates := private.week_dates(v_uid, v_start + (w - 1) * 7, v_dpw, v_dpw);
    for i in 1 .. coalesce(cardinality(v_dates), 0) loop
      v_seq := v_seq + 1;
      v_dayidx := ((v_seq - 1) % v_ndays) + 1;
      select title, focus into v_title, v_focus from split_templates
       where style = v_tstyle and split = v_split and day_index = v_dayidx limit 1;

      insert into planned_workouts (user_id, plan_id, week, sequence, scheduled_on, title, focus, is_deload)
      values (v_uid, v_plan, w, v_seq, v_dates[i], v_title, v_focus, v_is_deload)
      returning id into v_pw;

      v_pos := 0;
      v_used := '{}';

      -- Warm-up first, a different one each session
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
                    where style = v_tstyle and split = v_split and day_index = v_dayidx
                    order by position limit v_slots loop
        -- Which time this pattern comes up in the cycle, and how often in all, so each
        -- occurrence and each phase lands on a different exercise.
        select count(*) filter (where t.day_index < v_dayidx or (t.day_index = v_dayidx and t.position < v_slot.position)),
               count(*)
          into v_occ, v_total
          from split_templates t
         where t.style = v_tstyle and t.split = v_split and t.pattern = v_slot.pattern and t.position <= v_slots;
        v_machines := v_has_machines and (v_style.machines = 'always' or (v_slot.position + v_phase) % 2 = 0);
        -- Avoid what this slot had last phase, when there is something else to choose
        v_slotkey := v_dayidx || ':' || v_slot.position;
        v_prev := (v_map ->> ((v_phase - 1) || ':' || v_slotkey))::uuid;
        v_ex := coalesce(
          private.choose_exercise(v_uid, v_slot.pattern, v_occ + (v_phase - 1) * greatest(v_total, 1), v_equipment, array_remove(v_used || v_prev, null), v_machines, v_impact),
          private.choose_exercise(v_uid, v_slot.pattern, v_occ + (v_phase - 1) * greatest(v_total, 1), v_equipment, array_remove(v_used || v_prev, null), false, v_impact),
          private.choose_exercise(v_uid, v_slot.pattern, v_occ + (v_phase - 1) * greatest(v_total, 1), v_equipment, v_used, false, 3));
        continue when v_ex is null;
        v_map := v_map || jsonb_build_object(v_phase || ':' || v_slotkey, v_ex);
        v_used := v_used || v_ex;
        v_var := private.choose_variation(v_uid, v_ex, v_style.gentle);
        select measure into v_measure from exercises where id = v_ex;
        v_sets := case when v_p.experience = 'new' then greatest(2, v_slot.sets - 1) else v_slot.sets end;
        if v_is_deload then v_sets := greatest(1, v_sets - 1); end if;
        v_pos := v_pos + 1;
        insert into planned_exercises (user_id, planned_workout_id, position, variation_id, sets,
                                       reps_min, reps_max, target_rir, target_weight_kg, rest_seconds)
        values (v_uid, v_pw, v_pos, v_var, v_sets,
                case when v_measure = 'seconds' then 20 else v_slot.reps_min end,
                case when v_measure = 'seconds' then 40 else v_slot.reps_max end,
                least(5, (case when v_p.experience = 'new' or v_style.gentle then 3 else 2 end) + (case when v_is_deload then 2 else 0 end)),
                private.target_weight(v_uid, v_var, v_is_deload),
                v_slot.rest_seconds);
      end loop;

      -- Cool-down stretch for sessions of 30 minutes or more (every session in gentle programs)
      if v_p.minutes_pref >= 30 or v_style.cool_always then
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
revoke all on function public.generate_plan(int, date, text) from public, anon;
grant execute on function public.generate_plan(int, date, text) to authenticated;

-- ---------- Single workouts: two new focuses ----------
create or replace function private.build_single_workout_impl(p_focus text, p_minutes integer default 20)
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
  v_machines boolean;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if p_focus not in ('full_body', 'upper', 'lower', 'core_balance', 'gentle', 'glutes', 'gym') then raise exception 'Unknown focus'; end if;
  if p_minutes not in (10, 20, 30, 45, 60) then raise exception 'Choose 10, 20, 30, 45 or 60 minutes'; end if;
  select * into v_p from profiles where id = v_uid;
  select equipment into v_equipment from gym_profiles where user_id = v_uid order by is_default desc, created_at limit 1;
  v_machines := coalesce(v_equipment, '{}') && array['machine', 'cable'];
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
    for v_slot in select * from split_templates where style = 'standard' and split = v_split and day_index = v_day order by position limit v_slots loop
      v_ex := private.choose_exercise(v_uid, v_slot.pattern, v_rot + v_slot.position, v_equipment, v_used,
                                      v_machines and (v_rot + v_slot.position) % 2 = 0);
      continue when v_ex is null;
      v_used := v_used || v_ex;
      v_var := private.choose_variation(v_uid, v_ex);
      v_sets := case when v_p.experience = 'new' then greatest(2, v_slot.sets - 1) else v_slot.sets end;
      v_out := v_out || private.single_item(v_ex, v_var, v_sets, v_slot.reps_min, v_slot.reps_max,
                                            case when v_p.experience = 'new' then 3 else 2 end, v_slot.rest_seconds, true);
    end loop;
  elsif p_focus in ('glutes', 'gym') then
    v_title := case p_focus when 'glutes' then 'Glutes & legs' else 'Gym machines' end;
    foreach v_pattern in array case p_focus
        when 'glutes' then array['glute', 'hinge', 'hips', 'lunge', 'hamstring', 'squat', 'calf']
        else array['squat', 'pull_v', 'push_h', 'hamstring', 'pull_h', 'push_v', 'hips'] end loop
      v_i := v_i + 1;
      exit when v_i > v_slots;
      v_ex := coalesce(private.choose_exercise(v_uid, v_pattern, v_rot + v_i, v_equipment, v_used, p_focus = 'gym' and v_machines),
                       private.choose_exercise(v_uid, v_pattern, v_rot + v_i, v_equipment, v_used));
      continue when v_ex is null;
      v_used := v_used || v_ex;
      v_var := private.choose_variation(v_uid, v_ex);
      v_out := v_out || private.single_item(v_ex, v_var, case when v_p.experience = 'new' then 2 else 3 end, 8, 12,
                                            case when v_p.experience = 'new' then 3 else 2 end, 75, true);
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
      v_var := case when p_focus = 'gentle' then private.choose_variation(v_uid, v_ex, true)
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
