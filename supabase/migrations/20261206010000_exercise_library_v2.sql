-- Exercise library v2: ~45 new exercises (gym machines and cables, more home moves,
-- hamstring / hip / quad accessories, more warm-ups, cool-downs and mobility),
-- plus start weights for bodyweight moves whose harder version adds dumbbells.
-- Every exercise gets three versions: easier (level 1), standard (level 2), harder (level 3).

create or replace function private._seed_ex(
  p_name text, p_pattern text, p_cat exercise_category, p_equipment text[], p_floor boolean,
  p_impact smallint, p_start numeric, p_joints text[], p_muscles text[], p_unilateral boolean,
  p_measure text, p_instructions text[],
  p_k1 variation_kind, p_c1 text, p_l1 boolean,
  p_c2 text, p_l2 boolean,
  p_c3 text, p_l3 boolean)
returns void language plpgsql set search_path = public as $$
declare v_id uuid;
begin
  insert into exercises (name, pattern, category, equipment, is_floor, impact_level, start_weight_kg,
                         loads_joints, muscle_groups, unilateral, measure, instructions)
  values (p_name, p_pattern, p_cat, p_equipment, p_floor, p_impact, p_start,
          p_joints, p_muscles, p_unilateral, p_measure, p_instructions)
  on conflict (name) do nothing
  returning id into v_id;
  if v_id is null then return; end if;
  insert into exercise_variations (exercise_id, kind, level, cue, uses_load) values
    (v_id, p_k1, 1, p_c1, p_l1),
    (v_id, 'standard', 2, p_c2, p_l2),
    (v_id, 'harder', 3, p_c3, p_l3);
end $$;

-- ---------- Gym: machines and cables ----------
select private._seed_ex('Hip abduction machine', 'hips', 'strength', '{machine}', false, 0::smallint, 15, '{}', '{glutes,hips}', false, 'reps',
  '{"Sit tall with the pads on the outside of your knees","Press your knees out against the pads","Let them come back slowly"}',
  'low_impact', 'Lighter weight and a smaller range', true,
  'Lean slightly forward to feel your glutes', true,
  'Hold for 2 seconds at the widest point', true);
select private._seed_ex('Hip adduction machine', 'hips', 'strength', '{machine}', false, 0::smallint, 15, '{}', '{legs,hips}', false, 'reps',
  '{"Sit tall with the pads on the inside of your knees","Squeeze your knees together","Open back out slowly"}',
  'low_impact', 'Start with the legs only a little apart', true,
  'Slow on the way out', true,
  'Pause for 2 seconds at the squeeze', true);
select private._seed_ex('Leg curl', 'hamstring', 'strength', '{machine}', false, 0::smallint, 15, '{knee}', '{legs}', false, 'reps',
  '{"Set the pad just above your heels","Curl your heels toward you","Let the weight back up with control"}',
  'low_impact', 'Lighter weight, slow and smooth', true,
  'Keep your hips pressed into the seat', true,
  'Take 3 seconds on the way back', true);
select private._seed_ex('Leg extension', 'quad', 'strength', '{machine}', false, 0::smallint, 15, '{knee}', '{legs}', false, 'reps',
  '{"Sit back with the pad on the front of your ankles","Straighten your knees to lift the pad","Lower it slowly"}',
  'low_impact', 'Lighter weight, stop short of locking out', true,
  'Squeeze the top of your thighs at the top', true,
  'Pause for 2 seconds at the top', true);
select private._seed_ex('Smith machine squat', 'squat', 'strength', '{machine}', false, 0::smallint, 20, '{knee}', '{legs,glutes}', false, 'reps',
  '{"Set the bar across your upper back, feet slightly in front","Sit your hips back and down","Press through your whole foot to stand"}',
  'low_impact', 'Squat down to a bench behind you', true,
  'Feet a little forward, sit back', true,
  'Pause for 2 seconds at the bottom', true);
