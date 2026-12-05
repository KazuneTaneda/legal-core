-- AI法務共通モジュール 初期スキーマ
-- 注意: 全テーブルRLS有効。クライアントは anon/authenticated のみ。

create extension if not exists pgcrypto;

-- ===== 組織・利用者 =====
create table departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create type app_role as enum ('admin', 'legal', 'manager', 'member');

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  department_id uuid references departments(id),
  role app_role not null default 'member',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 権限判定ヘルパー(RLSの再帰を避けるためsecurity definer)
create function current_role_name() returns app_role
  language sql stable security definer set search_path = public as
  $$ select role from profiles where id = auth.uid() and active $$;
create function current_department() returns uuid
  language sql stable security definer set search_path = public as
  $$ select department_id from profiles where id = auth.uid() and active $$;
create function is_legal_or_admin() returns boolean
  language sql stable security definer set search_path = public as
  $$ select coalesce(current_role_name() in ('admin','legal'), false) $$;

-- 新規ユーザー登録時にプロファイル作成(権限は最小の member)
create function handle_new_user() returns trigger
  language plpgsql security definer set search_path = public as
$$ begin
  insert into profiles(id, display_name) values (new.id, coalesce(new.raw_user_meta_data->>'name', new.email));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ===== 契約台帳 =====
create type contract_status as enum
  ('draft','in_review','pending_approval','approved','sent','signed','active','expired','terminated');

create table contracts (
  id uuid primary key default gen_random_uuid(),
  contract_no text unique not null default ('C-' || to_char(now(),'YYYY') || '-' || substr(gen_random_uuid()::text,1,8)),
  title text not null,
  contract_type text not null,
  counterparty text,
  amount numeric(16,2),
  currency text not null default 'JPY',
  signed_on date,
  start_date date,
  end_date date,
  auto_renew boolean not null default false,
  cancel_notice_deadline date,
  department_id uuid references departments(id),
  owner_id uuid references profiles(id),
  status contract_status not null default 'draft',
  created_by uuid references profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on contracts(department_id);
create index on contracts(end_date);

-- 外部システムIDとの紐づけ(契約の重複登録を防ぐ)
create table contract_external_links (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references contracts(id) on delete cascade,
  system_name text not null,
  external_id text not null,
  created_at timestamptz not null default now(),
  unique (system_name, external_id)
);

-- ファイル(実体はStorage非公開バケット。同一ハッシュは重複保存しない)
create table contract_files (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references contracts(id) on delete cascade,
  kind text not null check (kind in ('draft','imported','signed','evidence','attachment')),
  storage_path text not null,
  file_name text not null,
  mime_type text,
  sha256 text not null,
  version int not null default 1,
  uploaded_by uuid references profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  unique (contract_id, sha256)
);

create table templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contract_type text not null,
  body text not null,           -- {{変数}} 形式の差し込み本文
  variables jsonb not null default '[]',
  is_standard boolean not null default true,
  version int not null default 1,
  created_by uuid references profiles(id) default auth.uid(),
  created_at timestamptz not null default now()
);

-- ===== AIレビュー =====
create table reviews (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references contracts(id) on delete cascade,
  file_id uuid references contract_files(id),
  template_id uuid references templates(id),
  provider text not null,
  summary text,
  created_by uuid references profiles(id) default auth.uid(),
  created_at timestamptz not null default now()
);
create table review_findings (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references reviews(id) on delete cascade,
  kind text not null check (kind in ('risk','missing_clause','deviation')),
  severity text not null check (severity in ('high','medium','low')),
  clause_ref text,          -- 原文の該当箇所(条番号/引用)
  quote text,
  reason text not null,
  suggestion text,
  resolved boolean not null default false
);

-- ===== 弁護士相談 =====
create table consultations (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid references contracts(id) on delete set null,
  title text not null,
  body text not null,
  ai_summary text,
  status text not null default 'open' check (status in ('open','answered','closed')),
  department_id uuid references departments(id),
  created_by uuid references profiles(id) default auth.uid(),
  created_at timestamptz not null default now()
);
create table consultation_entries (
  id uuid primary key default gen_random_uuid(),
  consultation_id uuid not null references consultations(id) on delete cascade,
  kind text not null check (kind in ('question','lawyer_answer','action','note')),
  body text not null,
  lawyer_name text,
  created_by uuid references profiles(id) default auth.uid(),
  created_at timestamptz not null default now()
);

-- ===== アラート =====
create table alerts (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references contracts(id) on delete cascade,
  kind text not null check (kind in ('expiry','cancel_notice','auto_renew','custom')),
  due_date date not null,
  days_before int[] not null default '{90,30,7}',
  label text,
  created_at timestamptz not null default now()
);
create table alert_recipients (
  alert_id uuid references alerts(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  primary key (alert_id, user_id)
);
create table alert_notifications (
  id uuid primary key default gen_random_uuid(),
  alert_id uuid not null references alerts(id) on delete cascade,
  user_id uuid not null references profiles(id),
  days_before int not null,
  sent_at timestamptz not null default now(),
  unique (alert_id, user_id, days_before)
);

-- ===== 共通API・監査 =====
create table api_clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  key_hash text not null unique,   -- キー本体は保存しない(SHA-256)
  scopes text[] not null default '{contracts:read}',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  actor_client text,
  action text not null,
  target_type text,
  target_id text,
  detail jsonb,
  created_at timestamptz not null default now()
);

