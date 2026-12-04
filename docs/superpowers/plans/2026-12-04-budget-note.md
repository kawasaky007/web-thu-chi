# Ghi chú ngân sách theo tháng — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mỗi ngân sách (household + danh mục + tháng + năm) có một ghi chú tự do, nhập trong dialog ngân sách và hiện luôn trên dòng ngân sách.

**Architecture:** Thêm cột `note text` nullable vào `public.budgets`. Ghi chú đi qua đúng đường sẵn có của màn hình: form → `upsertBudgetAction` → bảng `budgets` → `getBudgetPageData` → `BudgetView.note` → `BudgetRow`. Validation thuần nằm trong `src/lib/budgets/validation.ts`. Không sửa `clone_budget_month` (nó liệt kê cột rõ ràng nên tự không copy ghi chú — đúng ngữ nghĩa theo tháng).

**Tech Stack:** Next.js 16.2.12 App Router, React 19.2.4, TypeScript, Supabase (`@supabase/ssr`), Vitest 4 + Testing Library, Tailwind CSS 4.

**Spec:** `docs/superpowers/specs/2026-12-04-budget-note-design.md`

## Global Constraints

- **KHÔNG commit gì.** Người dùng tự commit sau khi review. Bỏ qua mọi bước commit mà skill thực thi gợi ý.
- **KHÔNG chạy migration lên database.** Chỉ tạo file trong `supabase/migrations/`. Người dùng tự chạy.
- `src/types/database.generated.ts` **sửa tay**, không chạy `supabase gen types`.
- Giới hạn ghi chú: **240 ký tự**. Câu lỗi đúng chữ: `"Ghi chú tối đa 240 ký tự."`
- Ghi chú rỗng hoặc chỉ khoảng trắng lưu thành `null`.
- Chữ thuần, không markdown. Khoảng trắng liên tiếp (kể cả xuống dòng) gộp thành một dấu cách — giống `normalizeTransactionNote`.
- Làm trên **nhánh mới cắt từ `master`**, không làm trên `feat/telegram-notifications`.
- Không sửa `clone_budget_month`, không sửa RLS policy của `budgets`.
- Lệnh kiểm tra toàn bộ: `pnpm test`. KHÔNG chạy `pnpm install`.

## Review Focus

1. **Xoá hết chữ trong ghi chú đã có** → phải lưu `null` (ghi đè), không giữ ghi chú cũ. Nhánh update dễ bỏ sót nếu chỉ ghi khi có chữ. → test ở Task 2.
2. **Ghi chú 241 ký tự** → trả lỗi field `note`, không gọi Supabase, không mất số tiền người dùng đã nhập. → test ở Task 1 + Task 2.
3. **Ghi chú chỉ gồm khoảng trắng** → lưu `null`, và dòng ngân sách không hiện dòng chữ trống. → test chuẩn hoá ở Task 1; chốt render ở Task 3 Step 4 (guard cả `null` và `""`).
4. **Đặt ngân sách lần đầu cho danh mục chưa có** (nhánh insert) → ghi chú phải được lưu ngay lần đầu, không chỉ ở nhánh update. → test ở Task 2.
5. **Ghi chú đúng 240 ký tự trên dòng ngân sách** → vẫn hiện đủ, không che số tiền hay nút bấm. → không test tự động được; kiểm tra bằng mắt ở Task 3 Step 7.

---

### Task 1: Migration, kiểu dữ liệu, và validation ghi chú

**Files:**
- Create: `supabase/migrations/20261204010000_budget_note.sql`
- Modify: `src/types/database.generated.ts` (khối `budgets` ở dòng 42-95: thêm `note` vào cả `Row`, `Insert`, `Update`)
- Modify: `src/lib/budgets/validation.ts`
- Modify: `src/lib/budgets/action-state.ts`
- Test: `src/lib/budgets/data.test.ts`

**Interfaces:**
- Consumes: không có (task đầu).
- Produces:
  - `BUDGET_NOTE_MAX_LENGTH = 240` (const, từ `@/lib/budgets/validation`)
  - `parseBudgetNote(value: string): { note: string | null } | null` — `null` nghĩa là **không hợp lệ** (quá dài); `{ note: null }` nghĩa là hợp lệ và rỗng.
  - `BudgetActionState.fieldErrors` thêm khoá `note`.
  - Cột DB: `public.budgets.note` kiểu `text`, nullable.

