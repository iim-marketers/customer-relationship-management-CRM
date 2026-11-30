alter table public.call_logs
  add column if not exists remarks text,
  add column if not exists recording_path text;

-- Private bucket: recordings are customer voice data, served only through short-lived signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('call-recordings', 'call-recordings', false, 26214400, array['audio/*'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.project_role_for_path(p_name text)
returns public.member_role language sql stable security definer set search_path = public as $$
  select role from public.project_members
  where project_id::text = (storage.foldername(p_name))[1]
    and user_id = auth.uid() and is_active;
$$;

create policy "call recordings: members read" on storage.objects
  for select to authenticated
  using (bucket_id = 'call-recordings' and public.project_role_for_path(name) is not null);

create policy "call recordings: members upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'call-recordings' and public.project_role_for_path(name) is not null);

create policy "call recordings: uploader or manager delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'call-recordings'
    and (
      (owner_id = auth.uid()::text and public.project_role_for_path(name) is not null)
      or public.project_role_for_path(name) in ('owner', 'admin', 'manager')
    )
  );
