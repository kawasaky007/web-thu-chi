# Tiền đang giữ — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cho cả hai vợ chồng cùng thấy một người đang giữ bao nhiêu tiền mặt: đã đưa bao nhiêu trong tháng, đã chi bao nhiêu, còn lại bao nhiêu.

**Architecture:** Một bảng sổ cái mới `allowance_handovers` ghi các lần đưa/trả tiền, ghi qua RPC `security definer` theo đúng khuôn quỹ tiết kiệm. "Đã chi" **không** truy vấn thêm — lấy từ `report.memberTotals` mà dashboard RPC đã trả về. Phép tính nằm trong hàm thuần, tách khỏi tầng truy vấn. Không chạm vào bảng `transactions` hay bất kỳ đường tính thu/chi nào.

**Tech Stack:** Next.js 16 App Router (RSC + server actions), Supabase (Postgres + RLS), React 19, Tailwind, vitest + Testing Library (jsdom).

**Spec:** `docs/superpowers/specs/2026-12-07-tien-dang-giu-design.md`

## Global Constraints

- **TUYỆT ĐỐI KHÔNG chạy migration lên database.** Chỉ tạo tệp trong `supabase/migrations/`. Không `supabase db push`, không `supabase migration up`, không gọi RPC để "thử". Người dùng tự chạy trong Supabase SQL Editor.
- `src/types/database.generated.ts` **sửa tay**, không chạy `supabase gen types`.
- **KHÔNG commit.** Người dùng tự commit sau khi review.
- Không chạy `pnpm install`, không `git stash/restore/reset/clean/checkout`.
- Tiền VND: không phần thập phân. Mọi chữ hiển thị bằng tiếng Việt.
- jsdom **không có layout engine** — không test được kích thước, khoảng cách hay tràn chữ. Những điều đó chốt bằng bất biến về class hoặc bằng hàm thuần.
- `amount` tối đa `1000000000000`, `note` tối đa 240 ký tự — lấy đúng theo `savings_goal_entries`.

## Review Focus

Những đầu vào spec ngụ ý nhưng không task nào test thẳng, dễ cắn người dùng nhất, quan trọng trước:

1. **`spent` lớn hơn `handedOver` nhiều lần** → `spentRatio` vượt 1, khúc thanh đậm tràn khỏi hộp. Phải kẹp tỉ lệ về tối đa 1 (chỉ kẹp **tỉ lệ vẽ**, không kẹp con số tiền). Test ở Task 1.
2. **Số tiền rất lớn** (hàng tỉ) làm tràn thẻ trên màn hẹp — đúng lỗi vừa sửa ở PR #4. Chốt bất biến: không có class `truncate` trên dòng tiền. Test ở Task 3.
3. **Household chỉ có một thành viên** → ô "đưa cho ai" không có ai khác để mặc định. Không được crash, phải cho tự đưa cho chính mình. Test ở Task 2.
4. **`to_user_id` trỏ tới người không còn trong household** → RPC phải từ chối. Test ở Task 1 (test SQL không chạy được, nên chốt bằng việc hàm có nhánh kiểm; kiểm thật thuộc về người dùng sau khi chạy migration).
5. **Tháng không có lần đưa nào và không phải tháng hiện tại** → không hiện thẻ, kể cả khi người đó có chi tiêu trong tháng đó. Đây là lá chắn chống con số âm vài triệu khi lướt lịch sử. Test ở Task 1.

---

## File Structure

| Tệp | Trách nhiệm |
|---|---|
| `supabase/migrations/20261207010000_allowance_handovers.sql` | bảng, chỉ mục, RLS select, RPC ghi và RPC xóa |
| `src/types/database.generated.ts` | sửa tay: khối `allowance_handovers` + hai hàm RPC |
| `src/lib/allowance/balance.ts` | hàm thuần: ranh giới tháng, dựng thẻ, tỉ lệ thanh |
| `src/lib/allowance/validation.ts` | kiểm đầu vào form, thông báo lỗi tiếng Việt |
| `src/lib/allowance/action-state.ts` | kiểu trạng thái cho server action |
| `src/lib/allowance/data.ts` | truy vấn các lần đưa tiền trong tháng |
| `src/app/(app)/allowance/actions.ts` | server action ghi và xóa (thư mục không có `page.tsx`) |
| `src/components/allowance/allowance-section.tsx` | client, giữ state sheet, dựng danh sách thẻ |
| `src/components/allowance/allowance-card.tsx` | một thẻ: số, thanh, hai con số phụ |
| `src/components/allowance/handover-form.tsx` | sheet ghi lần đưa tiền |
| `src/components/allowance/handover-history.tsx` | danh sách lần đưa trong tháng, xóa được |

