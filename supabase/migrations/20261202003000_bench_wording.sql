-- bench_wording
-- The demo photos now show a gym bench wherever a seat or support is needed (no chairs).
-- Match the text, while still letting people at home use a sturdy chair.

update exercise_variations v set cue = x.cue
from exercises e,
  (values
    ('Goblet squat', 'seated', 'Sit-to-stand from a bench or sturdy chair, holding the dumbbell'),
    ('Bodyweight hip hinge', 'harder', 'Single-leg hinge holding an upright bench or sturdy chair'),
    ('Reverse lunge', 'low_impact', 'Hold an upright bench or sturdy chair and shorten the step'),
    ('Banded overhead press', 'seated', 'Seated version on a bench or sturdy chair'),
    ('Banded seated row', 'seated', 'Sit on a bench or sturdy chair with the band anchored at chest height'),
    ('Banded pulldown', 'seated', 'Seated on a bench or sturdy chair'),
    ('Bird dog', 'standing', 'Standing version holding an upright bench or sturdy chair'),
    ('Pelvic floor breathing', 'seated', 'Seated on a bench or firm chair'),
    ('Thoracic open book', 'seated', 'Seated rotation, one hand holding the back of the bench')
  ) as x(name, kind, cue)
where e.id = v.exercise_id and e.name = x.name and v.kind::text = x.kind;

update exercises set instructions = array(
  select replace(replace(replace(replace(i,
    'Sit near the front of a sturdy chair', 'Sit near the front of a bench or sturdy chair'),
    'and hold a chair', 'and hold an upright bench or sturdy chair'),
    'holding a chair for balance', 'holding an upright bench or sturdy chair for balance'),
    'Sit near the edge of a chair', 'Sit near the edge of a bench or chair')
  from unnest(instructions) with ordinality as t(i, n) order by n)
where exists (select 1 from unnest(instructions) i where i ~* 'chair');
