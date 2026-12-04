-- Public, read-only bucket for exercise demonstration images (no personal data).
-- Files: <exercise-slug>/start.jpg, end.jpg (640 px) and thumb.jpg (192 px).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exercise-demos', 'exercise-demos', true, 2097152, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/jpeg'];
-- No insert/update/delete policies: only the service role (server side) can write.