---

## Task 1: Nền dữ liệu và phép tính

**Files:**
- Create: `supabase/migrations/20261207010000_allowance_handovers.sql`
- Modify: `src/types/database.generated.ts`
- Create: `src/lib/allowance/balance.ts`
- Test: `src/lib/allowance/balance.test.ts`

**Interfaces:**
- Consumes: `DashboardMemberTotal` (`src/lib/dashboard/data.ts:25`), `MemberOption` (`src/lib/transactions/data.ts`).
- Produces:
  ```ts
  export type HandoverEntryType = "handover" | "return";
  export type AllowanceCardState = "empty" | "normal" | "overdrawn";
  export type HandoverEntry = { toUserId: string; entryType: HandoverEntryType; amount: number };
  export type AllowanceCard = {
    userId: string;
    name: string;
    handedOver: number;
    spent: number;
    remaining: number;
    spentRatio: number;
    state: AllowanceCardState;
  };
  export function vietnamMonthDateBounds(month: string): { start: string; endExclusive: string } | null;
  export function buildAllowanceCards(input: {
    month: string;
    currentMonth: string;
    members: { id: string; name: string }[];
    handovers: HandoverEntry[];
    expenseTotals: { userId: string | null; amount: number }[];
    everReceivedUserIds: string[];
  }): AllowanceCard[];
  ```

**Luật mà `buildAllowanceCards` phải thực hiện:**

- `handedOver` = tổng `handover` − tổng `return`, chỉ của thành viên đó.
- `spent` = `expenseTotals` của thành viên đó (đã là tổng chi tháng đang xem), 0 nếu không có.
- `remaining = handedOver − spent`.
- `spentRatio` = `handedOver <= 0 ? 0 : min(spent / handedOver, 1)`.
- `state`: `remaining < 0` → `overdrawn`; `handedOver === 0 && spent === 0` → `empty`; còn lại → `normal`.
- Chỉ dựng thẻ cho thành viên có trong `everReceivedUserIds`, và chỉ khi: tháng đó có ít nhất một lần đưa, **hoặc** `month === currentMonth`.
- Thứ tự: theo `members`.

---

- [ ] **Step 1: Viết test thất bại** — `src/lib/allowance/balance.test.ts`

```ts
const members = [{ id: "wife", name: "Vợ" }, { id: "husband", name: "Chồng" }];
const base = { month: "2026-12", currentMonth: "2026-12", members, everReceivedUserIds: ["wife"] };

it("còn lại = đã đưa trừ đã chi", () => { /* đưa 500k + 500k, chi 180k → handedOver 1_000_000, spent 180_000, remaining 820_000 */ });
it("trả lại thì trừ vào đã đưa", () => { /* handover 1tr, return 300k → handedOver 700_000 */ });
it("chi vượt phần đã đưa thì còn lại âm và state là overdrawn", () => { /* đưa 1tr, chi 1.15tr → remaining -150_000 */ });
it("tỉ lệ thanh kẹp ở 1 khi chi vượt", () => { /* đưa 1tr, chi 3tr → spentRatio === 1 */ });
it("tỉ lệ thanh là 0 khi chưa đưa đồng nào", () => { /* handedOver 0 → spentRatio === 0 */ });
it("tháng hiện tại chưa đưa gì vẫn có thẻ, state empty", () => { /* không handover, không chi → 1 thẻ, state "empty" */ });
it("tháng hiện tại chưa đưa nhưng đã chi thì ra âm, không phải empty", () => { /* chi 500k → remaining -500_000, state "overdrawn" */ });
it("tháng khác không có lần đưa nào thì KHÔNG có thẻ dù có chi tiêu", () => { /* month "2026-11", chi 5tr → [] */ });
it("tháng khác có lần đưa thì có thẻ", () => { /* month "2026-11" + 1 handover → 1 thẻ */ });
it("người chưa từng nhận tiền thì không có thẻ", () => { /* everReceivedUserIds: [] → [] */ });
it("chỉ cộng lần đưa của đúng người", () => { /* handover cho husband không làm tăng của wife */ });
```

