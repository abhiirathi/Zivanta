-- Starter services from the brief; edit or add the rest in the app (Services & rates)
insert into public.services (dept, name, category, rate) values
  ('dental', 'Root canal treatment', 'Endodontics', 2000),
  ('dental', 'X-ray', 'Diagnostics', 5000)
on conflict do nothing;
