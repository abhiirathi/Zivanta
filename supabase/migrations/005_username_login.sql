-- Logins are usernames now; the shared clinic login "zivanta" is the owner.
-- Username u signs in as abhishek+zivanta.<u>@forbidn.in (see src/lib/username.ts).
delete from public.invites where email = 'abhishek@forbidn.in' and used_at is null;
insert into public.invites (email, role, full_name) values
  ('abhishek+zivanta.zivanta@forbidn.in', 'owner', 'Zivanta')
on conflict (email) do update set role = excluded.role;
