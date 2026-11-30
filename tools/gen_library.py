"""Generate the Midstride starter exercise library + split templates as SQL (migration 07)."""

# (name, pattern, category, muscles, equipment, joints_loaded, is_floor, impact, unilateral, measure, start_kg,
#  instructions, standard_cue, (easier_kind, easier_cue) or None, harder_cue or None)
EX = [
 # ---- Squat ----
 ("Goblet squat", "squat", "strength", ["legs","glutes"], ["dumbbells"], ["knee"], False, 0, False, "reps", 6,
  ["Hold one dumbbell at your chest with both hands", "Sit your hips back and down between your heels", "Push through your whole foot to stand tall"],
  "Chest up, knees follow your toes", ("seated", "Sit-to-stand from a chair, holding the dumbbell"), "Pause for 2 seconds at the bottom"),
 ("Sit-to-stand", "squat", "strength", ["legs","glutes"], [], ["knee"], False, 0, False, "reps", None,
  ["Sit near the front of a sturdy chair, feet hip-width apart", "Lean forward slightly and stand up without using your hands", "Sit back down slowly, taking 3 seconds"],
  "Slow on the way down", ("seated", "Use your hands on your thighs to help you stand"), "Hold a weight at your chest"),
 ("Leg press", "squat", "strength", ["legs","glutes"], ["machine"], ["knee"], False, 0, False, "reps", 30,
  ["Sit with your back flat against the pad, feet hip-width on the platform", "Lower the platform until your knees reach about a right angle", "Press back up without locking your knees"],
  "Keep your lower back against the pad", ("low_impact", "Use a shorter range, stopping above a right angle"), "Single-leg press, one side at a time"),
 ("Wall sit", "squat", "strength", ["legs"], [], ["knee"], False, 0, False, "seconds", None,
  ["Stand with your back against a wall, feet a step forward", "Slide down until your knees are bent comfortably", "Hold, breathing steadily"],
  "Knees over ankles, not past toes", ("low_impact", "Stay higher on the wall with a smaller knee bend"), "Slide lower, closer to a right angle"),
 # ---- Hinge ----
 ("Dumbbell Romanian deadlift", "hinge", "strength", ["glutes","legs","back"], ["dumbbells"], ["back"], False, 0, False, "reps", 6,
  ["Stand tall holding dumbbells in front of your thighs", "Push your hips back, sliding the weights down your legs with a soft knee bend", "Squeeze your glutes to stand back up"],
  "Flat back, weights close to your legs", ("low_impact", "Hip hinge with hands on hips, no weight"), "Single-leg version with light support"),
 ("Banded good morning", "hinge", "strength", ["glutes","back"], ["bands"], ["back"], False, 0, False, "reps", None,
  ["Stand on a band and loop it behind your neck or across your shoulders", "Hinge forward from the hips with a flat back", "Stand back up by driving your hips forward"],
  "Move from the hips, not the lower back", ("low_impact", "Hinge to a wall: push your hips back to touch it"), "Use a heavier band"),
 ("Kettlebell deadlift", "hinge", "strength", ["glutes","legs","back"], ["kettlebell"], ["back"], False, 0, False, "reps", 8,
  ["Stand over the kettlebell, feet hip-width apart", "Hinge and bend your knees to grip the handle", "Stand up tall, pushing the floor away"],
  "Brace your stomach before you lift", ("low_impact", "Lift the kettlebell from a step or box so you bend less"), "Pause 2 seconds at the top"),
 ("Bodyweight hip hinge", "hinge", "strength", ["glutes","legs","back"], [], ["back"], False, 0, False, "reps", None,
  ["Stand tall, hands on your hips, soft knees", "Push your hips back as your chest tips forward, back flat", "Squeeze your glutes to stand tall"],
  "Hips go back, not down", ("low_impact", "Hinge back to touch a wall behind you"), "Single-leg hinge holding a chair"),
 # ---- Glute ----
 ("Glute bridge", "glute", "strength", ["glutes","core"], [], [], True, 0, False, "reps", None,
  ["Lie on your back, knees bent, feet flat", "Press through your heels to lift your hips", "Lower slowly"],
  "Squeeze your glutes at the top", ("standing", "Standing glute squeeze against a wall"), "Single-leg bridge"),
 ("Hip thrust", "glute", "strength", ["glutes"], ["bench","dumbbells"], [], True, 0, False, "reps", 8,
  ["Sit with your upper back against a bench, weight across your hips", "Drive through your heels to lift your hips level", "Lower with control"],
  "Chin tucked, ribs down", ("low_impact", "Do it without weight"), "Pause 2 seconds at the top"),
 ("Banded standing kickback", "glute", "strength", ["glutes"], ["bands"], [], False, 0, True, "reps", None,
  ["Loop a band around your ankles and hold a chair", "Push one leg straight back", "Return slowly; switch sides"],
  "Keep your hips square", ("seated", "Seated band leg press-out"), "Use a stronger band"),
 ("Banded side step", "glute", "strength", ["glutes","hips"], ["bands"], ["knee"], False, 0, False, "reps", None,
  ["Place a band above your knees, feet hip-width", "Bend your knees slightly", "Step sideways 10 steps each way"],
  "Toes point forward", ("seated", "Seated band knee push-outs"), "Move the band to your ankles"),
 # ---- Lunge ----
 ("Supported split squat", "lunge", "strength", ["legs","glutes"], [], ["knee"], False, 0, True, "reps", None,
  ["Stand in a long stride holding a chair for balance", "Lower your back knee toward the floor", "Push through your front foot to rise"],
  "Front knee over your foot", ("low_impact", "Smaller range: lower only a few inches"), "Hold dumbbells, no support"),
 ("Step-up", "lunge", "strength", ["legs","glutes"], ["bench"], ["knee"], False, 1, True, "reps", None,
  ["Face a low step or bench", "Step up with one foot and stand tall", "Step down slowly; repeat, then switch"],
  "Push through the top foot, not the back one", ("low_impact", "Use a lower step and hold a rail"), "Hold dumbbells"),
 ("Reverse lunge", "lunge", "strength", ["legs","glutes"], [], ["knee"], False, 1, True, "reps", None,
  ["Stand tall", "Step one foot back and lower both knees", "Push through the front foot to return"],
  "Tall chest, controlled step", ("low_impact", "Hold a chair and shorten the step"), "Hold dumbbells"),
 # ---- Push horizontal ----
 ("Wall push-up", "push_h", "strength", ["chest","arms","shoulders"], [], ["wrist","shoulder"], False, 0, False, "reps", None,
  ["Place hands on a wall at shoulder height", "Step back and lean in, bending your elbows", "Push the wall away"],
  "Body in one straight line", ("seated", "Seated band chest press"), "Move your feet further from the wall"),
 ("Incline push-up", "push_h", "strength", ["chest","arms"], ["bench"], ["wrist","shoulder"], False, 0, False, "reps", None,
  ["Hands on a bench or sturdy table, body straight", "Lower your chest toward the edge", "Press back up"],
  "Elbows at about 45 degrees", ("low_impact", "Use a higher surface such as a kitchen counter"), "Use a lower surface"),
 ("Dumbbell chest press", "push_h", "strength", ["chest","arms","shoulders"], ["dumbbells","bench"], ["shoulder"], False, 0, False, "reps", 5,
  ["Lie on a bench, dumbbells at chest level", "Press the weights up over your chest", "Lower slowly"],
  "Feet planted, shoulders down", ("low_impact", "Use a shorter range, elbows stop at bench height"), "Pause at the bottom for 2 seconds"),
 ("Dumbbell floor press", "push_h", "strength", ["chest","arms"], ["dumbbells"], ["shoulder"], True, 0, False, "reps", 5,
  ["Lie on the floor, knees bent, dumbbells at chest", "Press up until your arms are straight", "Lower until your elbows touch the floor"],
  "Wrists stacked over elbows", ("low_impact", "One arm at a time"), "Slow 3-second lowering"),
 ("Chest press machine", "push_h", "strength", ["chest","arms"], ["machine"], ["shoulder"], False, 0, False, "reps", 15,
  ["Adjust the seat so handles are at chest height", "Press the handles forward", "Return slowly"],
  "Back against the pad", ("low_impact", "Shorter range of motion"), "Slow 3-second return"),
 # ---- Push vertical ----
 ("Seated dumbbell shoulder press", "push_v", "strength", ["shoulders","arms"], ["dumbbells"], ["shoulder"], False, 0, False, "reps", 3,
  ["Sit tall with dumbbells at shoulder height", "Press up overhead", "Lower to shoulder height"],
  "Ribs down, do not arch your back", ("low_impact", "Press at an angle in front of you, not straight up"), "Stand while pressing"),
 ("Banded overhead press", "push_v", "strength", ["shoulders"], ["bands"], ["shoulder"], False, 0, False, "reps", None,
  ["Stand on a band, handles at your shoulders", "Press up overhead", "Lower with control"],
  "Squeeze your glutes for balance", ("seated", "Seated version on a chair"), "Use a stronger band"),
 ("Dumbbell lateral raise", "push_v", "strength", ["shoulders"], ["dumbbells"], ["shoulder"], False, 0, False, "reps", 2,
  ["Stand with light dumbbells at your sides", "Raise your arms out to shoulder height", "Lower slowly"],
  "Lead with your elbows", ("seated", "Seated, bent-elbow raises"), "Pause at the top for 1 second"),
 # ---- Pull horizontal ----
 ("One-arm dumbbell row", "pull_h", "strength", ["back","arms"], ["dumbbells"], ["back"], False, 0, True, "reps", 6,
  ["Place one hand on a bench or chair, flat back", "Pull the dumbbell toward your hip", "Lower slowly; switch sides"],
  "Squeeze your shoulder blade back", ("seated", "Seated band row"), "Pause at the top for 2 seconds"),
 ("Banded seated row", "pull_h", "strength", ["back","arms"], ["bands"], [], False, 0, False, "reps", None,
  ["Sit tall, band looped around your feet", "Pull the handles to your ribs", "Return with control"],
  "Shoulders down and back", ("seated", "Sit on a chair with the band anchored at chest height"), "Use a stronger band"),
 ("Seated cable row", "pull_h", "strength", ["back","arms"], ["cable"], [], False, 0, False, "reps", 15,
  ["Sit tall, feet on the platform", "Pull the handle to your stomach", "Let it return slowly"],
  "Chest proud, don't lean back", ("low_impact", "Lighter weight, shorter pull"), "Slow 3-second return"),
 ("Band pull-apart", "pull_h", "strength", ["back","shoulders"], ["bands"], ["shoulder"], False, 0, False, "reps", None,
  ["Hold a band in front of you at shoulder height", "Pull it apart until it touches your chest", "Return slowly"],
  "Arms long, shoulders relaxed", ("seated", "Seated version"), "Use a stronger band"),
 ("Prone Y-T raise", "pull_h", "strength", ["back","shoulders"], [], ["shoulder"], True, 0, False, "reps", None,
  ["Lie face down, forehead on a folded towel", "Lift your arms in a Y shape, thumbs up, then lower", "Lift your arms out to a T, then lower"],
  "Lift from your upper back, neck long", ("standing", "Standing version, leaning forward with a flat back"), "Hold each lift for 3 seconds"),
 # ---- Pull vertical ----
 ("Lat pulldown", "pull_v", "strength", ["back","arms"], ["machine"], ["shoulder"], False, 0, False, "reps", 15,
  ["Sit with thighs under the pad, grip the bar wide", "Pull the bar to your upper chest", "Let it rise with control"],
  "Lead with your elbows", ("low_impact", "Narrow grip, lighter weight"), "Pause at the bottom for 2 seconds"),
 ("Banded pulldown", "pull_v", "strength", ["back"], ["bands"], ["shoulder"], False, 0, False, "reps", None,
  ["Anchor a band high on a door", "Kneel or sit and pull the band down to your chest", "Return slowly"],
  "Squeeze your shoulder blades down", ("seated", "Seated on a chair"), "Use a stronger band"),
 # ---- Arms ----
 ("Dumbbell biceps curl", "arms", "strength", ["arms"], ["dumbbells"], ["wrist"], False, 0, False, "reps", 4,
  ["Stand with dumbbells at your sides, palms forward", "Curl the weights up", "Lower slowly"],
  "Elbows stay by your sides", ("seated", "Seated curls"), "Slow 3-second lowering"),
 ("Overhead triceps extension", "arms", "strength", ["arms"], ["dumbbells"], ["shoulder"], False, 0, False, "reps", 3,
  ["Hold one dumbbell with both hands overhead", "Bend your elbows to lower it behind your head", "Straighten your arms"],
  "Elbows point forward", ("seated", "Seated, one arm at a time"), "Pause at the bottom"),
 # ---- Core ----
 ("Dead bug", "core", "strength", ["core"], [], ["back"], True, 0, False, "reps", None,
  ["Lie on your back, arms up, knees bent at 90 degrees", "Lower the opposite arm and leg slowly", "Return and switch sides"],
  "Lower back stays on the floor", ("seated", "Seated marching with a tall spine"), "Straighten the leg further"),
 ("Bird dog", "core", "strength", ["core","back","glutes"], [], ["wrist"], True, 0, False, "reps", None,
  ["Start on hands and knees", "Reach one arm forward and the opposite leg back", "Return and switch"],
  "Keep your hips level", ("standing", "Standing version holding a chair"), "Hold each reach for 3 seconds"),
 ("Pallof press", "core", "strength", ["core"], ["bands"], [], False, 0, False, "reps", None,
  ["Anchor a band at chest height, stand side-on", "Press the band straight out from your chest", "Resist the pull, then return"],
  "Don't let your body twist", ("seated", "Seated version"), "Step further from the anchor"),
 ("Incline plank", "core", "strength", ["core","shoulders"], [], ["wrist","shoulder"], False, 0, False, "seconds", None,
  ["Place forearms or hands on a counter or bench", "Walk your feet back into a straight line", "Hold, breathing steadily"],
  "Squeeze glutes, ribs down", ("low_impact", "Use a wall instead"), "Use a lower surface"),
 # ---- Calf / bone ----
 ("Calf raise", "calf", "strength", ["calves"], [], [], False, 0, False, "reps", None,
  ["Stand tall holding a counter", "Rise onto the balls of your feet", "Lower slowly"],
  "Up quick, down slow", ("seated", "Seated calf raises"), "Single-leg calf raise"),
 ("Heel drops", "calf", "strength", ["calves","legs"], [], [], False, 1, False, "reps", None,
  ["Stand tall holding a counter", "Rise onto your toes", "Drop onto your heels with a firm thud"],
  "Light impact helps bones; stop if anything hurts", ("low_impact", "Rise and lower slowly instead of dropping"), "Small jumps on the spot"),
 # ---- Carry ----
 ("Farmer carry", "carry", "strength", ["arms","core","legs"], ["dumbbells"], [], False, 0, False, "seconds", 8,
  ["Hold a dumbbell in each hand at your sides", "Walk tall with short steps", "Set them down with a flat back"],
  "Shoulders down, eyes forward", ("low_impact", "Hold and stand still instead of walking"), "Carry in one hand only"),
 # ---- Balance ----
 ("Single-leg stand", "balance", "balance", ["legs","core"], [], [], False, 0, True, "seconds", None,
  ["Stand next to a counter", "Lift one foot off the floor", "Hold, then switch"],
  "Fingertips on the counter only if needed", ("low_impact", "Keep your toe touching the floor lightly"), "Close your eyes or turn your head slowly"),
 ("Heel-to-toe walk", "balance", "balance", ["legs"], [], [], False, 0, False, "seconds", None,
  ["Stand next to a wall or counter", "Walk forward placing heel directly in front of toes", "Look ahead, not down"],
  "Slow and steady", ("low_impact", "Walk with feet slightly apart"), "Walk backwards"),
 # ---- Pelvic floor ----
 ("Pelvic floor breathing", "pelvic_floor", "pelvic_floor", ["core"], [], [], False, 0, False, "reps", None,
  ["Sit tall or lie on your back", "Breathe in and let your belly and pelvic floor relax", "Breathe out and gently lift your pelvic floor"],
  "Gentle lift, no breath holding", ("seated", "Seated on a firm chair"), "Hold each lift for 5 seconds"),
 # ---- Warm-up / mobility / stretch ----
 ("Marching with arm swings", "warmup", "warmup", ["legs","shoulders"], [], [], False, 0, False, "seconds", None,
  ["March on the spot", "Swing your arms forward and back", "Gradually lift your knees higher"],
  "Breathe easily", ("seated", "Seated marching"), "Turn it into a light jog"),
 ("Hip circles", "warmup", "warmup", ["hips"], [], [], False, 0, False, "reps", None,
  ["Stand with hands on hips", "Draw slow circles with your hips", "Switch direction"],
  "Easy, smooth circles", ("seated", "Seated pelvic tilts"), "Bigger circles"),
 ("Cat-cow", "mobility", "mobility", ["back"], [], ["wrist"], True, 0, False, "reps", None,
  ["Start on hands and knees", "Round your back up, then let it dip", "Move with your breath"],
  "Move one segment at a time", ("seated", "Seated cat-cow with hands on knees"), "Add a pause at each end"),
 ("Thoracic open book", "mobility", "mobility", ["back","shoulders"], [], [], True, 0, True, "reps", None,
  ["Lie on your side, knees bent, arms together in front", "Open the top arm across your body", "Follow your hand with your eyes; return"],
  "Keep your knees together", ("seated", "Seated rotation holding the chair back"), "Hold the open position for 3 seconds"),
 ("Seated hamstring stretch", "stretch", "stretch", ["legs"], [], [], False, 0, True, "seconds", None,
  ["Sit near the edge of a chair, one leg straight", "Lean forward from your hips", "Hold, then switch"],
  "Mild stretch, never pain", ("seated", "Smaller lean"), "Reach toward your toes"),
 ("Doorway chest stretch", "stretch", "stretch", ["chest","shoulders"], [], ["shoulder"], False, 0, False, "seconds", None,
  ["Place forearms on a door frame", "Step gently forward", "Hold, breathing slowly"],
  "Stretch, not strain", ("low_impact", "Lower your arms"), "Raise your arms higher"),
]