- [ ] **Step 1: Viết test đỏ** — thêm vào `describe("budget data", ...)` trong `src/lib/budgets/data.test.ts`:

```ts
it("chuẩn hoá ghi chú ngân sách và chặn ghi chú quá dài", () => {
  expect(parseBudgetNote("  Tháng này tăng vì Tết  ")).toEqual({ note: "Tháng này tăng vì Tết" });
  expect(parseBudgetNote("")).toEqual({ note: null });
  expect(parseBudgetNote("   \t\n ")).toEqual({ note: null });
  expect(parseBudgetNote("Về quê\nđổ xăng  hai  lần")).toEqual({ note: "Về quê đổ xăng hai lần" });
  expect(parseBudgetNote("a".repeat(BUDGET_NOTE_MAX_LENGTH))).toEqual({ note: "a".repeat(240) });
  expect(parseBudgetNote("a".repeat(BUDGET_NOTE_MAX_LENGTH + 1))).toBeNull();
});
```

Thêm `BUDGET_NOTE_MAX_LENGTH, parseBudgetNote` vào import sẵn có từ `@/lib/budgets/validation`.

- [ ] **Step 2: Chạy test, xác nhận đỏ**

Run: `pnpm vitest run src/lib/budgets/data.test.ts`
Expected: FAIL — `parseBudgetNote is not a function` (hoặc lỗi import/type).

- [ ] **Step 3: Viết `parseBudgetNote` và `BUDGET_NOTE_MAX_LENGTH` trong `src/lib/budgets/validation.ts`**

Chuẩn hoá bằng `trim()` rồi `replace(/\s+/g, " ")`, rỗng trả `{ note: null }`, dài hơn giới hạn trả `null`.

KHÔNG sửa union `BudgetField` trong cùng file: nó được export nhưng không chỗ nào trong `src/` dùng, thêm vào chỉ là rác. Union khoá thật sự có tác dụng nằm ở `BudgetActionState.fieldErrors` (Step 4).

- [ ] **Step 4: Thêm `note` vào `BudgetActionState.fieldErrors`** trong `src/lib/budgets/action-state.ts` (union khoá hiện là `"categoryId" | "amount" | "month" | "orderedIds"`).

- [ ] **Step 5: Chạy test, xác nhận xanh**

Run: `pnpm vitest run src/lib/budgets/data.test.ts`
Expected: PASS, mọi test trong file đều xanh.

- [ ] **Step 6: Tạo file migration** `supabase/migrations/20261204010000_budget_note.sql`:

```sql
alter table public.budgets add column if not exists note text;

comment on column public.budgets.note is
  'Ghi chú tự do cho ngân sách của riêng tháng đó. clone_budget_month không copy cột này.';
```

**KHÔNG chạy file này.** Không gọi `supabase db push`, `supabase migration up`, hay bất kỳ lệnh nào tác động lên database.

- [ ] **Step 7: Sửa tay `src/types/database.generated.ts`** — trong khối `budgets`, thêm `note: string | null` vào `Row`, và `note?: string | null` vào `Insert` và `Update`, giữ đúng thứ tự chữ cái sẵn có của file (giữa `month` và `updated_at`).

- [ ] **Step 8: Kiểm tra kiểu và toàn bộ test**

Run: `pnpm typecheck && pnpm test`
Expected: typecheck sạch, toàn bộ bộ test xanh.

---

### Task 2: Server action lưu ghi chú, data layer đọc ghi chú

**Files:**
- Modify: `src/app/(app)/budgets/actions.ts` (`upsertBudgetAction`, dòng 16-98)
- Modify: `src/lib/budgets/data.ts` (`BudgetView`, và câu `select` của `budgets` trong `getBudgetPageData`)
- Test: `src/app/(app)/budgets/actions.test.ts` (tạo mới)

**Interfaces:**
- Consumes: `BUDGET_NOTE_MAX_LENGTH`, `parseBudgetNote` (Task 1); `BudgetActionState.fieldErrors.note` (Task 1); cột `budgets.note` trong `database.generated.ts` (Task 1).
- Produces: `BudgetView.note: string | null` — Task 3 đọc field này để hiện trên dòng ngân sách. Form field name là `"note"`.

