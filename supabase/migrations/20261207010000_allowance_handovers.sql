-- "Tiền đang giữ": sổ cái các lần đưa tiền mặt cho một thành viên.
--
-- Cố ý KHÔNG phải một giao dịch. Đưa tiền trong nhà là tiền đổi chỗ, không phải thu cũng không
-- phải chi — ghi vào bảng transactions sẽ khiến tổng thu/chi bị đếm hai lần. Cùng lý do mà quỹ
-- tiết kiệm có sổ riêng ("Savings are earmarked assets, not expenses").
--
-- Cũng KHÔNG trừ vào ngân sách. Tiền tuy lấy từ dòng ngân sách tiền tiêu vặt, nhưng khoản CHI của
-- người nhận đã trừ vào đó rồi; trừ cả lúc đưa nữa là đếm hai lần.
--
-- "Đã chi" không nằm ở đây: nó đọc từ transactions qua get_dashboard_report.

create table if not exists public.allowance_handovers (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  to_user_id uuid not null references public.profiles(id) on delete restrict,
  created_by uuid not null references public.profiles(id) on delete restrict,
  entry_type text not null default 'handover' check (entry_type in ('handover', 'return')),
  amount numeric not null check (amount > 0 and amount <= 1000000000000),
  note text,
  handed_over_on date not null,
  request_id uuid not null,
  created_at timestamptz not null default now(),
  constraint allowance_handovers_note_check check (note is null or char_length(note) <= 240)
);

-- request_id là bắt buộc, không phải tùy chọn: một lần ghi thiếu nó là mất tính idempotent, mà
-- bấm hai lần đúng là rủi ro lớn nhất của tính năng này — cả hai vợ chồng đều ghi được.
create unique index if not exists allowance_handovers_request_id_unique_idx
on public.allowance_handovers (request_id);

create index if not exists allowance_handovers_household_date_idx
on public.allowance_handovers (household_id, handed_over_on desc, created_at desc, id desc);

create index if not exists allowance_handovers_member_date_idx
on public.allowance_handovers (to_user_id, handed_over_on desc, created_at desc, id desc);

alter table public.allowance_handovers enable row level security;

-- Chỉ MỘT policy select, đúng khuôn savings_goal_entries. Mọi thao tác ghi đi qua RPC bên dưới,
-- vì phần kiểm (ngày tương lai, người nhận cùng household, idempotency) cần security definer.
--
-- Cả hai vợ chồng cùng thấy mọi dòng — đó là toàn bộ mục đích của tính năng.
drop policy if exists "Household members can select allowance handovers" on public.allowance_handovers;

create policy "Household members can select allowance handovers"
on public.allowance_handovers
for select
to authenticated
using (household_id = public.current_user_household_id());

create or replace function public.record_allowance_handover(
  p_to_user_id uuid,
  p_entry_type text,
  p_amount numeric,
  p_handed_over_on date,
  p_request_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_household_id uuid := public.current_user_household_id();
  vietnam_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  existing_entry record;
  created_entry_id uuid;
begin
  if auth.uid() is null or current_household_id is null then
    raise exception using errcode = '42501', message = 'AUTH_REQUIRED';
  end if;

  if p_request_id is null then
    raise exception using errcode = '22023', message = 'HANDOVER_REQUEST_ID_REQUIRED';
  end if;

  -- Phát lại: cùng request_id thì trả về dòng cũ, không tạo dòng thứ hai.
  select id, household_id, to_user_id, entry_type, amount, handed_over_on
  into existing_entry
  from public.allowance_handovers
  where request_id = p_request_id;

  if found then
    if existing_entry.household_id <> current_household_id then
      raise exception using errcode = '42501', message = 'AUTH_REQUIRED';
    end if;
    -- Cùng request_id nhưng khác nội dung thì KHÔNG phải phát lại: form đã bị sửa số rồi
    -- gửi lại trên cùng một request_id. Trả về dòng cũ lúc này là âm thầm bỏ mất lần ghi mới.
    if existing_entry.to_user_id <> p_to_user_id
      or existing_entry.entry_type <> p_entry_type
      or existing_entry.amount <> p_amount
      or existing_entry.handed_over_on <> p_handed_over_on then
      raise exception using errcode = '22023', message = 'HANDOVER_REQUEST_ID_CONFLICT';
    end if;
    return jsonb_build_object('handoverId', existing_entry.id, 'replayed', true);
  end if;

  if p_entry_type not in ('handover', 'return') then
    raise exception using errcode = '22023', message = 'INVALID_HANDOVER_TYPE';
  end if;

  if p_amount is null or p_amount <= 0 or p_amount > 1000000000000 then
    raise exception using errcode = '22023', message = 'INVALID_HANDOVER_AMOUNT';
  end if;

  if p_handed_over_on is null or p_handed_over_on < date '2000-01-01' then
    raise exception using errcode = '22023', message = 'INVALID_HANDOVER_DATE';
  end if;

  -- Đưa tiền là việc đã xảy ra. Ngày tương lai luôn là nhầm, và nó làm lệch số của tháng đó.
  if p_handed_over_on > vietnam_today then
    raise exception using errcode = '22023', message = 'HANDOVER_DATE_IN_FUTURE';
  end if;

  if char_length(trim(coalesce(p_note, ''))) > 240 then
    raise exception using errcode = '22023', message = 'HANDOVER_NOTE_TOO_LONG';
  end if;

  if not exists (
    select 1
    from public.profiles
    where id = p_to_user_id
      and household_id = current_household_id
  ) then
    raise exception using errcode = '22023', message = 'MEMBER_NOT_IN_HOUSEHOLD';
  end if;

  insert into public.allowance_handovers (
    household_id,
    to_user_id,
    created_by,
    entry_type,
    amount,
    note,
    handed_over_on,
    request_id
  ) values (
    current_household_id,
    p_to_user_id,
    auth.uid(),
    p_entry_type,
    p_amount,
    nullif(trim(coalesce(p_note, '')), ''),
    p_handed_over_on,
    p_request_id
  )
  returning id into created_entry_id;

  return jsonb_build_object('handoverId', created_entry_id, 'replayed', false);
end;
$$;

create or replace function public.delete_allowance_handover(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_household_id uuid := public.current_user_household_id();
  deleted_count integer := 0;
begin
  if auth.uid() is null or current_household_id is null then
    raise exception using errcode = '42501', message = 'AUTH_REQUIRED';
  end if;

  -- Chỉ người đã ghi mới xóa được dòng mình ghi. Người nhận không xóa được ghi chép của người đưa.
  delete from public.allowance_handovers
  where id = p_id
    and household_id = current_household_id
    and created_by = auth.uid();

  get diagnostics deleted_count = row_count;

  if deleted_count = 0 then
    raise exception using errcode = '42501', message = 'HANDOVER_NOT_OWNED';
  end if;

  return jsonb_build_object('deleted', true);
end;
$$;

revoke all on function public.record_allowance_handover(uuid, text, numeric, date, uuid, text)
from public, anon;
grant execute on function public.record_allowance_handover(uuid, text, numeric, date, uuid, text)
to authenticated;

revoke all on function public.delete_allowance_handover(uuid) from public, anon;
grant execute on function public.delete_allowance_handover(uuid) to authenticated;

comment on function public.record_allowance_handover(uuid, text, numeric, date, uuid, text) is
  'Idempotently records cash handed over to (or returned by) a household member.';
comment on function public.delete_allowance_handover(uuid) is
  'Deletes an allowance handover, but only the one the caller recorded.';