# Split templates: (split, day_index, title, focus, [(pattern, sets, reps_min, reps_max, rest_s), ...]) in priority order
C = (3, 8, 12, 90)   # compound
A = (2, 10, 15, 60)  # accessory
H = (2, 20, 40, 45)  # holds / balance (seconds)
T = {
 "full_body": [
  (1, "Full body A", "full body", [("squat",)+C, ("push_h",)+C, ("pull_h",)+C, ("hinge",)+C, ("core",)+A, ("calf",)+A, ("balance",)+H]),
  (2, "Full body B", "full body", [("hinge",)+C, ("pull_v",)+C, ("push_v",)+C, ("lunge",)+C, ("glute",)+A, ("core",)+A, ("carry",)+H]),
  (3, "Full body C", "full body", [("squat",)+C, ("pull_h",)+C, ("push_h",)+C, ("glute",)+A, ("arms",)+A, ("core",)+A, ("balance",)+H]),
 ],
 "upper_lower": [
  (1, "Lower body A", "lower", [("squat",)+C, ("hinge",)+C, ("glute",)+A, ("lunge",)+C, ("calf",)+A, ("core",)+A, ("balance",)+H]),
  (2, "Upper body A", "upper", [("push_h",)+C, ("pull_h",)+C, ("push_v",)+C, ("pull_v",)+C, ("arms",)+A, ("core",)+A, ("carry",)+H]),
  (3, "Lower body B", "lower", [("hinge",)+C, ("lunge",)+C, ("glute",)+A, ("squat",)+C, ("calf",)+A, ("core",)+A, ("balance",)+H]),
  (4, "Upper body B", "upper", [("pull_v",)+C, ("push_h",)+C, ("pull_h",)+C, ("push_v",)+C, ("arms",)+A, ("core",)+A, ("carry",)+H]),
 ],
 "push_pull_legs": [
  (1, "Push", "push", [("push_h",)+C, ("push_v",)+C, ("push_h",)+A, ("arms",)+A, ("core",)+A, ("calf",)+A, ("balance",)+H]),
  (2, "Pull", "pull", [("pull_v",)+C, ("pull_h",)+C, ("pull_h",)+A, ("arms",)+A, ("carry",)+H, ("core",)+A, ("balance",)+H]),
  (3, "Legs", "legs", [("squat",)+C, ("hinge",)+C, ("lunge",)+C, ("glute",)+A, ("calf",)+A, ("core",)+A, ("balance",)+H]),
 ],
}