```ts
it("ranh giới tháng tính theo ngày, cuối tháng trước không lọt vào", () => {
  expect(vietnamMonthDateBounds("2026-12")).toEqual({ start: "2026-12-01", endExclusive: "2027-01-01" });
});
it("tháng không hợp lệ trả null", () => {
  expect(vietnamMonthDateBounds("2026-13")).toBeNull();
});
```

- [ ] **Step 2: Chạy test, xác nhận đỏ**

Run: `npx vitest run src/lib/allowance/balance.test.ts`
Expected: FAIL — không import được `buildAllowanceCards` / `vietnamMonthDateBounds`.

- [ ] **Step 3: Viết `src/lib/allowance/balance.ts`**

Hàm thuần, không import gì từ Supabase. `vietnamMonthDateBounds` theo mẫu `vietnamMonthBounds` (`src/lib/dashboard/data.ts:114`) nhưng trả ngày trần `YYYY-MM-DD` thay vì timestamptz — vì `handed_over_on` là cột `date`.

- [ ] **Step 4: Chạy test, xác nhận xanh**

Run: `npx vitest run src/lib/allowance/balance.test.ts`
Expected: PASS, không warning.

- [ ] **Step 5: Tạo tệp migration** `supabase/migrations/20261207010000_allowance_handovers.sql`

Nội dung theo mục "Bảng mới" và "RLS và đường ghi" trong spec. Ba phần:

1. `create table public.allowance_handovers` đúng như spec, kèm hai chỉ mục và chỉ mục unique cho `request_id`.
2. `alter table ... enable row level security` + **đúng một** policy select (`household_id = public.current_user_household_id()`). Không có policy insert/update/delete.
3. Hai hàm `security definer`, `set search_path = public, pg_temp`, theo khuôn `record_savings_goal_entry` (`supabase/migrations/20260803130000_savings_goals.sql`):

```sql
create or replace function public.record_allowance_handover(
  p_to_user_id uuid,
  p_entry_type text,
  p_amount numeric,
  p_handed_over_on date,
  p_note text default null,
  p_request_id uuid default null
) returns jsonb

create or replace function public.delete_allowance_handover(p_id uuid) returns jsonb
```

`record_allowance_handover` phải raise exception với các mã sau (theo đúng kiểu savings dùng `errcode` + `message`):

| Điều kiện | message |
|---|---|
| `auth.uid()` null hoặc không có household | `AUTH_REQUIRED` |
| `p_entry_type` không thuộc `('handover','return')` | `INVALID_HANDOVER_TYPE` |
| `p_amount <= 0` hoặc `> 1000000000000` | `INVALID_HANDOVER_AMOUNT` |
| `p_handed_over_on > (now() at time zone 'Asia/Ho_Chi_Minh')::date` | `HANDOVER_DATE_IN_FUTURE` |
| `p_to_user_id` không thuộc household hiện tại | `MEMBER_NOT_IN_HOUSEHOLD` |

`p_request_id` đã tồn tại trong household → **trả về dòng cũ**, không tạo dòng mới, không raise.

`delete_allowance_handover` chỉ xóa khi `created_by = auth.uid()`, nếu không thì raise `HANDOVER_NOT_OWNED`.

Cuối tệp: `revoke all on function ... from public, anon;` và `grant execute ... to authenticated;` cho cả hai hàm.

**KHÔNG chạy tệp này.** Không `supabase db push`, không `migration up`, không gọi RPC để thử. Người dùng tự chạy trong SQL Editor.

- [ ] **Step 6: Sửa tay `src/types/database.generated.ts`**

