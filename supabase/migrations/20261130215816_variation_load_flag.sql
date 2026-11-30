-- variation_load_flag
-- Some easier versions drop the weight (e.g. Romanian deadlift -> bodyweight hip hinge).
-- Those must never get a target weight.

alter table exercise_variations add column uses_load boolean not null default true;

update exercise_variations v set uses_load = false
from exercises e
where e.id = v.exercise_id and (
  (e.name = 'Dumbbell Romanian deadlift' and v.kind = 'low_impact') or   -- hands on hips, no weight
  (e.name = 'Hip thrust' and v.kind = 'low_impact') or                  -- do it without weight
  (e.name = 'One-arm dumbbell row' and v.kind = 'seated')               -- seated band row
);

create or replace function private.target_weight(p_user uuid, p_variation uuid, p_deload boolean) returns numeric
  language sql stable set search_path = public as $$
  select case when not v.uses_load then null else
    private.round_load(
      coalesce(pr.working_weight_kg,
               e.start_weight_kg * case p.experience when 'new' then 1.0 when 'some' then 1.25 else 1.5 end)
      * case when p_deload then 0.85 else 1 end) end
  from exercise_variations v
  join exercises e on e.id = v.exercise_id
  join profiles p on p.id = p_user
  left join exercise_progress pr on pr.user_id = p_user and pr.variation_id = v.id
  where v.id = p_variation
$$;