def q(s):  # SQL string literal
    return "'" + s.replace("'", "''") + "'"
def arr(xs):
    return "'{" + ",".join(x.replace('"', '') for x in xs) + "}'"

out = ["-- Migration 7: engine_content — starter exercise library + split templates (generated)",
       "alter table exercises add column pattern text, add column measure text not null default 'reps' check (measure in ('reps', 'seconds')), add column start_weight_kg numeric(5, 1);",
       "create index exercises_pattern on exercises (pattern);",
       "",
       "create table split_templates (",
       "  split training_split not null, day_index smallint not null, title text not null, focus text not null,",
       "  position smallint not null, pattern text not null, sets smallint not null, reps_min smallint not null,",
       "  reps_max smallint not null, rest_seconds smallint not null,",
       "  primary key (split, day_index, position));",
       "alter table split_templates enable row level security;",
       "create policy read_templates on split_templates for select to authenticated using (true);",
       ""]

rows = []
for e in EX:
    (name, pat, cat, mus, eq, joints, floor, impact, uni, meas, kg, instr, cue, easier, harder) = e
    rows.append(f"({q(name)},{q(pat)},{q(cat)},{arr(mus)},{arr(eq)},{arr(joints)},{str(floor).lower()},{impact},{str(uni).lower()},{q(meas)},{'null' if kg is None else kg},array[{','.join(q(i) for i in instr)}])")