Thêm khối `allowance_handovers` vào `Tables` — giữ đúng thứ tự chữ cái sẵn có của tệp (nằm trước `budgets`). Ba khối `Row` / `Insert` / `Update`, các trường theo thứ tự chữ cái như các bảng khác: `amount`, `created_at`, `created_by`, `entry_type`, `handed_over_on`, `household_id`, `id`, `note`, `request_id`, `to_user_id`.

Thêm vào `Functions`: `record_allowance_handover` và `delete_allowance_handover`, `Returns: Json`.

- [ ] **Step 7: Kiểm tra toàn bộ**

Run: `npx tsc --noEmit && npx vitest run src/lib/allowance/`
Expected: tsc im lặng, test PASS.

---

## Task 2: Truy vấn và server action

**Files:**
- Create: `src/lib/allowance/validation.ts`
- Create: `src/lib/allowance/action-state.ts`
- Create: `src/lib/allowance/data.ts`
- Create: `src/app/(app)/allowance/actions.ts`
- Test: `src/lib/allowance/validation.test.ts`

**Interfaces:**
- Consumes: `vietnamMonthDateBounds`, `HandoverEntry`, `HandoverEntryType` (Task 1); cột `allowance_handovers` và hai RPC trong `database.generated.ts` (Task 1); `getCurrentMembership` (`src/lib/auth/session.ts`); `createServerSupabaseClient` (`src/lib/supabase/server.ts`).
- Produces:
  ```ts
  export type HandoverField = "amount" | "toUserId" | "handedOverOn" | "note";
  export type AllowanceActionState = {
    status: "idle" | "error" | "success";
    message?: string;
    fieldErrors?: Partial<Record<HandoverField, string>>;
  };
  export const initialAllowanceActionState: AllowanceActionState;

  export type HandoverInput = { toUserId: string; entryType: HandoverEntryType; amount: number; handedOverOn: string; note: string | null };
  export function validateHandoverInput(raw: Record<HandoverField | "entryType", string>):
    | { success: true; data: HandoverInput }
    | { success: false; fieldErrors: Partial<Record<HandoverField, string>> };

  export type HandoverRecord = HandoverEntry & { id: string; handedOverOn: string; note: string | null; createdBy: string };
  export async function getMonthHandovers(supabase, householdId: string, month: string): Promise<HandoverRecord[]>;
  export async function getEverReceivedUserIds(supabase, householdId: string): Promise<string[]>;

  export async function recordHandoverAction(previous: AllowanceActionState, formData: FormData): Promise<AllowanceActionState>;
  export async function deleteHandoverAction(previous: AllowanceActionState, formData: FormData): Promise<AllowanceActionState>;
  ```

**Trường trong `FormData`:**

| Action | Trường | Ghi chú |
|---|---|---|
| `recordHandoverAction` | `amount`, `toUserId`, `entryType`, `handedOverOn`, `note`, `requestId` | `requestId` **không** đi qua `validateHandoverInput` — action đọc thẳng, chuyển xuống `p_request_id`. Rỗng hoặc không phải UUID thì truyền `null`. |
| `deleteHandoverAction` | `id` | xuống `p_id` |

`action-state.ts` theo đúng khuôn `src/lib/goals/action-state.ts`. Action theo khuôn `src/app/(app)/goals/actions.ts`: lấy context từ `getCurrentMembership`, gọi RPC, map lỗi, `revalidatePath("/")`.

---

- [ ] **Step 1: Viết test thất bại** — `src/lib/allowance/validation.test.ts`

```ts
it("nhận đầu vào hợp lệ", () => { /* amount "500000" → data.amount === 500_000 */ });
it("từ chối số tiền bằng 0 hoặc âm", () => { /* fieldErrors.amount có chữ */ });
it("từ chối số tiền vượt trần", () => { /* "1000000000001" → fieldErrors.amount */ });
it("từ chối ngày trong tương lai", () => { /* fieldErrors.handedOverOn */ });
it("từ chối khi thiếu người nhận", () => { /* toUserId "" → fieldErrors.toUserId */ });
it("từ chối ghi chú quá 240 ký tự", () => { /* fieldErrors.note */ });
it("ghi chú rỗng thành null", () => { /* data.note === null */ });
it("chấp nhận entryType là return", () => { /* data.entryType === "return" */ });
it("từ chối entryType lạ", () => { /* "transfer" → lỗi */ });
```

