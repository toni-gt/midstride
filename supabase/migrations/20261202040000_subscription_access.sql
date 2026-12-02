-- Subscription access, enforced on the server.
--
-- A member can use the app only while she has an active subscription or free trial
-- (RevenueCat "premium" entitlement, written here by the revenuecat-webhook and
-- sync-subscription edge functions) or a staff-granted pass (comp_until).
--
-- Open without a subscription (needed before the paywall, or always):
--   profile, equipment, plan generation and plan preview, content catalogue,
--   feedback, reading her own subscription, deleting her account and photos.
-- Locked: workout logging, history, progress, check-ins, body logs, photos upload,
--   custom workouts, reminders, single workouts, swaps, adaptations, weights.

alter table public.subscriptions
  add column if not exists access_until timestamptz,   -- entitlement expiry (incl. trial and billing grace)
  add column if not exists comp_until   timestamptz,   -- staff-granted pass (testers, reviewers)
  add column if not exists period_type  text,          -- trial | intro | normal
  add column if not exists product_id   text,
  add column if not exists store        text,          -- app_store | play_store | test_store ...
  add column if not exists is_sandbox   boolean,
  add column if not exists synced_at    timestamptz;
alter table public.subscriptions alter column status set default 'none';
update public.subscriptions set status = 'none' where access_until is null and status = 'active';

-- True while the signed-in member may use the app. Server clock only.
create or replace function private.has_access() returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = (select auth.uid())
      and greatest(coalesce(s.access_until, '-infinity'), coalesce(s.comp_until, '-infinity')) > now()
  )
$$;
revoke all on function private.has_access() from public, anon;
grant execute on function private.has_access() to authenticated;

create or replace function private.require_access() returns void
  language plpgsql stable set search_path = '' as $$
begin
  if not private.has_access() then
    raise exception 'An active subscription or free trial is required' using errcode = 'P0001', hint = 'subscription_required';
  end if;
end $$;
revoke all on function private.require_access() from public, anon;
grant execute on function private.require_access() to authenticated;

-- What the app asks on open. Uses the server clock, so changing the phone's date does nothing.
create or replace function public.my_access() returns jsonb
  language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'active', coalesce(greatest(coalesce(s.access_until, '-infinity'), coalesce(s.comp_until, '-infinity')) > now(), false),
    'until', nullif(greatest(coalesce(s.access_until, '-infinity'), coalesce(s.comp_until, '-infinity')), '-infinity'),
    'period_type', s.period_type,
    'status', s.status,
    'comped', coalesce(s.comp_until > now(), false))
  from (select 1) one
  left join public.subscriptions s on s.user_id = (select auth.uid())
$$;
revoke all on function public.my_access() from public, anon;
grant execute on function public.my_access() to authenticated;

-- Member data tables: her own rows, and only while subscribed.
do $$
declare t text;
begin
  foreach t in array array['shifts', 'checkins', 'workout_logs', 'set_logs', 'protein_logs', 'dose_logs',
                           'body_logs', 'exercise_prefs', 'exercise_progress', 'personal_records',
                           'progress_photos', 'reminders', 'custom_workouts', 'custom_workout_exercises'] loop
    execute format('drop policy if exists own_rows on public.%I', t);
    execute format('drop policy if exists own_rows_subscribed on public.%I', t);
    execute format('create policy own_rows_subscribed on public.%I for all to authenticated
                    using (user_id = (select auth.uid()) and (select private.has_access()))
                    with check (user_id = (select auth.uid()) and (select private.has_access()))', t);
  end loop;
end $$;

-- Progress photo files: uploading needs a subscription; listing and deleting her own stay open
-- so account deletion can always remove them.
do $$
begin
  if to_regnamespace('storage') is null then return; end if;  -- local test databases have no Storage
  drop policy if exists photos_upload_own on storage.objects;
  drop policy if exists photos_update_own on storage.objects;
  create policy photos_upload_own on storage.objects for insert to authenticated
    with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
                and (select private.has_access()));
  create policy photos_update_own on storage.objects for update to authenticated
    using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
           and (select private.has_access()));
end $$;

-- Workout features: move each function to private and put a subscription check in front of it.
alter function public.adapt_today() set schema private;
alter function private.adapt_today() rename to adapt_today_impl;
alter function public.build_single_workout(text, int) set schema private;
alter function private.build_single_workout(text, int) rename to build_single_workout_impl;
alter function public.finish_workout(uuid, session_rating) set schema private;
alter function private.finish_workout(uuid, session_rating) rename to finish_workout_impl;
alter function public.resequence_missed() set schema private;
alter function private.resequence_missed() rename to resequence_missed_impl;
alter function public.suggested_weights(uuid[]) set schema private;
alter function private.suggested_weights(uuid[]) rename to suggested_weights_impl;
alter function public.swap_options(uuid) set schema private;
alter function private.swap_options(uuid) rename to swap_options_impl;

create function public.adapt_today() returns jsonb
  language plpgsql set search_path = public as $$
begin
  perform private.require_access();
  return private.adapt_today_impl();
end $$;

create function public.build_single_workout(p_focus text, p_minutes int default 20) returns jsonb
  language plpgsql set search_path = public as $$
begin
  perform private.require_access();
  return private.build_single_workout_impl(p_focus, p_minutes);
end $$;

create function public.finish_workout(p_workout uuid, p_rating session_rating default null) returns jsonb
  language plpgsql set search_path = public as $$
begin
  perform private.require_access();
  return private.finish_workout_impl(p_workout, p_rating);
end $$;

create function public.resequence_missed() returns int
  language plpgsql set search_path = public as $$
begin
  perform private.require_access();
  return private.resequence_missed_impl();
end $$;

create function public.suggested_weights(p_variations uuid[])
  returns table (variation_id uuid, weight_kg numeric)
  language plpgsql stable set search_path = public as $$
begin
  perform private.require_access();
  return query select * from private.suggested_weights_impl(p_variations);
end $$;

create function public.swap_options(p_planned_exercise uuid)
  returns table (variation_id uuid, exercise text, kind variation_kind, level smallint, cue text, same_exercise boolean)
  language plpgsql stable set search_path = public as $$
begin
  perform private.require_access();
  return query select * from private.swap_options_impl(p_planned_exercise);
end $$;

-- The private versions are only reachable through the wrappers (private is not exposed by the API).
revoke all on function private.adapt_today_impl(), private.build_single_workout_impl(text, int),
  private.finish_workout_impl(uuid, session_rating), private.resequence_missed_impl(),
  private.suggested_weights_impl(uuid[]), private.swap_options_impl(uuid) from public, anon;
grant execute on function private.adapt_today_impl(), private.build_single_workout_impl(text, int),
  private.finish_workout_impl(uuid, session_rating), private.resequence_missed_impl(),
  private.suggested_weights_impl(uuid[]), private.swap_options_impl(uuid) to authenticated;
revoke all on function public.adapt_today(), public.build_single_workout(text, int),
  public.finish_workout(uuid, session_rating), public.resequence_missed(),
  public.suggested_weights(uuid[]), public.swap_options(uuid) from public, anon;
grant execute on function public.adapt_today(), public.build_single_workout(text, int),
  public.finish_workout(uuid, session_rating), public.resequence_missed(),
  public.suggested_weights(uuid[]), public.swap_options(uuid) to authenticated;
