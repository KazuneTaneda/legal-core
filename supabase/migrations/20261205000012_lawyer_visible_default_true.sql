-- 運用方針: 社外弁護士には契約書を基本すべて見せ、見せたくないものだけ個別に「開示をやめる」で制御する
alter table contracts alter column lawyer_visible set default true;
update contracts set lawyer_visible = true where lawyer_visible = false;
