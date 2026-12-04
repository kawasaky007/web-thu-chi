-- Chặn ghi chú ngân sách quá dài ở tầng database, không chỉ ở TypeScript.
-- Giới hạn 240 giống savings_goal_entries_note_check. Lý do cần cả hai tầng:
-- RLS cho phép thành viên household PATCH thẳng dòng budgets qua PostgREST,
-- bỏ qua hoàn toàn giới hạn của giao diện.
--
-- char_length() đếm điểm mã, String.length của JS đếm đơn vị UTF-16, mà một
-- điểm mã không bao giờ chiếm ít hơn một đơn vị UTF-16. Nên char_length luôn
-- <= String.length: thứ qua được tầng TS thì chắc chắn qua được tầng DB.
-- Ràng buộc này không bao giờ bắn vào người dùng đi qua giao diện.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.budgets'::regclass
      and conname = 'budgets_note_check'
  ) then
    alter table public.budgets
      add constraint budgets_note_check
      check (note is null or char_length(note) <= 240);
  end if;
end;
$$;
