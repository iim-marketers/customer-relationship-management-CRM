alter table public.call_logs
  add column if not exists created_by uuid references auth.users (id) on delete set null;

create or replace function public.can_access_contact(p_contact uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.contacts c
    join public.project_members m on m.project_id = c.project_id
    where c.id = p_contact
      and m.user_id = auth.uid()
      and m.is_active
      and (m.role <> 'agent' or c.assigned_to = auth.uid())
  );
$$;

create or replace function public.can_access_record(p_lead uuid, p_contact uuid, p_created_by uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when p_lead is not null then public.can_access_lead(p_lead)
    when p_contact is not null then public.can_access_contact(p_contact)
    else p_created_by = auth.uid()
  end;
$$;

drop policy if exists "contacts: members read" on public.contacts;
drop policy if exists "contacts: members insert" on public.contacts;
drop policy if exists "contacts: members update" on public.contacts;

create policy "contacts: managers or assignee read" on public.contacts
  for select to authenticated
  using (public.sees_all_leads(project_id) or (assigned_to = auth.uid() and public.is_member(project_id)));
create policy "contacts: managers or assignee insert" on public.contacts
  for insert to authenticated
  with check (public.sees_all_leads(project_id) or (assigned_to = auth.uid() and public.is_member(project_id)));
create policy "contacts: managers or assignee update" on public.contacts
  for update to authenticated
  using (public.sees_all_leads(project_id) or (assigned_to = auth.uid() and public.is_member(project_id)))
  with check (public.sees_all_leads(project_id) or (assigned_to = auth.uid() and public.is_member(project_id)));

do $$
declare
  t text;
  rule text := '(public.sees_all_leads(project_id) or (public.is_member(project_id) and public.can_access_record(lead_id, contact_id, created_by)))';
begin
  foreach t in array array['appointments', 'call_logs'] loop
    execute format('drop policy if exists "%1$s: lead access read" on public.%1$I', t);
    execute format('drop policy if exists "%1$s: lead access insert" on public.%1$I', t);
    execute format('drop policy if exists "%1$s: lead access update" on public.%1$I', t);
    execute format('create policy "%1$s: record access read" on public.%1$I for select to authenticated using %2$s', t, rule);
    execute format('create policy "%1$s: record access insert" on public.%1$I for insert to authenticated with check %2$s', t, rule);
    execute format('create policy "%1$s: record access update" on public.%1$I for update to authenticated using %2$s with check %2$s', t, rule);
  end loop;
end $$;

create or replace function public.can_read_recording(p_name text, p_owner text)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when public.project_role_for_path(p_name) is null then false
    when public.project_role_for_path(p_name) <> 'agent' then true
    when p_owner = auth.uid()::text then true
    else exists (
      select 1 from public.call_logs c
      where c.recording_path = p_name
        and c.project_id::text = (storage.foldername(p_name))[1]
        and public.can_access_record(c.lead_id, c.contact_id, c.created_by)
    )
  end;
$$;

drop policy if exists "call recordings: members read" on storage.objects;
create policy "call recordings: members read" on storage.objects
  for select to authenticated
  using (bucket_id = 'call-recordings' and public.can_read_recording(name, owner_id));

create or replace function public.contact_for_phone(p_project uuid, p_key text)
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.contacts
  where project_id = p_project and phone_key = p_key and public.is_member(p_project)
  order by created_at limit 1;
$$;

create or replace function public.convert_lead(p_lead uuid)
returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_lead    public.leads;
  v_contact uuid;
  v_won     uuid;
begin
  select * into v_lead from public.leads where id = p_lead;
  if v_lead.id is null then
    raise exception 'Lead not found';
  end if;

  if v_lead.contact_id is not null then
    return v_lead.contact_id;
  end if;

  if char_length(v_lead.phone_key) >= 7 then
    select id into v_contact from public.contacts
      where project_id = v_lead.project_id and phone_key = v_lead.phone_key limit 1;
    if v_contact is null then
      v_contact := public.contact_for_phone(v_lead.project_id, v_lead.phone_key);
    end if;
  end if;

  if v_contact is null then
    insert into public.contacts (project_id, name, phone, email, branch_id, service_id, source_id, assigned_to, notes)
    values (v_lead.project_id, v_lead.name, v_lead.phone, v_lead.email, v_lead.branch_id,
            v_lead.service_id, v_lead.source_id, v_lead.assigned_to, v_lead.notes)
    returning id into v_contact;
  end if;

  select id into v_won from public.lead_stages
    where project_id = v_lead.project_id and kind = 'won' order by position limit 1;

  update public.leads
     set contact_id = v_contact,
         stage_id = coalesce(v_won, stage_id),
         follow_up_at = null
   where id = p_lead;

  return v_contact;
end;
$$;