select private._seed_ex('Assisted pull-up machine', 'pull_v', 'strength', '{machine}', false, 0::smallint, null, '{shoulder}', '{back,arms}', false, 'reps',
  '{"Kneel or stand on the pad and take the handles","Pull your chest up toward the handles","Lower all the way with control"}',
  'low_impact', 'Use plenty of assistance and a shorter pull', false,
  'Pick the assistance that lets you do 8 to 12', false,
  'Use less assistance than last time', false);
select private._seed_ex('Shoulder press machine', 'push_v', 'strength', '{machine}', false, 0::smallint, 10, '{shoulder}', '{shoulders,arms}', false, 'reps',
  '{"Sit tall with your back against the pad","Press the handles up overhead","Lower to shoulder height"}',
  'low_impact', 'Lighter weight, stop just below full reach', true,
  'Ribs down, back against the pad', true,
  'Take 3 seconds to lower', true);
select private._seed_ex('Pec deck', 'push_h', 'strength', '{machine}', false, 0::smallint, 10, '{shoulder}', '{chest}', false, 'reps',
  '{"Sit tall with your forearms or hands on the pads","Bring your arms together in front of your chest","Open back slowly"}',
  'low_impact', 'Lighter weight, smaller opening', true,
  'Hug a big tree', true,
  'Pause for 2 seconds with your arms together', true);
select private._seed_ex('Cable glute kickback', 'glute', 'strength', '{cable}', false, 0::smallint, 5, '{}', '{glutes}', true, 'reps',
  '{"Attach the ankle strap and face the machine","Hold on and kick the leg straight back","Return slowly, then switch sides"}',
  'low_impact', 'No weight, just the movement', true,
  'Squeeze your glute, keep your back still', true,
  'Pause for 2 seconds at the top', true);
select private._seed_ex('Cable face pull', 'pull_h', 'strength', '{cable}', false, 0::smallint, 7.5, '{shoulder}', '{back,shoulders}', false, 'reps',
  '{"Set the rope at face height","Pull the rope toward your face, elbows high","Return slowly"}',
  'low_impact', 'Lighter weight, elbows a little lower', true,
  'Pull the rope apart as it reaches your face', true,
  'Pause for 2 seconds at your face', true);
select private._seed_ex('Cable triceps pushdown', 'arms', 'strength', '{cable}', false, 0::smallint, 10, '{}', '{arms}', false, 'reps',
  '{"Hold the bar or rope at chest height","Keep your elbows by your sides and press down","Let it rise back to chest height"}',
  'low_impact', 'Lighter weight, slower', true,
  'Elbows stay pinned to your sides', true,
  'Pause for 2 seconds at the bottom', true);
select private._seed_ex('Cable biceps curl', 'arms', 'strength', '{cable}', false, 0::smallint, 7.5, '{}', '{arms}', false, 'reps',
  '{"Hold the bar at the low pulley, palms up","Curl it up toward your shoulders","Lower slowly"}',
  'low_impact', 'Lighter weight, slower', true,
  'Elbows stay by your sides', true,
  'Take 3 seconds to lower', true);
select private._seed_ex('Seated calf raise machine', 'calf', 'strength', '{machine}', false, 0::smallint, 15, '{}', '{calves}', false, 'reps',
  '{"Sit with the pad on your thighs and the balls of your feet on the step","Raise your heels as high as you can","Lower slowly for a stretch"}',
  'low_impact', 'Lighter weight, smaller range', true,
  'All the way up, all the way down', true,
  'Pause for 2 seconds at the top', true);
select private._seed_ex('45° back extension', 'hinge', 'strength', '{machine}', false, 0::smallint, 5, '{back}', '{back,glutes}', false, 'reps',
  '{"Set the pad at your hip bones","Lower your chest with a long back","Squeeze your glutes to come back up"}',
  'low_impact', 'Smaller range, arms crossed', false,
  'Long back, squeeze your glutes', false,
  'Hold a weight plate at your chest', true);

