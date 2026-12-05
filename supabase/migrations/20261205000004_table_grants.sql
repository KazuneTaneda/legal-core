-- テーブル権限を最小化して再付与する。
-- 背景: このプロジェクトはテーブルへの自動GRANTがなく、anon/authenticated に TRUNCATE(RLSを回避できる)が付いていた。
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- 未ログイン(anon)には何も付与しない。
-- 認証済み(authenticated): 実際に読み書きできる範囲はRLSポリシーが決める。
grant select, insert, update, delete on
  departments, contracts, contract_external_links, templates, review_findings,
  alerts, alert_recipients, advisory_lawyers to authenticated;
grant select, update on profiles to authenticated;
grant select, insert on contract_files, reviews, consultation_entries to authenticated;
grant select, insert, update on consultations to authenticated;
grant select on alert_notifications, audit_logs to authenticated;
-- api_clients は authenticated に付与しない(service_roleのみ)

-- サーバー専用(service_role)
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
