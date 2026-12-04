alter table public.budgets add column if not exists note text;

comment on column public.budgets.note is
  'Ghi chú tự do cho ngân sách của riêng tháng đó. clone_budget_month không copy cột này.';
