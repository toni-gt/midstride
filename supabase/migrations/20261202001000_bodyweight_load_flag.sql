-- bodyweight_load_flag
-- Exercises with no weight equipment (bodyweight, bands, a bench or step) were left with
-- uses_load = true, so the workout player showed a "Weight 0 lb" field for them.
-- Turn the flag off for those, except versions whose cue adds a dumbbell or weight.

update exercise_variations v set uses_load = false
from exercises e
where e.id = v.exercise_id
  and v.uses_load
  and not (coalesce(e.equipment, '{}') && array['dumbbells', 'kettlebell', 'barbell', 'machine', 'cable']::text[])
  and coalesce(v.cue, '') !~* '(dumbbell|weight|kettlebell)';
