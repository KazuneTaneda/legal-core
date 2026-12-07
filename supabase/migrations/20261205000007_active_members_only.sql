-- 多層防御: 管理者が招待したユーザーだけが有効。自己登録されたユーザーは無効(何も見えない/書けない)。

-- app_metadata は本人が書き換えられない(user_metadata は書き換え可能)ため、招待フラグはこちらで判定する
create or replace function handle_new_user() returns trigger
  language plpgsql security definer set search_path = public as
$$ begin
  insert into profiles(id, display_name, active)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', new.email),
          coalesce(new.raw_app_meta_data->>'invited', 'false') = 'true');
  return new;
end $$;

-- 全テーブルに「有効な社員のみ」の制限ポリシー(restrictive = 他の許可ポリシーと AND で効く)
do $$
declare t text;
begin
  foreach t in array array[
    'departments','profiles','contracts','contract_external_links','contract_files','templates','reviews',
    'review_findings','consultations','consultation_entries','alerts','alert_recipients','alert_notifications',
    'api_clients','audit_logs','advisory_lawyers','consultation_files','lawyer_requests'
  ] loop
    execute format(
      'create policy active_members_only on %I as restrictive for all to authenticated
         using (current_role_name() is not null) with check (current_role_name() is not null)', t);
  end loop;
end $$;
