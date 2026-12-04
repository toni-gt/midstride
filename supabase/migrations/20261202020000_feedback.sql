-- feedback
-- Members send feedback from Settings, or answer a one-time "How are you enjoying Allbody?" prompt.
-- Members can only add their own feedback and read it back; they can't edit or delete it.
-- Read it in the Supabase dashboard: Table editor → feedback (or the feedback_inbox view in SQL).
-- Deleting an account deletes its feedback too (cascade from profiles).

create table feedback (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references profiles on delete cascade,
  created_at   timestamptz not null default now(),
  kind         text not null check (kind in ('idea', 'problem', 'praise', 'other', 'prompt')),
  rating       smallint check (rating between 1 and 5),
  message      text check (char_length(message) <= 2000),
  contact_ok   boolean not null default false,  -- she's happy for us to email her about it
  source       text not null default 'settings' check (source in ('settings', 'after_workout')),
  app_version  text check (char_length(app_version) <= 40),
  platform     text check (char_length(platform) <= 20),
  os_version   text check (char_length(os_version) <= 40),
  status       text not null default 'new' check (status in ('new', 'read', 'done')),
  check (rating is not null or char_length(coalesce(message, '')) > 0)
);
create index feedback_created on feedback (created_at desc);
create index feedback_user on feedback (user_id);

alter table feedback enable row level security;
create policy "members add their own feedback" on feedback
  for insert to authenticated with check (user_id = (select auth.uid()) and status = 'new');
create policy "members read their own feedback" on feedback
  for select to authenticated using (user_id = (select auth.uid()));

-- At most 20 messages a day per member, so a stuck button or a bad actor can't flood the table.
create function private.feedback_rate_limit() returns trigger
  language plpgsql set search_path = public as $$
begin
  if (select count(*) from feedback where user_id = new.user_id and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Thanks! You''ve sent a lot of feedback today. Please try again tomorrow.';
  end if;
  return new;
end $$;
create trigger feedback_rate_limit before insert on feedback
  for each row execute function private.feedback_rate_limit();

-- Easy reading for the team: newest first, with her name and (if she agreed) her email.
-- Only the service role / dashboard can read this view.
create view private.feedback_inbox as
select f.created_at, f.kind, f.rating, f.message, f.source, f.status,
       p.display_name,
       case when f.contact_ok then u.email end as email,
       f.platform, f.os_version, f.app_version, f.id
  from feedback f
  join profiles p on p.id = f.user_id
  left join auth.users u on u.id = f.user_id
 order by f.created_at desc;
revoke all on private.feedback_inbox from public, anon, authenticated;
