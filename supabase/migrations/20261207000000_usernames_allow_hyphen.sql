alter table public.profiles
  drop constraint profiles_username_check,
  add constraint profiles_username_check check (username ~ '^[a-z0-9_-]{3,30}$');
