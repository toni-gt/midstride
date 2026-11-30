-- row_level_security
-- ---------- Row Level Security ----------
alter table profiles enable row level security;
create policy own_profile on profiles for all
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['shifts', 'checkins', 'workout_logs', 'set_logs',
                           'protein_logs', 'dose_logs', 'body_logs'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy own_rows on %I for all
                    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Subscriptions: members read their own; only the RevenueCat webhook (service role) writes.
alter table subscriptions enable row level security;
create policy read_own_subscription on subscriptions for select using (user_id = (select auth.uid()));

-- Content: any signed-in member can read; only staff (service role) write.
do $$
declare t text;
begin
  foreach t in array array['exercises', 'exercise_variations', 'programs',
                           'program_sessions', 'session_exercises'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy read_content on %I for select to authenticated using (true)', t);
  end loop;
end $$;

-- Community: members see only their own cohort. Helper avoids RLS recursion on cohort_members.
create function my_cohort_ids() returns setof uuid
  language sql stable security definer set search_path = public as $$
  select cohort_id from cohort_members where user_id = (select auth.uid())
$$;

alter table cohorts enable row level security;
create policy see_my_cohort on cohorts for select using (id in (select my_cohort_ids()));

alter table cohort_members enable row level security;
create policy see_my_cohort_members on cohort_members for select
  using (cohort_id in (select my_cohort_ids()));

alter table cohort_posts enable row level security;
create policy read_cohort_posts on cohort_posts for select
  using (cohort_id in (select my_cohort_ids()));
create policy write_own_posts on cohort_posts for insert
  with check (author_id = (select auth.uid()) and cohort_id in (select my_cohort_ids()));
create policy delete_own_posts on cohort_posts for delete using (author_id = (select auth.uid()));
