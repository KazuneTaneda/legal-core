-- 相談の追加項目、相談への直接添付、弁護士向け依頼書(版管理)
alter table consultations
  add column template_id uuid references templates(id) on delete set null,
  add column concerns text,
  add column priority text not null default 'normal' check (priority in ('low','normal','high')),
  add column desired_deadline date;

create function can_view_consultation_id(cid uuid) returns boolean
  language sql stable security definer set search_path = public as
$$ select auth.uid() is not null and exists (
     select 1 from consultations c where c.id = cid
       and (is_legal_or_admin() or c.created_by = auth.uid() or c.department_id = current_department())) $$;
revoke execute on function can_view_consultation_id(uuid) from public, anon;
grant execute on function can_view_consultation_id(uuid) to authenticated;

create table consultation_files (
  id uuid primary key default gen_random_uuid(),
  consultation_id uuid not null references consultations(id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  mime_type text,
  sha256 text not null,
  uploaded_by uuid references profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  unique (consultation_id, sha256)
);
create table lawyer_requests (
  id uuid primary key default gen_random_uuid(),
  consultation_id uuid not null references consultations(id) on delete cascade,
  version int not null default 1,
  body text not null,
  ai_generated boolean not null default true,
  created_by uuid references profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  unique (consultation_id, version)
);

alter table consultation_files enable row level security;
alter table lawyer_requests enable row level security;

create policy cfiles_select on consultation_files for select to authenticated using (can_view_consultation_id(consultation_id));
create policy cfiles_insert on consultation_files for insert to authenticated
  with check (uploaded_by = auth.uid() and exists (select 1 from consultations c where c.id = consultation_id
    and (is_legal_or_admin() or c.created_by = auth.uid())));
create policy lreq_select on lawyer_requests for select to authenticated using (can_view_consultation_id(consultation_id));
create policy lreq_insert on lawyer_requests for insert to authenticated
  with check (created_by = auth.uid() and exists (select 1 from consultations c where c.id = consultation_id
    and (is_legal_or_admin() or c.created_by = auth.uid())));

grant select, insert on consultation_files, lawyer_requests to authenticated;
grant all on consultation_files, lawyer_requests to service_role;
