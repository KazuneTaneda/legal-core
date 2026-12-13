-- 弁護士(外部)ロール: 自分に割り当てられた相談(+紐づく契約書・添付)だけを閲覧し、弁護士回答を書ける。
-- 台帳・テンプレート・社員一覧・他の弁護士・AIレビュー・アラートなどは見えない/書けない。

-- ログインアカウントと顧問弁護士レコードの紐づけ
alter table advisory_lawyers add column user_id uuid unique references profiles(id) on delete set null;

-- 自分に割り当てられた相談か
create function lawyer_assigned_consultation(cid uuid) returns boolean
  language sql stable security definer set search_path = public as
$$ select auth.uid() is not null and current_role_name() = 'lawyer' and exists (
     select 1 from consultations c join advisory_lawyers l on l.id = c.advisory_lawyer_id
     where c.id = cid and l.user_id = auth.uid()) $$;

-- 自分に割り当てられた相談に紐づく契約書か
create function lawyer_assigned_contract(cid uuid) returns boolean
  language sql stable security definer set search_path = public as
$$ select auth.uid() is not null and current_role_name() = 'lawyer' and exists (
     select 1 from consultations c join advisory_lawyers l on l.id = c.advisory_lawyer_id
     where c.contract_id = cid and l.user_id = auth.uid()) $$;

revoke execute on function lawyer_assigned_consultation(uuid), lawyer_assigned_contract(uuid) from public, anon;
grant execute on function lawyer_assigned_consultation(uuid), lawyer_assigned_contract(uuid) to authenticated;

-- ===== 許可(弁護士が読める範囲) =====
create policy lawyer_consult_select on consultations for select to authenticated
  using (lawyer_assigned_consultation(id));
create policy lawyer_entries_select on consultation_entries for select to authenticated
  using (lawyer_assigned_consultation(consultation_id));
create policy lawyer_entries_insert on consultation_entries for insert to authenticated
  with check (created_by = auth.uid() and kind in ('lawyer_answer','note') and lawyer_assigned_consultation(consultation_id));
create policy lawyer_cfiles_select on consultation_files for select to authenticated
  using (lawyer_assigned_consultation(consultation_id));
create policy lawyer_lreq_select on lawyer_requests for select to authenticated
  using (lawyer_assigned_consultation(consultation_id));
create policy lawyer_contracts_select on contracts for select to authenticated
  using (lawyer_assigned_contract(id));
create policy lawyer_cfile_rows_select on contract_files for select to authenticated
  using (lawyer_assigned_contract(contract_id));
create policy lawyer_self_lawyer_select on advisory_lawyers for select to authenticated
  using (user_id = auth.uid());

-- ===== 制限(restrictive: 弁護士には他の許可ポリシーがあっても効く) =====
-- 全員閲覧(using true)だった表は、弁護士には見せない(自分のレコードだけ例外)
create policy lawyer_block_read on departments as restrictive for select to authenticated
  using (current_role_name() is distinct from 'lawyer');
create policy lawyer_block_read on templates as restrictive for select to authenticated
  using (current_role_name() is distinct from 'lawyer');
create policy lawyer_block_read on profiles as restrictive for select to authenticated
  using (current_role_name() is distinct from 'lawyer' or id = auth.uid());
create policy lawyer_block_read on advisory_lawyers as restrictive for select to authenticated
  using (current_role_name() is distinct from 'lawyer' or user_id = auth.uid());

-- 書込みは、弁護士回答(consultation_entries の insert)以外すべて不可
do $$
declare t text;
begin
  foreach t in array array[
    'departments','profiles','contracts','contract_external_links','contract_files','templates','reviews',
    'review_findings','consultations','alerts','alert_recipients','advisory_lawyers','consultation_files','lawyer_requests'
  ] loop
    execute format('create policy lawyer_block_insert on %I as restrictive for insert to authenticated
                      with check (current_role_name() is distinct from ''lawyer'')', t);
    execute format('create policy lawyer_block_update on %I as restrictive for update to authenticated
                      using (current_role_name() is distinct from ''lawyer'')', t);
    execute format('create policy lawyer_block_delete on %I as restrictive for delete to authenticated
                      using (current_role_name() is distinct from ''lawyer'')', t);
  end loop;
end $$;
-- consultation_entries は insert だけ例外(許可ポリシー側で割当済み相談・種別を限定済み)。update/deleteは元々付与なし。