-- ===== updated_at =====
create function touch_updated_at() returns trigger language plpgsql as
$$ begin new.updated_at = now(); return new; end $$;
create trigger contracts_touch before update on contracts
  for each row execute function touch_updated_at();

-- ===== RLS =====
alter table departments enable row level security;
alter table profiles enable row level security;
alter table contracts enable row level security;
alter table contract_external_links enable row level security;
alter table contract_files enable row level security;
alter table templates enable row level security;
alter table reviews enable row level security;
alter table review_findings enable row level security;
alter table consultations enable row level security;
alter table consultation_entries enable row level security;
alter table alerts enable row level security;
alter table alert_recipients enable row level security;
alter table alert_notifications enable row level security;
alter table api_clients enable row level security;   -- ポリシーなし = service_roleのみ
alter table audit_logs enable row level security;

-- 契約を閲覧できるか: 法務/管理者は全件、他は同部署 or 自分が担当者/作成者
create function can_view_contract(c contracts) returns boolean
  language sql stable security definer set search_path = public as
$$ select auth.uid() is not null and (
     is_legal_or_admin()
     or c.department_id = current_department()
     or c.owner_id = auth.uid() or c.created_by = auth.uid()
   ) $$;

create function can_view_contract_id(cid uuid) returns boolean
  language sql stable security definer set search_path = public as
$$ select exists (select 1 from contracts c where c.id = cid and can_view_contract(c)) $$;

create policy dept_read on departments for select to authenticated using (true);
create policy dept_admin on departments for all to authenticated
  using (current_role_name() = 'admin') with check (current_role_name() = 'admin');

create policy profile_read on profiles for select to authenticated using (true);
create policy profile_admin on profiles for update to authenticated
  using (current_role_name() = 'admin') with check (current_role_name() = 'admin');

create policy contracts_select on contracts for select to authenticated using (can_view_contract(contracts));
create policy contracts_insert on contracts for insert to authenticated with check (created_by = auth.uid());
create policy contracts_update on contracts for update to authenticated
  using (is_legal_or_admin() or owner_id = auth.uid() or created_by = auth.uid())
  with check (is_legal_or_admin() or owner_id = auth.uid() or created_by = auth.uid());
-- 削除はadminのみ
create policy contracts_delete on contracts for delete to authenticated using (current_role_name() = 'admin');

-- 契約に従属するテーブル: 親契約が見えれば読める/書ける
create policy links_all on contract_external_links for all to authenticated
  using (can_view_contract_id(contract_id)) with check (can_view_contract_id(contract_id));
create policy files_select on contract_files for select to authenticated using (can_view_contract_id(contract_id));
create policy files_insert on contract_files for insert to authenticated
  with check (can_view_contract_id(contract_id) and uploaded_by = auth.uid());
create policy reviews_select on reviews for select to authenticated using (can_view_contract_id(contract_id));
create policy reviews_insert on reviews for insert to authenticated
  with check (can_view_contract_id(contract_id) and created_by = auth.uid());
create policy findings_select on review_findings for select to authenticated
  using (exists (select 1 from reviews r where r.id = review_id and can_view_contract_id(r.contract_id)));
create policy findings_write on review_findings for all to authenticated
  using (exists (select 1 from reviews r where r.id = review_id and can_view_contract_id(r.contract_id)))
  with check (exists (select 1 from reviews r where r.id = review_id and can_view_contract_id(r.contract_id)));
create policy alerts_all on alerts for all to authenticated
  using (can_view_contract_id(contract_id)) with check (can_view_contract_id(contract_id));
create policy alert_rcpt_all on alert_recipients for all to authenticated
  using (exists (select 1 from alerts a where a.id = alert_id and can_view_contract_id(a.contract_id)))
  with check (exists (select 1 from alerts a where a.id = alert_id and can_view_contract_id(a.contract_id)));
create policy alert_notif_select on alert_notifications for select to authenticated
  using (user_id = auth.uid() or is_legal_or_admin());

-- テンプレート: 全員閲覧、法務/管理者のみ編集
create policy tpl_read on templates for select to authenticated using (true);
create policy tpl_write on templates for all to authenticated
  using (is_legal_or_admin()) with check (is_legal_or_admin());

-- 相談: 作成者・同部署・法務/管理者
create policy consult_select on consultations for select to authenticated
  using (is_legal_or_admin() or created_by = auth.uid() or department_id = current_department());
create policy consult_insert on consultations for insert to authenticated with check (created_by = auth.uid());
create policy consult_update on consultations for update to authenticated
  using (is_legal_or_admin() or created_by = auth.uid());
create policy entries_select on consultation_entries for select to authenticated
  using (exists (select 1 from consultations c where c.id = consultation_id
    and (is_legal_or_admin() or c.created_by = auth.uid() or c.department_id = current_department())));
create policy entries_insert on consultation_entries for insert to authenticated
  with check (created_by = auth.uid() and exists (select 1 from consultations c where c.id = consultation_id
    and (is_legal_or_admin() or c.created_by = auth.uid())));

-- 監査ログ: 法務/管理者のみ閲覧。書込みはサーバー(service_role)のみ
create policy audit_read on audit_logs for select to authenticated using (is_legal_or_admin());

-- ===== Storage(非公開) =====
insert into storage.buckets (id, name, public) values ('contracts', 'contracts', false)
  on conflict (id) do update set public = false;
-- 直接アクセスは許可しない。ファイル取得はサーバーが権限確認後に署名付きURLを発行する。