Và một test cho Review Focus #3:

```ts
it("cho phép tự đưa cho chính mình khi nhà chỉ có một người", () => {
  // toUserId === người đang đăng nhập vẫn hợp lệ — validation không được tự chặn,
  // việc kiểm cùng household thuộc về RPC.
});
```

- [ ] **Step 2: Chạy test, xác nhận đỏ**

Run: `npx vitest run src/lib/allowance/validation.test.ts`
Expected: FAIL — `validateHandoverInput` chưa tồn tại.

- [ ] **Step 3: Viết `validation.ts` và `action-state.ts`**

Ngày "hôm nay" so theo giờ Việt Nam, dùng lại `currentVietnamMonth` làm mẫu cách lấy ngày theo `Intl.DateTimeFormat` với `timeZone: "Asia/Ho_Chi_Minh"`. Thông báo lỗi bằng tiếng Việt, xưng hô trung tính.

- [ ] **Step 4: Chạy test, xác nhận xanh**

Run: `npx vitest run src/lib/allowance/validation.test.ts`
Expected: PASS.

- [ ] **Step 5: Viết `src/lib/allowance/data.ts`**

`getMonthHandovers` dùng `vietnamMonthDateBounds` rồi `.gte("handed_over_on", start).lt("handed_over_on", endExclusive)`. `getEverReceivedUserIds` select `to_user_id` toàn thời gian của household rồi khử trùng ở TS.

- [ ] **Step 6: Viết `src/app/(app)/allowance/actions.ts`**

Thư mục này **không có `page.tsx`** — chỉ chứa server action, nên Next không sinh route.

Map lỗi RPC sang thông báo tiếng Việt, mỗi `message` ở bảng Task 1 Step 5 một câu. Lỗi không nhận ra: câu chung, và **phải nhắc khả năng migration chưa chạy** — nếu Supabase báo `relation "allowance_handovers" does not exist` thì đó là dấu hiệu người dùng chưa chạy migration; báo lên, tuyệt đối không tự chạy.

`revalidatePath("/")` sau khi ghi hoặc xóa thành công.

- [ ] **Step 7: Kiểm tra toàn bộ**

Run: `npx tsc --noEmit && npx vitest run src/lib/allowance/ && npx eslint src/lib/allowance src/app/\(app\)/allowance`
Expected: tất cả sạch.

---

## Task 3: Giao diện và nối vào trang chủ

**Files:**
- Create: `src/components/allowance/allowance-section.tsx`
- Create: `src/components/allowance/allowance-card.tsx`
- Create: `src/components/allowance/handover-form.tsx`
- Create: `src/components/allowance/handover-history.tsx`
- Modify: `src/app/(app)/page.tsx`
- Modify: `src/components/dashboard/dashboard-view.tsx`
- Test: `src/components/allowance/allowance-card.test.tsx`

**Interfaces:**
- Consumes: `AllowanceCard`, `buildAllowanceCards` (Task 1); `getMonthHandovers`, `getEverReceivedUserIds`, `recordHandoverAction`, `deleteHandoverAction`, `initialAllowanceActionState` (Task 2); `Sheet` (`src/components/ui/sheet.tsx`), `CurrencyInput` (`src/components/ui/currency-input.tsx`), `Card`, `Button`.
- Produces: `<AllowanceSection cards members month />` — dùng trong `DashboardView`.

**Thẻ** theo mục "Giao diện" của spec. Thanh ngang dài bằng `handedOver`, khúc đậm rộng `spentRatio * 100%`. Trạng thái `overdrawn`: số âm màu cảnh báo kèm dòng *"Đã tiêu quá {X} so với phần nhận tháng này — có thể là tiền dư tháng trước."* Trạng thái `empty`: số 0 mờ, thanh rỗng, dòng *"Tháng này chưa đưa đồng nào."*

