-- 過去の契約書を社外弁護士に見せる: 契約ごとに「弁護士に開示」を付けたものだけ閲覧可(読み取り専用)
alter table contracts add column lawyer_visible boolean not null default false;

create or replace function lawyer_assigned_contract(cid uuid) returns boolean
  language sql stable security definer set search_path = public as
$$ select auth.uid() is not null and current_role_name() = 'lawyer' and (
     exists (select 1 from contracts k where k.id = cid and k.lawyer_visible)
     or exists (select 1 from consultations c join advisory_lawyers l on l.id = c.advisory_lawyer_id
                where c.contract_id = cid and l.user_id = auth.uid())) $$;
