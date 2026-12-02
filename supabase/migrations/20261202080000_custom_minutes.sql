-- custom_minutes
-- She can pick any session length from 10 minutes to 2 hours (5-minute steps up to an hour, then
-- 15-minute steps). The plan builder sizes sessions by range instead of the old fixed choices;
-- sessions longer than 60 minutes use the full 60-minute layout (the extra time goes to warm-up,
-- rest and cool-down).

alter table profiles drop constraint profiles_minutes_pref_check;
alter table profiles add constraint profiles_minutes_pref_check check (minutes_pref between 10 and 120);

alter table user_plans drop constraint if exists user_plans_minutes_check;
alter table user_plans add constraint user_plans_minutes_check check (minutes between 10 and 120);

-- Swap the fixed-choice lookup in generate_plan for ranges, keeping the rest of the function as is.
do $$
declare
  v_def text := pg_get_functiondef('public.generate_plan(integer, date)'::regprocedure);
  v_old text := 'v_slots := case v_p.minutes_pref when 10 then 2 when 20 then 3 when 30 then 5 when 45 then 6 else 7 end;';
  v_new text := 'v_slots := case when v_p.minutes_pref <= 10 then 2 when v_p.minutes_pref <= 20 then 3 when v_p.minutes_pref <= 30 then 5 when v_p.minutes_pref <= 45 then 6 else 7 end;';
begin
  if position(v_old in v_def) = 0 then raise exception 'generate_plan: minutes lookup not found'; end if;
  execute replace(v_def, v_old, v_new);
end $$;
