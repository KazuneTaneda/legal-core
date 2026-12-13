-- 弁護士(外部)専用ロールを追加。enum追加は同一トランザクション内で使えないため、単独のマイグレーションにする。
alter type app_role add value if not exists 'lawyer';
