drop policy if exists "tasks: lead access delete" on public.tasks;

create policy "tasks: lead access delete" on public.tasks
  for delete to authenticated
  using (lead_id is not null and public.is_member(project_id) and public.can_access_lead(lead_id));
