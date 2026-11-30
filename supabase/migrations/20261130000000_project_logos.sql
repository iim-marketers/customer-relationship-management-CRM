insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('project-logos', 'project-logos', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Objects live under "<project id>/…"; text compare avoids a uuid cast error on bad paths.
create or replace function public.can_manage_project_files(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.project_members
    where project_id::text = (storage.foldername(p_name))[1]
      and user_id = auth.uid() and is_active and role in ('owner', 'admin')
  );
$$;

create policy "project logos: admins list" on storage.objects
  for select to authenticated
  using (bucket_id = 'project-logos' and public.can_manage_project_files(name));

create policy "project logos: admins upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'project-logos' and public.can_manage_project_files(name));

create policy "project logos: admins update" on storage.objects
  for update to authenticated
  using (bucket_id = 'project-logos' and public.can_manage_project_files(name))
  with check (bucket_id = 'project-logos' and public.can_manage_project_files(name));

create policy "project logos: admins delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'project-logos' and public.can_manage_project_files(name));
