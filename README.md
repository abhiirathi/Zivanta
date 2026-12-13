# Zivanta Clinic

Front-desk and owner app for Zivanta (Dental · Derma & Hair).

- **OPD slips** numbered per department: `dental_001`, `derma_001`, … with a default ₹300 consultation fee
- **Patients**: name, age, gender, mobile, address, allergies, medical history; returning patients found by mobile or name
- **Bills**: treatments from the services chart plus products from inventory, discount, payment mode, paid/pending; printable A5 slip
- **Services & rates**: per department, editable by the owner; old bills keep the rate they were billed at
- **Inventory**: items per department or shared, stock in / used / count correction, automatic deduction when a product is billed, full stock history
- **Owner dashboard** (installable PWA, opens on `/dashboard`): revenue, patients, department split, daily trend, top treatments and products, payment modes, demographics, low stock, with date-range and department filters and CSV export

## Stack
Vite + React + TypeScript, Supabase (Postgres, Auth, Row Level Security), deployed on Vercel.

## Setup
1. Create a Supabase project and run `supabase/migrations/*.sql` in order.
2. Add the first owner: `insert into public.invites (email, role, full_name) values ('owner@example.com', 'owner', 'Owner name');`
   then sign up in the app with that email.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (see `.env.example`) locally and in Vercel.
4. `npm install && npm run dev`

## Roles
- **Owner**: everything, plus dashboard, rates, inventory items, settings, team, deleting slips
- **Front desk (staff)**: patients, OPD slips, adding treatments/products, stock in and stock used
- Anyone else who signs up sees "Waiting for access" until the owner adds their email under Settings → Team.

Slip numbers, totals and stock levels are computed by database triggers, so they can't be edited from the browser.
