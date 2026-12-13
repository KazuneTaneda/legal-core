-- 社外弁護士が、割り当てられた相談にだけ資料(Word/PDF)を添付できるようにする
drop policy lawyer_block_insert on consultation_files;
create policy lawyer_block_insert on consultation_files as restrictive for insert to authenticated
  with check (current_role_name() is distinct from 'lawyer' or lawyer_assigned_consultation(consultation_id));
create policy lawyer_cfiles_insert on consultation_files for insert to authenticated
  with check (uploaded_by = auth.uid() and lawyer_assigned_consultation(consultation_id));
