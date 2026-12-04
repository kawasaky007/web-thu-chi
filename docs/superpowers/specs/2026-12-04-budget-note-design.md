# Ghi chú cho ngân sách từng tháng — design

**Ngày:** 2026-12-04
**Quy mô:** việc nhỏ (một cột DB, một ô nhập, một dòng hiển thị)

## Ý định và lý do

Người dùng muốn mỗi ngân sách có một ô ghi chú để "điền thêm vài thông tin".
Ghi chú thuộc **riêng từng tháng** (quyết định của người dùng), và phải **hiện
luôn trên dòng ngân sách** ở màn hình `/budgets`, không phải chỉ thấy khi mở
dialog sửa.

## Mục tiêu

- Ô ghi chú trong dialog "Sửa ngân sách · <danh mục>" và "Thêm ngân sách".
- Ghi chú hiện trên dòng ngân sách tương ứng trong danh sách.
- Ghi chú gắn với (household, danh mục, tháng, năm) — đúng một dòng `budgets`.

## Không làm (non-goals)

- Không thêm ghi chú ở cấp danh mục hay cấp tháng tổng.
- Không sửa `clone_budget_month`: hàm này liệt kê cột rõ ràng nên sẽ **không**
  copy ghi chú sang tháng mới. Đó đúng là hành vi mong muốn cho ghi chú theo
  tháng, nên để nguyên.
- Không hiện ghi chú ở dashboard hay màn hình giao dịch.
- Không cho định dạng (markdown, xuống dòng nhiều đoạn) — chữ thuần.

## Thất bại dù chạy được (anti-goals)

- Ghi chú chỉ một máy/một người thấy (ví dụ lưu localStorage) — nhà nhiều
  người, như vậy coi như không có.
- Ghi chú tháng trước tự chui sang tháng sau khi sao chép ngân sách.
- Ghi chú dài làm dòng ngân sách vỡ layout hoặc che mất con số.

## Ràng buộc

- **Người dùng tự chạy migration.** Tôi được tạo file mới trong
  `supabase/migrations/` nhưng **không chạy lên database**. Vì vậy
  `src/types/database.generated.ts` sẽ được **sửa tay** (không chạy
  `supabase gen types`) — đây là quyết định của tôi, ghi lại để biết nguồn gốc.
- Nhánh mới cắt từ `master` (không liên quan PR Telegram đang mở).
- Không commit gì cho tới khi người dùng review.
- Giữ nếp sẵn có của repo: server action + `BudgetActionState.fieldErrors`,
  validation thuần trong `src/lib/budgets/validation.ts`.

## Các cách đã cân nhắc

| Cách | Đánh đổi |
|------|----------|
| **Cột `note` trên `budgets`** (đã chọn) | Cần một migration. Đổi lại: ghi chú nằm đúng đơn vị dữ liệu nó thuộc về, cả nhà đều thấy, clone tự động bỏ qua, không join thêm. |
| Bảng `budget_notes` riêng | Vẫn cần migration, thêm một join và một chỗ nữa để dữ liệu lệch nhau. Không đổi lại được gì. |
| Lưu ở máy (localStorage), khỏi migration | Né được ràng buộc DB, nhưng chết ở yêu cầu "cả nhà thấy trên dòng ngân sách". Xoá cache là mất. |

Người dùng chọn cách thứ nhất, với phương án migration: tôi viết file, họ tự chạy.

## Thiết kế

**Database** — file mới `supabase/migrations/20261204010000_budget_note.sql`:

```sql
alter table public.budgets add column if not exists note text;
comment on column public.budgets.note is
  'Ghi chú tự do cho ngân sách của riêng tháng đó. Không được clone sang tháng khác.';
```

Nullable, không default. RLS hiện tại trên `budgets` là theo dòng nên cột mới
tự được bảo vệ, không cần sửa policy.

**Validation** (`src/lib/budgets/validation.ts`):
- `normalizeBudgetNote(value: string): string | null` — `trim()`, gộp khoảng
  trắng liên tiếp thành một dấu cách, rỗng thì trả `null`. Giống y
  `normalizeTransactionNote` để hai màn hình xử sự như nhau.
- Tối đa **240 ký tự** (bằng ghi chú giao dịch), quá thì lỗi field
  `"Ghi chú tối đa 240 ký tự."`
- `BudgetField` thêm `"note"`; `BudgetActionState.fieldErrors` thêm khoá `note`.

**Server action** (`src/app/(app)/budgets/actions.ts`): `upsertBudgetAction` đọc
`note` từ form, validate, rồi ghi ở **cả hai nhánh** update và insert. Ghi chú
rỗng lưu `null`.

**Đọc dữ liệu** (`src/lib/budgets/data.ts`): thêm `note` vào câu `select` của
`budgets`, thêm `note: string | null` vào `BudgetView`. Danh mục chưa đặt ngân
sách (`id === null`) có `note: null`.

**Giao diện** (`src/components/budgets/budgets-manager.tsx`):
- `BudgetForm`: thêm `<textarea name="note" maxLength={240}>` dưới ô số tiền,
  dùng đúng class và nếp của ô ghi chú trong `transaction-form.tsx`, nhãn
  "Ghi chú", placeholder ví dụ. Hiện `state.fieldErrors?.note` bên dưới.
- `BudgetRow`: nếu có ghi chú, hiện một dòng chữ mờ nằm **dưới dòng "đã chi /
  còn lại", trên hàng nút**. Cho phép xuống dòng tự nhiên (không cắt chữ) —
  đây là chữ người dùng tự viết, họ chủ động chọn độ dài.

```
⠿  🚗  Tiền Xăng                   1.200.000 đ
          Bình thường (19%).
   ▓▓▓▓▓░░░░░░░░░░░░░░░░░░░░░░░░░
   228.000 đ đã chi              Còn 972.000 đ
   Tháng này tăng vì về quê ăn Tết        ← ghi chú
                             [↑] [↓] [✎] [🗑]
```

## Để người làm tự quyết

- Tên chính xác của class Tailwind cho dòng ghi chú (theo tông mờ sẵn có của
  row, ví dụ `text-ink/44`).
- Câu placeholder trong textarea.
- Cách sắp test: thêm vào `budgets-manager.test.tsx` và test validation mới,
  theo TDD — viết test đỏ trước.
