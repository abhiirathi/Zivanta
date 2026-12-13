-- Trigger-only and internal functions: nobody calls these over the API
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.visits_before_insert() from public, anon, authenticated;
revoke execute on function public.stock_movements_after_insert() from public, anon, authenticated;
revoke execute on function public.visit_items_after_change() from public, anon, authenticated;
revoke execute on function public.recalc_visit(uuid) from public, anon, authenticated;

-- Role helpers are used inside RLS policies for signed-in users only
revoke execute on function public.my_role() from public, anon;
revoke execute on function public.is_member() from public, anon;
revoke execute on function public.is_owner() from public, anon;
grant execute on function public.my_role() to authenticated;
grant execute on function public.is_member() to authenticated;
grant execute on function public.is_owner() to authenticated;