- [ ] **Step 1: Viết test đỏ** — tạo `src/app/(app)/budgets/actions.test.ts`. Dựng mock theo đúng nếp của `src/app/(app)/transactions/actions.test.ts`: `vi.mock("next/cache", ...)`, `vi.mock("@/lib/auth/session", ...)`, `vi.mock("@/lib/supabase/server", ...)`, cùng một helper `createChain` (copy từ file đó rồi **thêm `order` và `limit`** vào chain, vì nhánh insert của budget gọi `.order(...).limit(1).maybeSingle()`), và một helper `makeFormData`.

Bốn test, mỗi test một hành vi:

```ts
it("lưu ghi chú khi cập nhật ngân sách đã có", async () => {
  // chain: categories -> budgets(select existing) -> budgets(update)
  // formData: { categoryId: "cat-1", month: "2026-12", amount: "1200000", note: "  Tháng này tăng vì Tết  " }
  expect(result.status).toBe("success");
  expect(updateQuery.update).toHaveBeenCalledWith(expect.objectContaining({ note: "Tháng này tăng vì Tết" }));
});

it("xoá hết chữ trong ghi chú thì ghi null, không giữ ghi chú cũ", async () => {
  // cùng chain update, formData.note = "   "
  expect(updateQuery.update).toHaveBeenCalledWith(expect.objectContaining({ note: null }));
});

it("lưu ghi chú ngay ở lần đặt ngân sách đầu tiên", async () => {
  // chain: categories -> budgets(select existing -> data: null) -> budgets(order/limit display_order) -> budgets(insert)
  expect(insertQuery.insert).toHaveBeenCalledWith(expect.objectContaining({ note: "Mới đặt lần đầu" }));
});

it("ghi chú quá 240 ký tự thì trả lỗi field và không gọi Supabase", async () => {
  const result = await upsertBudgetAction(initialBudgetActionState, makeFormData({
    categoryId: "cat-1", month: "2026-12", amount: "1200000", note: "a".repeat(241),
  }));
  expect(result.status).toBe("error");
  expect(result.fieldErrors?.note).toBe("Ghi chú tối đa 240 ký tự.");
  expect(createClient).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Chạy test, xác nhận đỏ**

Run: `pnpm vitest run "src/app/(app)/budgets/actions.test.ts"`
Expected: FAIL — `update`/`insert` được gọi không có khoá `note`; test cuối không có `fieldErrors.note`.

- [ ] **Step 3: Sửa `upsertBudgetAction` trong `src/app/(app)/budgets/actions.ts`**

Đọc `note` bằng `readBudgetFormString(formData, "note")`, đưa qua `parseBudgetNote`, gộp lỗi vào **đúng khối early-return sẵn có** (cùng chỗ đang trả `fieldErrors` cho `categoryId`/`month`/`amount`) để một lần submit báo hết mọi lỗi. Ghi `note` vào **cả** `.update({...})` và `.insert({...})`.

- [ ] **Step 4: Chạy test, xác nhận xanh**

Run: `pnpm vitest run "src/app/(app)/budgets/actions.test.ts"`
Expected: PASS, 4/4.

- [ ] **Step 5: Thêm `note` vào data layer** `src/lib/budgets/data.ts`

Thêm `note: string | null` vào type `BudgetView`; thêm `note` vào câu `.select("id, category_id, amount, display_order")` của bảng `budgets`; trong hàm map trả `note: budget?.note ?? null` (danh mục chưa có ngân sách → `null`).

- [ ] **Step 6: Kiểm tra kiểu và toàn bộ test**

Run: `pnpm typecheck && pnpm test`
Expected: typecheck báo lỗi **duy nhất** ở fixture `data` trong `src/components/budgets/budgets-manager.test.tsx` (thiếu `note`) — Task 3 sửa. Nếu có lỗi kiểu ở chỗ khác, dừng và xử lý.

---

### Task 3: Ô nhập ghi chú trong dialog và dòng ghi chú trên row

**Files:**
- Modify: `src/components/budgets/budgets-manager.tsx` (`BudgetForm` dòng 376, `BudgetRow` dòng ~310-370)
- Test: `src/components/budgets/budgets-manager.test.tsx`

**Interfaces:**
- Consumes: `BudgetView.note: string | null` (Task 2); `BudgetActionState.fieldErrors.note` (Task 1); form field name `"note"`; `BUDGET_NOTE_MAX_LENGTH` (Task 1).
- Produces: không có task sau.

- [ ] **Step 1: Sửa fixture và viết test đỏ** trong `src/components/budgets/budgets-manager.test.tsx`

Thêm `note` vào cả ba phần tử của fixture `data.budgets`: `"Tháng này tăng vì Tết"` cho `budget-food`, `null` cho `budget-transport`, `null` cho dòng `id: null`.

Thêm `describe("BudgetsManager ghi chú", ...)` với ba test:

```ts
it("hiện ghi chú trên dòng ngân sách có ghi chú", () => {
  renderManager();
  const rows = within(screen.getByRole("list", { name: "Ngân sách đã thiết lập" })).getAllByRole("listitem");
  expect(rows[0]).toHaveTextContent("Tháng này tăng vì Tết");
});