-- ---------- Home: dumbbells and bands ----------
select private._seed_ex('Dumbbell bent-over row', 'pull_h', 'strength', '{dumbbells}', false, 0::smallint, 6, '{back}', '{back,arms}', false, 'reps',
  '{"Hold a dumbbell in each hand and hinge forward","Pull both elbows back past your ribs","Lower with control"}',
  'low_impact', 'Rest your chest on an incline bench or lean on a counter with one hand', true,
  'Flat back, squeeze your shoulder blades', true,
  'Pause for 2 seconds at the top', true);
select private._seed_ex('Dumbbell sumo squat', 'squat', 'strength', '{dumbbells}', false, 0::smallint, 8, '{knee}', '{legs,glutes,hips}', false, 'reps',
  '{"Stand wide with toes turned out, holding one dumbbell between your legs","Sit straight down","Stand tall and squeeze your glutes"}',
  'low_impact', 'Squat down to a chair behind you', true,
  'Knees open over your toes', true,
  'Pause for 2 seconds at the bottom', true);
select private._seed_ex('Dumbbell hammer curl', 'arms', 'strength', '{dumbbells}', false, 0::smallint, 4, '{wrist}', '{arms}', false, 'reps',
  '{"Hold dumbbells by your sides, palms facing in","Curl them up toward your shoulders","Lower slowly"}',
  'seated', 'Sit on a chair and curl one arm at a time', true,
  'Elbows stay by your sides', true,
  'Take 3 seconds to lower', true);
select private._seed_ex('Dumbbell split squat', 'lunge', 'strength', '{dumbbells}', false, 0::smallint, 4, '{knee}', '{legs,glutes}', true, 'reps',
  '{"Stand in a long staggered stance holding dumbbells","Lower your back knee toward the floor","Push through the front foot to rise"}',
  'low_impact', 'One dumbbell only, hold a counter with the other hand', true,
  'Tall chest, front knee over your foot', true,
  'Take 3 seconds on the way down', true);
select private._seed_ex('Dumbbell front raise', 'push_v', 'strength', '{dumbbells}', false, 0::smallint, 2, '{shoulder}', '{shoulders}', false, 'reps',
  '{"Hold dumbbells in front of your thighs","Raise them in front of you to shoulder height","Lower slowly"}',
  'seated', 'Sit tall and raise one arm at a time', true,
  'Stop at shoulder height', true,
  'Pause for 2 seconds at the top', true);
select private._seed_ex('Band face pull', 'pull_h', 'strength', '{bands}', false, 0::smallint, null, '{shoulder}', '{back,shoulders}', false, 'reps',
  '{"Anchor a band at face height","Pull the band toward your face, elbows high","Return slowly"}',
  'low_impact', 'Lighter band, elbows a little lower', false,
  'Pull the band apart as it reaches your face', false,
  'Step back for more tension', false);
select private._seed_ex('Band straight-arm pulldown', 'pull_v', 'strength', '{bands}', false, 0::smallint, null, '{shoulder}', '{back}', false, 'reps',
  '{"Anchor a band high, hold it with straight arms","Sweep your hands down to your thighs","Let them rise slowly"}',
  'low_impact', 'Lighter band, smaller range', false,
  'Arms long, shoulders down', false,
  'Pause for 2 seconds at your thighs', false);
select private._seed_ex('Band hamstring curl', 'hamstring', 'strength', '{bands}', false, 0::smallint, null, '{knee}', '{legs}', true, 'reps',
  '{"Anchor a band low and loop it around one ankle","Hold a counter and curl your heel toward your glute","Lower slowly, then switch sides"}',
  'low_impact', 'Lighter band, smaller curl', false,
  'Knees stay side by side', false,
  'Step further away for more tension', false);
select private._seed_ex('Standing band chest press', 'push_h', 'strength', '{bands}', false, 0::smallint, null, '{shoulder}', '{chest,arms}', false, 'reps',
  '{"Anchor a band behind you at chest height","Press your hands straight forward","Return slowly"}',
  'low_impact', 'Lighter band, one arm at a time', false,
  'Staggered stance, ribs down', false,
  'Step forward for more tension', false);
