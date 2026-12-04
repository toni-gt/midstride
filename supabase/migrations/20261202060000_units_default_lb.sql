-- New members start in pounds until they switch (Settings → Units, or kg | lb in a workout).
alter table public.profiles alter column units set default 'imperial';