**Sheet đưa tiền:** `CurrencyInput` cho số tiền, **không có bàn phím máy tính** (lý do trong spec). Mặc định "đưa cho ai" = thành viên nhận gần nhất, không có thì là thành viên còn lại, nhà một người thì là chính mình. Ngày mặc định hôm nay. `entryType` là một cặp nút chọn: *Đưa tiền* / *Trả lại*.

`request_id` sinh bằng `crypto.randomUUID()` một lần cho mỗi lần mở sheet, gửi kèm trong `FormData` — để bấm hai lần không tạo hai dòng.

---

- [ ] **Step 1: Viết test thất bại** — `src/components/allowance/allowance-card.test.tsx`

```ts
it("hiện số còn lại và hai con số phụ", () => { /* "820.000", "1.000.000", "180.000" đều có mặt */ });
it("trạng thái overdrawn mang class cảnh báo và hiện dấu trừ", () => {
  // Chốt bất biến thay cho đo màu: phần tử số chính có class chứa "text-" của tông cảnh báo,
  // và chuỗi hiển thị bắt đầu bằng "−".
});
it("trạng thái empty hiện dòng chưa đưa đồng nào", () => { /* getByText(/chưa đưa đồng nào/i) */ });
it("dòng tiền KHÔNG mang class truncate", () => {
  // Review Focus #2. jsdom không đo được tràn chữ, nên chốt bằng bất biến class —
  // đúng cách đã dùng ở PR #4 cho lỗi cắt số tiền trên mobile.
});
it("khúc thanh đậm không bao giờ rộng quá 100%", () => {
  // Review Focus #1, đọc style width của khúc đậm với card spentRatio = 1.
});
```

- [ ] **Step 2: Chạy test, xác nhận đỏ**

Run: `npx vitest run src/components/allowance/allowance-card.test.tsx`
Expected: FAIL — chưa có component.

- [ ] **Step 3: Viết `allowance-card.tsx`**

Chỉ nhận `AllowanceCard` đã tính sẵn — không tự tính gì. Tái dùng `formatMoney` sẵn có của dashboard.

- [ ] **Step 4: Chạy test, xác nhận xanh**

Run: `npx vitest run src/components/allowance/allowance-card.test.tsx`
Expected: PASS.

- [ ] **Step 5: Viết `handover-form.tsx`, `handover-history.tsx`, `allowance-section.tsx`**

`allowance-section.tsx` là `"use client"`, giữ state mở/đóng sheet và lần đưa đang xem lịch sử. Hai cái kia là con của nó.

- [ ] **Step 6: Nối vào trang chủ**

Trong `src/app/(app)/page.tsx`: chạy `getDashboardReport`, `getMonthHandovers`, `getEverReceivedUserIds`, và truy vấn `profiles` của household **song song** bằng `Promise.all` — không nối tiếp, vì phiên làm việc trước vừa tối ưu đúng điểm này. Gọi `buildAllowanceCards` rồi truyền `cards` + `members` xuống `DashboardView`.

Trong `src/components/dashboard/dashboard-view.tsx`: thêm hai prop, dựng `<AllowanceSection>` trong một `<section className="mt-4">` **ngay sau khối tóm tắt** (section mở đầu bằng `grid gap-4 xl:grid-cols-[1.35fr_0.65fr]`) và trước khối biểu đồ. Không hiện gì khi `cards` rỗng.

- [ ] **Step 7: Kiểm tra toàn bộ**

Run: `npx tsc --noEmit && npx vitest run && npx eslint src`
Expected: tsc sạch, toàn bộ test PASS (531 test cũ + test mới), eslint sạch.

- [ ] **Step 8: Dựng thử**

Run: `npx next build`
Expected: build thành công.

Không chạy `next start` để xem thẻ thật — cột `allowance_handovers` chưa tồn tại cho tới khi người dùng chạy migration. Nếu muốn xem, báo người dùng chạy migration trước.

---

## Bàn giao

Sau Task 3, báo người dùng:

1. Tệp migration cần họ chạy: `supabase/migrations/20261207010000_allowance_handovers.sql`.
2. Trước khi chạy migration, trang chủ sẽ báo lỗi "chưa có bảng" ở phần tiền đang giữ — đó là trạng thái mong đợi, không phải lỗi code.
3. **Không commit.** Người dùng tự commit sau khi review.