select private._seed_ex('Seated band abduction', 'hips', 'strength', '{bands}', false, 0::smallint, null, '{}', '{glutes,hips}', false, 'reps',
  '{"Sit on the edge of a chair with a band above your knees","Press your knees out","Let them come back slowly"}',
  'low_impact', 'Lighter band, smaller range', false,
  'Sit tall, press out evenly', false,
  'Lean forward slightly and hold each rep for 2 seconds', false);

-- ---------- No equipment ----------
select private._seed_ex('Standing hamstring curl', 'hamstring', 'strength', '{}', false, 0::smallint, 1, '{knee}', '{legs}', true, 'reps',
  '{"Hold a counter or chair","Curl one heel up toward your glute","Lower slowly, then switch sides"}',
  'low_impact', 'Smaller curl, slower', false,
  'Knees stay side by side', false,
  'Wear an ankle weight or squeeze a light dumbbell between your feet', true);
select private._seed_ex('Standing side leg raise', 'hips', 'strength', '{}', false, 0::smallint, null, '{}', '{glutes,hips}', true, 'reps',
  '{"Hold a counter or chair","Lift one leg out to the side, toes forward","Lower slowly, then switch sides"}',
  'low_impact', 'Smaller lift', false,
  'Stand tall, do not lean away', false,
  'Add a band above your knees', false);
select private._seed_ex('Side-lying leg raise', 'hips', 'strength', '{}', true, 0::smallint, null, '{}', '{glutes,hips}', true, 'reps',
  '{"Lie on your side, bottom knee bent","Lift your top leg, toes forward","Lower slowly, then switch sides"}',
  'low_impact', 'Smaller lift, rest your head on your arm', false,
  'Hips stacked, do not roll back', false,
  'Add a band above your knees', false);
select private._seed_ex('Seated adductor squeeze', 'hips', 'strength', '{}', false, 0::smallint, null, '{}', '{legs,hips}', false, 'reps',
  '{"Sit on a chair with a pillow or ball between your knees","Squeeze your knees together","Hold briefly, then relax"}',
  'low_impact', 'Gentle squeeze', false,
  'Squeeze and hold for 3 seconds', false,
  'Squeeze and hold for 10 seconds', false);
select private._seed_ex('Seated knee extension', 'quad', 'strength', '{}', false, 0::smallint, 1, '{knee}', '{legs}', true, 'reps',
  '{"Sit tall on a chair","Straighten one knee until your leg is level","Lower slowly, then switch sides"}',
  'low_impact', 'Smaller range, slower', false,
  'Squeeze the top of your thigh', false,
  'Wear an ankle weight or add a band', true);
select private._seed_ex('Band Spanish squat', 'quad', 'strength', '{bands}', false, 0::smallint, null, '{knee}', '{legs}', false, 'reps',
  '{"Loop a long band around a sturdy post and behind your knees","Step back until it is snug, then sit back with shins upright","Stand tall, pressing your knees back into the band"}',
  'low_impact', 'Shallow squat, hold the post', false,
  'Shins stay upright, chest tall', false,
  'Hold the bottom for 3 seconds', false);
select private._seed_ex('Wall slide', 'pull_v', 'strength', '{}', false, 0::smallint, null, '{shoulder}', '{back,shoulders}', false, 'reps',
  '{"Stand with your back and forearms against a wall","Slide your arms up as high as is comfortable","Pull your elbows down toward your ribs"}',
  'low_impact', 'Smaller range, step your feet away from the wall', false,
  'Keep your forearms on the wall', false,
  'Lift your forearms off the wall at the top', false);
select private._seed_ex('Shopping bag carry', 'carry', 'strength', '{}', false, 0::smallint, null, '{}', '{core,arms,legs}', false, 'seconds',
  '{"Fill two bags with something heavy, like water bottles","Stand tall and walk slowly","Set them down with a straight back"}',
  'low_impact', 'Lighter bags, shorter walk', false,
  'Shoulders down, walk tall', false,
  'Heavier bags or a longer walk', false);
