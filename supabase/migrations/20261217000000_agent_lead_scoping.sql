create or replace function public.sees_all_leads(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(p_project, array['owner', 'admin', 'manager']::public.member_role[]);
$$;

create or replace function public.can_access_lead(p_lead uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.leads l
    join public.project_members m on m.project_id = l.project_id
    where l.id = p_lead
      and m.user_id = auth.uid()
      and m.is_active
      and (m.role <> 'agent' or l.assigned_to = auth.uid())
  );
$$;

drop policy if exists "leads: members read" on public.leads;
drop policy if exists "leads: members insert" on public.leads;
drop policy if exists "leads: members update" on public.leads;

create policy "leads: managers or assignee read" on public.leads
  for select to authenticated
  using (public.sees_all_leads(project_id) or (assigned_to = auth.uid() and public.is_member(project_id)));
create policy "leads: managers or assignee insert" on public.leads
  for insert to authenticated
  with check (public.sees_all_leads(project_id) or (assigned_to = auth.uid() and public.is_member(project_id)));
create policy "leads: managers or assignee update" on public.leads
  for update to authenticated
  using (public.sees_all_leads(project_id) or (assigned_to = auth.uid() and public.is_member(project_id)))
  with check (public.sees_all_leads(project_id) or (assigned_to = auth.uid() and public.is_member(project_id)));

do $$
declare
  t text;
  rule text := '(public.sees_all_leads(project_id) or (public.is_member(project_id) and (lead_id is null or public.can_access_lead(lead_id))))';
begin
  foreach t in array array['lead_activities', 'appointments', 'tasks', 'call_logs'] loop
    execute format('drop policy if exists "%1$s: members read" on public.%1$I', t);
    execute format('drop policy if exists "%1$s: members insert" on public.%1$I', t);
    execute format('drop policy if exists "%1$s: members update" on public.%1$I', t);
    execute format('create policy "%1$s: lead access read" on public.%1$I for select to authenticated using %2$s', t, rule);
    execute format('create policy "%1$s: lead access insert" on public.%1$I for insert to authenticated with check %2$s', t, rule);
    execute format('create policy "%1$s: lead access update" on public.%1$I for update to authenticated using %2$s with check %2$s', t, rule);
  end loop;
end $$;

create or replace function public.capture_lead(
  p_project      uuid,
  p_name         text,
  p_phone        text default null,
  p_email        text default null,
  p_source       text default null,
  p_service      text default null,
  p_branch_id    uuid default null,
  p_assigned_to  uuid default null,
  p_notes        text default null,
  p_stage_id     uuid default null,
  p_follow_up_at timestamptz default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_key       text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
  v_existing  public.leads;
  v_stage     uuid;
  v_source    uuid;
  v_service   uuid;
  v_lead_id   uuid;
begin
  if not (public.is_member(p_project) or coalesce(auth.role(), '') = 'service_role') then
    raise exception 'Not allowed';
  end if;
  if coalesce(trim(p_name), '') = '' and v_key = '' then
    raise exception 'A name or phone number is required';
  end if;

  if auth.uid() is not null and not public.sees_all_leads(p_project) then
    p_assigned_to := auth.uid();
  end if;

  if p_stage_id is not null and not exists (select 1 from public.lead_stages where id = p_stage_id and project_id = p_project) then
    p_stage_id := null;
  end if;
  if p_branch_id is not null and not exists (select 1 from public.branches where id = p_branch_id and project_id = p_project) then
    p_branch_id := null;
  end if;
  if p_assigned_to is not null and not exists (select 1 from public.project_members where user_id = p_assigned_to and project_id = p_project) then
    p_assigned_to := null;
  end if;

  if coalesce(trim(p_source), '') <> '' then
    select id into v_source from public.lead_sources
      where project_id = p_project and lower(name) = lower(trim(p_source));
    if v_source is null then
      insert into public.lead_sources (project_id, name) values (p_project, trim(p_source))
      returning id into v_source;
    end if;
  end if;

  if coalesce(trim(p_service), '') <> '' then
    select id into v_service from public.services
      where project_id = p_project and lower(name) = lower(trim(p_service));
    if v_service is null then
      insert into public.services (project_id, name) values (p_project, trim(p_service))
      returning id into v_service;
    end if;
  end if;

  if char_length(v_key) >= 7 then
    select * into v_existing from public.leads
      where project_id = p_project and phone_key = v_key
      order by created_at desc limit 1;
  end if;

  if v_existing.id is not null then
    update public.leads
       set enquiry_count = enquiry_count + 1,
           last_enquiry_at = now(),
           source_id = coalesce(v_source, source_id),
           service_id = coalesce(v_service, service_id),
           follow_up_at = coalesce(p_follow_up_at, follow_up_at)
     where id = v_existing.id;

    insert into public.lead_activities (project_id, lead_id, type, body, created_by)
    values (
      p_project, v_existing.id, 'enquiry',
      'Repeat enquiry' || coalesce(' from ' || nullif(trim(p_source), ''), '')
        || coalesce(': ' || nullif(trim(p_notes), ''), ''),
      auth.uid()
    );
    return jsonb_build_object('id', v_existing.id, 'repeat', true);
  end if;

  v_stage := p_stage_id;
  if v_stage is null then
    select id into v_stage from public.lead_stages
      where project_id = p_project and kind = 'open'
      order by position limit 1;
  end if;

  insert into public.leads (
    project_id, name, phone, email, stage_id, source_id, service_id,
    branch_id, assigned_to, notes, follow_up_at
  ) values (
    p_project,
    coalesce(nullif(trim(p_name), ''), p_phone),
    nullif(trim(p_phone), ''),
    nullif(trim(p_email), ''),
    v_stage, v_source, v_service, p_branch_id, p_assigned_to,
    nullif(trim(p_notes), ''),
    p_follow_up_at
  ) returning id into v_lead_id;

  return jsonb_build_object('id', v_lead_id, 'repeat', false);
end;
$$;