out.append("insert into exercises (name, pattern, category, muscle_groups, equipment, loads_joints, is_floor, impact_level, unilateral, measure, start_weight_kg, instructions) values")
out.append(",\n".join(rows) + ";")
out.append("")

vrows = []
for e in EX:
    name, cue, easier, harder = e[0], e[12], e[13], e[14]
    vrows.append(f"({q(name)},'standard',2,{q(cue)})")
    if easier:
        vrows.append(f"({q(name)},{q(easier[0])},1,{q(easier[1])})")
    if harder:
        vrows.append(f"({q(name)},'harder',3,{q(harder)})")
out.append("insert into exercise_variations (exercise_id, kind, level, cue)")
out.append("select e.id, v.kind::variation_kind, v.level, v.cue from (values")
out.append(",\n".join(vrows))
out.append(") as v(name, kind, level, cue) join exercises e on e.name = v.name;")
out.append("")

trows = []
for split, days in T.items():
    for (d, title, focus, slots) in days:
        for i, (pat, s, rmin, rmax, rest) in enumerate(slots, start=1):
            trows.append(f"('{split}',{d},{q(title)},{q(focus)},{i},{q(pat)},{s},{rmin},{rmax},{rest})")
out.append("insert into split_templates values")
out.append(",\n".join(trows) + ";")

open("tools/engine_content.generated.sql", "w").write("\n".join(out) + "\n")
nv = len(vrows)
print(f"exercises={len(EX)} variations={nv} template_slots={len(trows)}")
pats = {}
for e in EX: pats.setdefault(e[1], []).append(e[0])
for p, ns in sorted(pats.items()): print(f"  {p:13} {len(ns)}")