select private._seed_ex('Standing oblique crunch', 'core', 'strength', '{}', false, 0::smallint, null, '{}', '{core}', true, 'reps',
  '{"Stand tall with hands behind your head","Lift one knee and bring the elbow down toward it","Return and switch sides"}',
  'low_impact', 'Hold a counter with one hand', false,
  'Slow, squeeze your side', false,
  'Hold a light dumbbell overhead', true);
select private._seed_ex('Seated knee lifts', 'core', 'strength', '{}', false, 0::smallint, null, '{}', '{core}', false, 'reps',
  '{"Sit tall at the front of a chair, hands on the sides","Lean back slightly","Lift one or both knees, then lower slowly"}',
  'seated', 'One knee at a time', false,
  'Both knees together, tall chest', false,
  'Hold the knees up for 3 seconds', false);

-- ---------- Balance and carries ----------
select private._seed_ex('Supported single-leg RDL', 'balance', 'balance', '{}', false, 0::smallint, 2, '{back}', '{legs,glutes,core}', true, 'reps',
  '{"Hold a counter with one hand","Hinge forward as the back leg lifts behind you","Squeeze your glute to stand tall, then switch sides"}',
  'low_impact', 'Keep the back toe touching the floor', false,
  'Long line from head to heel', false,
  'Hold a light dumbbell in the free hand', true);
select private._seed_ex('Standing march hold', 'balance', 'balance', '{}', false, 0::smallint, null, '{}', '{core,legs}', true, 'seconds',
  '{"Stand next to a counter","Lift one knee to hip height and hold","Lower and switch sides"}',
  'low_impact', 'Lift the knee only a little', false,
  'Fingertips on the counter only if needed', false,
  'Let go of the counter', false);
select private._seed_ex('Suitcase carry', 'carry', 'strength', '{dumbbells}', false, 0::smallint, 6, '{}', '{core,arms}', true, 'seconds',
  '{"Hold one dumbbell at your side","Walk tall without leaning","Switch hands halfway"}',
  'low_impact', 'Lighter weight, shorter walk', true,
  'Stand tall, do not lean to the weight', true,
  'Heavier weight or a longer walk', true);

-- ---------- Warm-ups ----------
select private._seed_ex('Arm circles', 'warmup', 'warmup', '{}', false, 0::smallint, null, '{}', '{shoulders}', false, 'reps',
  '{"Stand tall with arms out to the sides","Draw small circles forward","Switch direction"}',
  'seated', 'Seated, smaller circles', false,
  'Start small, grow bigger', false,
  'Bigger, slower circles', false);
select private._seed_ex('Leg swings', 'warmup', 'warmup', '{}', false, 0::smallint, null, '{}', '{hips,legs}', true, 'reps',
  '{"Hold a wall or counter","Swing one leg forward and back","Switch sides"}',
  'low_impact', 'Small swings', false,
  'Easy, relaxed swings', false,
  'Swing side to side as well', false);
select private._seed_ex('Torso rotations', 'warmup', 'warmup', '{}', false, 0::smallint, null, '{}', '{core,back}', false, 'reps',
  '{"Stand with feet hip-width apart, arms relaxed","Turn your upper body side to side","Let your arms swing"}',
  'seated', 'Seated on a chair', false,
  'Smooth and easy', false,
  'Reach further each turn', false);
select private._seed_ex('Wall angels', 'warmup', 'warmup', '{}', false, 0::smallint, null, '{shoulder}', '{shoulders,back}', false, 'reps',
  '{"Stand with your back to a wall","Slide your arms up and down the wall like a snow angel","Move slowly"}',
  'low_impact', 'Step your feet away from the wall, smaller range', false,
  'Keep your back against the wall', false,
  'Pause at the top for 2 seconds', false);
