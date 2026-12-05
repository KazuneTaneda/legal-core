-- 契約の部門種別(閲覧権限用の department_id とは別の、事業部の分類)
alter table contracts add column business_unit text not null default 'other'
  check (business_unit in ('recruit_consulting', 'consulting', 'placement', 'other'));
create index on contracts(business_unit);
