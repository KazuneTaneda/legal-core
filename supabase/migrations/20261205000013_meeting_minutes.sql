-- 顧問弁護士との議事録の保管(法務・管理者のみ閲覧/登録。削除は管理者のみ)
create table meeting_minutes (
  id uuid primary key default gen_random_uuid(),
  held_on date not null default current_date,
  title text not null,
  body text,
  advisory_lawyer_id uuid references advisory_lawyers(id) on delete set null,
  consultation_id uuid references consultations(id) on delete set null,
  created_by uuid references profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table meeting_minute_files (
  id uuid primary key default gen_random_uuid(),
  minute_id uuid not null references meeting_minutes(id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  mime_type text,
  sha256 text not null,
  uploaded_by uuid references profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  unique (minute_id, sha256)
);
create trigger meeting_minutes_touch before update on meeting_minutes
  for each row execute function touch_updated_at();

alter table meeting_minutes enable row level security;
alter table meeting_minute_files enable row level security;

create policy minutes_select on meeting_minutes for select to authenticated using (is_legal_or_admin());
create policy minutes_insert on meeting_minutes for insert to authenticated with check (is_legal_or_admin() and created_by = auth.uid());
create policy minutes_update on meeting_minutes for update to authenticated using (is_legal_or_admin()) with check (is_legal_or_admin());
create policy minutes_delete on meeting_minutes for delete to authenticated using (current_role_name() = 'admin');
create policy mfiles_select on meeting_minute_files for select to authenticated using (is_legal_or_admin());
create policy mfiles_insert on meeting_minute_files for insert to authenticated with check (is_legal_or_admin() and uploaded_by = auth.uid());
create policy mfiles_delete on meeting_minute_files for delete to authenticated using (current_role_name() = 'admin');

-- 有効な社員のみ + 社外弁護士は不可(多層防御)
create policy active_members_only on meeting_minutes as restrictive for all to authenticated
  using (current_role_name() is not null) with check (current_role_name() is not null);
create policy active_members_only on meeting_minute_files as restrictive for all to authenticated
  using (current_role_name() is not null) with check (current_role_name() is not null);
create policy lawyer_block_all on meeting_minutes as restrictive for all to authenticated
  using (current_role_name() is distinct from 'lawyer') with check (current_role_name() is distinct from 'lawyer');
create policy lawyer_block_all on meeting_minute_files as restrictive for all to authenticated
  using (current_role_name() is distinct from 'lawyer') with check (current_role_name() is distinct from 'lawyer');

-- このプロジェクトはテーブルに自動GRANTされないため明示(anonには付与しない)
grant select, insert, update, delete on meeting_minutes to authenticated;
grant select, insert, delete on meeting_minute_files to authenticated;
grant all on meeting_minutes, meeting_minute_files to service_role;
