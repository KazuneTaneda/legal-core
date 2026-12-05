alter function public.touch_updated_at() set search_path = public;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- RLSポリシー評価に必要なため authenticated のみ実行可(未ログインは不可)
revoke execute on function public.can_view_contract(public.contracts) from public, anon;
revoke execute on function public.can_view_contract_id(uuid) from public, anon;
revoke execute on function public.current_department() from public, anon;
revoke execute on function public.current_role_name() from public, anon;
revoke execute on function public.is_legal_or_admin() from public, anon;
grant execute on function public.can_view_contract(public.contracts) to authenticated;
grant execute on function public.can_view_contract_id(uuid) to authenticated;
grant execute on function public.current_department() to authenticated;
grant execute on function public.current_role_name() to authenticated;
grant execute on function public.is_legal_or_admin() to authenticated;