it("không hiện gì thêm trên dòng ngân sách không có ghi chú", () => {
  renderManager();
  const rows = within(screen.getByRole("list", { name: "Ngân sách đã thiết lập" })).getAllByRole("listitem");
  expect(rows[1]).not.toHaveTextContent("Tháng này tăng vì Tết");
  expect(within(rows[1]).queryByTestId("budget-note")).not.toBeInTheDocument();
});

it("mở form sửa thì ô ghi chú có sẵn ghi chú cũ và giới hạn 240 ký tự", () => {
  renderManager();
  fireEvent.click(screen.getByRole("button", { name: "Sửa ngân sách Ăn uống" }));
  const textarea = screen.getByLabelText("Ghi chú");
  expect(textarea).toHaveValue("Tháng này tăng vì Tết");
  expect(textarea).toHaveAttribute("maxlength", "240");
});
```

- [ ] **Step 2: Chạy test, xác nhận đỏ**

Run: `pnpm vitest run src/components/budgets/budgets-manager.test.tsx`
Expected: FAIL — không tìm thấy chữ ghi chú trên row, không tìm thấy label "Ghi chú".

- [ ] **Step 3: Thêm ô ghi chú vào `BudgetForm`**

`<textarea name="note" maxLength={BUDGET_NOTE_MAX_LENGTH}>` nằm **dưới ô "Giới hạn ngân sách (đồng)"**, bọc trong `<label>` có `<span>Ghi chú</span>` và dùng đúng chuỗi class của textarea ghi chú trong `src/components/transactions/transaction-form.tsx:333` cho khớp giao diện. State khởi tạo từ `budget?.note ?? ""`. Hiện `state.fieldErrors?.note` bên dưới theo đúng nếp các field khác (`<p className="-mt-2 text-xs font-semibold text-expense">`).

- [ ] **Step 4: Thêm dòng ghi chú vào `BudgetRow`**

Chỉ render khi `budget.note` khác null/rỗng. Vị trí: **sau khối "đã chi / còn lại", trước hàng nút**. Chữ mờ theo tông sẵn có của row, cho phép xuống dòng (không `truncate`, không clamp). Gắn `data-testid="budget-note"` để test bắt được sự vắng mặt.

- [ ] **Step 5: Chạy test, xác nhận xanh**

Run: `pnpm vitest run src/components/budgets/budgets-manager.test.tsx`
Expected: PASS, mọi test trong file đều xanh.

- [ ] **Step 6: Kiểm tra toàn bộ**

Run: `pnpm lint && pnpm typecheck && pnpm test`
Expected: cả ba sạch.

- [ ] **Step 7: Kiểm tra bằng mắt trên dev server**

Dựng preview, mở `/budgets`, kiểm tra: dòng ngân sách có ghi chú hiện đúng chỗ; ghi chú dài 240 ký tự không che số tiền và nút bấm; mở dialog sửa thấy ghi chú cũ. Chụp lại ảnh cho người dùng.

Lưu ý: cột `note` chỉ tồn tại sau khi **người dùng tự chạy** migration. Nếu Supabase trả lỗi `column budgets.note does not exist`, đó là dấu hiệu migration chưa chạy — báo người dùng, đừng tự chạy.