select private._seed_ex('Step touch', 'warmup', 'warmup', '{}', false, 0::smallint, null, '{}', '{legs}', false, 'seconds',
  '{"Step one foot out to the side","Bring the other foot to meet it","Repeat side to side, swinging your arms"}',
  'low_impact', 'Smaller steps, hands on hips', false,
  'Easy rhythm', false,
  'Bigger steps, reach your arms overhead', false);

-- ---------- Cool-down stretches ----------
select private._seed_ex('Standing quad stretch', 'stretch', 'stretch', '{}', false, 0::smallint, null, '{knee}', '{legs}', true, 'seconds',
  '{"Hold a wall or counter","Bend one knee and hold your ankle or pant leg","Hold, then switch sides"}',
  'low_impact', 'Rest your foot on a chair behind you instead', false,
  'Knees side by side', false,
  'Tuck your hips under for more stretch', false);
select private._seed_ex('Figure-4 glute stretch', 'stretch', 'stretch', '{}', false, 0::smallint, null, '{hip}', '{glutes,hips}', true, 'seconds',
  '{"Sit tall on a chair","Cross one ankle over the other knee","Lean forward gently, then switch sides"}',
  'seated', 'Rest the ankle lower on your shin', false,
  'Long back as you lean', false,
  'Lean a little further', false);
select private._seed_ex('Standing calf stretch', 'stretch', 'stretch', '{}', false, 0::smallint, null, '{}', '{calves}', true, 'seconds',
  '{"Hands on a wall, one foot back","Press the back heel down","Hold, then switch sides"}',
  'low_impact', 'Shorter step back', false,
  'Back leg straight, heel down', false,
  'Bend the back knee slightly for a deeper stretch', false);
select private._seed_ex('Seated spinal twist', 'stretch', 'stretch', '{}', false, 0::smallint, null, '{back}', '{back,core}', false, 'seconds',
  '{"Sit tall on a chair","Turn to one side and hold the chair back","Breathe, then switch sides"}',
  'seated', 'Turn only a little', false,
  'Grow tall, then turn', false,
  'Look over your shoulder', false);
select private._seed_ex('Hip flexor stretch', 'stretch', 'stretch', '{}', false, 0::smallint, null, '{hip}', '{hips,legs}', true, 'seconds',
  '{"Stand in a staggered stance, holding a counter","Tuck your hips under and shift forward","Hold, then switch sides"}',
  'low_impact', 'Shorter stance', false,
  'Squeeze the back glute', false,
  'Reach the arm on the back-leg side overhead', false);

-- ---------- Mobility ----------
select private._seed_ex('Seated cat-cow', 'mobility', 'mobility', '{}', false, 0::smallint, null, '{}', '{back}', false, 'reps',
  '{"Sit tall with hands on your knees","Round your back and tuck your chin","Lift your chest and look up"}',
  'seated', 'Small, gentle movement', false,
  'Move with your breath', false,
  'Pause at each end', false);
select private._seed_ex('Ankle circles', 'mobility', 'mobility', '{}', false, 0::smallint, null, '{}', '{calves,legs}', true, 'reps',
  '{"Sit tall or hold a counter","Lift one foot and draw slow circles","Switch direction, then switch feet"}',
  'seated', 'Seated', false,
  'Slow, full circles', false,
  'Standing, without holding on', false);
select private._seed_ex('Standing hip opener', 'mobility', 'mobility', '{}', false, 0::smallint, null, '{hip}', '{hips}', true, 'reps',
  '{"Hold a counter","Lift one knee and open it out to the side","Bring it back down, then switch sides"}',
  'low_impact', 'Smaller circle', false,
  'Slow and controlled', false,
  'Without holding on', false);

drop function private._seed_ex(text, text, exercise_category, text[], boolean, smallint, numeric, text[], text[], boolean, text, text[],
  variation_kind, text, boolean, text, boolean, text, boolean);

-- Bodyweight moves whose harder version adds dumbbells: give them a start weight.
update exercises set start_weight_kg = 4
 where name in ('Step-up', 'Reverse lunge', 'Sit-to-stand', 'Supported split squat') and start_weight_kg is null;
