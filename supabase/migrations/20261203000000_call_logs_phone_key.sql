alter table public.call_logs
  add column if not exists phone_key text
    generated always as (right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10)) stored;

create index if not exists call_logs_project_phone_key_idx
  on public.call_logs (project_id, phone_key, called_at desc);
