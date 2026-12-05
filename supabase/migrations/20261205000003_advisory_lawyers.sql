-- 当社顧問弁護士(事務所名・住所・氏名・電話・メール)
create table advisory_lawyers (
  id uuid primary key default gen_random_uuid(),
  firm_name text not null,
  lawyer_name text not null,
  address text,
  phone text,
  email text,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table advisory_lawyers enable row level security;
-- 閲覧は認証済み社員全員(相談時に宛先を確認するため)、登録・編集は法務/管理者のみ
create policy lawyers_read on advisory_lawyers for select to authenticated using (true);
create policy lawyers_write on advisory_lawyers for all to authenticated
  using (is_legal_or_admin()) with check (is_legal_or_admin());

alter table consultations add column advisory_lawyer_id uuid references advisory_lawyers(id) on delete set null;
