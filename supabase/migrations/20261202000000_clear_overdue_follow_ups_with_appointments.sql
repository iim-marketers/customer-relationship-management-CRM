update public.leads l
   set follow_up_at = null
 where l.contact_id is null
   and l.follow_up_at < now()
   and exists (
     select 1
       from public.appointments a
      where a.lead_id = l.id
        and a.project_id = l.project_id
        and a.status in ('scheduled', 'confirmed', 'rescheduled')
        and a.scheduled_at >= now()
   );
