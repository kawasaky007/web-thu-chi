# Số tiền bị cắt trên mobile — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Số tiền không bao giờ bị cắt bằng dấu ba chấm trên màn hình hẹp,
và vẫn giữ đúng cỡ chữ cũ trên desktop.

**Architecture:** Chỉ đổi class Tailwind, không đổi logic hay bố cục. Hai
phần tách hẳn nhau: (a) bỏ `truncate` khỏi phần tử chứa số tiền — đây là
phần **đúng/sai**, test chốt được; (b) đổi cỡ chữ cố định sang `clamp()`
để số vừa một dòng — đây là phần **vừa mắt**, chỉ đo được trên preview.
Bỏ `truncate` một mình đã đủ để không mất chữ số (text tự xuống dòng);
`clamp()` là để nó không phải xuống dòng.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind CSS 4,
Vitest 4 + Testing Library (jsdom).

**Spec:** `docs/superpowers/specs/2026-12-04-mobile-money-truncation-design.md`

## Global Constraints

- Tailwind CSS 4, không thêm thư viện nào.
- Số tiền giữ định dạng đầy đủ `1.020.000 đ`; **không** dùng
  `formatCompactMoney`.
- Mức trên của mỗi `clamp()` phải **đúng bằng** cỡ chữ hiện tại, để
  desktop không đổi: `text-xl` = `1.25rem`, `text-sm` = `0.875rem`.
- Sàn của `clamp()` không thấp hơn `0.75rem` (12px).
- Không đổi số cột, thứ tự thẻ, hay bất kỳ bố cục nào.
- Không sửa `truncate` đang đặt trên *tên* danh mục / tên thành viên /
  tiêu đề giao dịch — ở đó `truncate` là đúng việc.
- **TUYỆT ĐỐI KHÔNG commit.** Người dùng tự review rồi tự commit.

## Review Focus

1. **Số rất lớn** — `1.000.000.000 đ` (15 ký tự) dài hơn `3.042.000 đ`
   (11 ký tự) tới 4 ký tự. Người dùng có số tỷ vẫn phải đọc được đủ, không
   bị cắt. → test ở Task 1 và Task 2.
2. **Dấu của số dư** — số dư mang dấu `+`/`-` nên dài hơn các ô khác một
   ký tự. Số dư âm là trường hợp người dùng hay gặp nhất. → đo ở Task 3.
3. **Chữ không phải tiền chạy qua cùng phần tử** — `MoneyCell` cũng in
   "ngoài bộ lọc" và "0 trong phạm vi". Bỏ `truncate` thì chúng xuống dòng
   thay vì bị cắt; ô phải vẫn đọc được. → test ở Task 1.
4. **Desktop không được đổi** — nếu mức trên của `clamp()` lệch khỏi cỡ
   cũ thì màn hình rộng bị thu nhỏ chữ, một lỗi mới do bản sửa gây ra.
   → test chốt mức trên ở Task 1 và Task 2.
5. **Ô Số khoản ở mức trần** — `1.500 / 1.500 cả tháng` là chuỗi dài nhất
   ô đó có thể mang. → test ở Task 1.

---

### Task 1: Dải CHI – THU – SỐ KHOẢN

`MoneyCell` đặt `truncate` lên dòng số tiền, và ô Số khoản đặt `truncate`
lên dòng `23 / 71 cả tháng`. Trên 375px mỗi ô chỉ còn ~85px chứa chữ nên
cả hai đều bị cắt. Ô Số khoản không phải tiền, nhưng cùng một dải, cùng
một lỗi, và `23 / 71 cả...` mất nghĩa y như số tiền — nên sửa cùng lượt.

**Files:**
- Modify: `src/components/transactions/transaction-summary-strip.tsx:47` (dòng số tiền), `:100` (dòng Số khoản)
- Test: `src/components/transactions/transaction-summary-strip.test.tsx` (thêm vào cuối describe đã có)

**Interfaces:**
- Consumes: không có.
- Produces: không có. `MoneyCell` vẫn là hàm nội bộ, không export.

- [ ] **Step 1: Viết test đỏ**

Thêm vào `describe("TransactionSummaryStrip")` đã có. `renderStrip` và
`BASE` dùng lại nguyên của file.

```tsx
it("không cắt số tiền bằng dấu ba chấm", () => {
  renderStrip();
  expect(screen.getByText("4.000.000 đ")).not.toHaveClass("truncate");
  expect(screen.getByText("10.000.000 đ")).not.toHaveClass("truncate");
});

it("không cắt số tiền cỡ tỷ", () => {
  renderStrip({ expense: 1000000000, previous: { income: 10000000, expense: 1000000000 } });
  const cell = screen.getByText("1.000.000.000 đ");
  expect(cell).toBeInTheDocument();
  expect(cell).not.toHaveClass("truncate");
});

it("không cắt chữ thay cho số trong cùng ô", () => {
  renderStrip({ incomeInScope: false, income: 0, filtered: true });
  expect(screen.getByText("ngoài bộ lọc")).not.toHaveClass("truncate");
});

it("không cắt ô Số khoản ở mức trần", () => {
  renderStrip({ scopeCount: 1500, monthCount: 1500 });
  const cell = screen.getByRole("group", { name: "Số khoản: 1500 / 1500 cả tháng" });
  expect(within(cell).getByText("1500")).toBeInTheDocument();
  expect(within(cell).getByText("1500").closest("p")).not.toHaveClass("truncate");
});

it("giữ cỡ chữ text-sm làm mức trên của clamp để desktop không đổi", () => {
  renderStrip();
  expect(screen.getByText("4.000.000 đ").className).toMatch(/clamp\([^)]*0\.875rem\s*\)/);
});
```

Lưu ý ô Số khoản in số **thô**, không qua `Intl`: dòng 101 là
`<span>{analytics.scopeCount}</span>` và `aria-label` dựng từ
`${analytics.scopeCount} / ${analytics.monthCount} cả tháng`. Nên kỳ vọng
là `1500`, không phải `1.500`. (Chuỗi `1500 / 1500 cả tháng` dài 20 ký tự
ở `text-sm` — đây đúng là ô đang bị cắt nặng nhất của dải.)

- [ ] **Step 2: Chạy để thấy nó đỏ**

Run: `pnpm vitest run src/components/transactions/transaction-summary-strip.test.tsx`
Expected: FAIL — 4 test đỏ vì phần tử đang có class `truncate`, và test
cuối đỏ vì className chưa chứa `clamp(`.

- [ ] **Step 3: Sửa `MoneyCell` và ô Số khoản**

Ở dòng số tiền (`:47`): bỏ `truncate`, đổi `text-sm` thành một `text-[clamp(...)]`
có mức trên `0.875rem` và sàn không dưới `0.75rem`. Giá trị `vw` ở giữa
để tạm, Task 3 sẽ đo và chốt.
Ở dòng Số khoản (`:100`): chỉ bỏ `truncate`, giữ `text-sm`.
Không đụng dòng delta (`:48`) — spec để lại có chủ đích.

- [ ] **Step 4: Chạy để thấy nó xanh**

Run: `pnpm vitest run src/components/transactions/transaction-summary-strip.test.tsx`
Expected: PASS, cả 5 test mới và 15 test cũ.

- [ ] **Step 5: Chứng minh test có thể đỏ**

Thêm lại `truncate` vào dòng số tiền, chạy lại, xác nhận đỏ, rồi bỏ ra.
Một test chưa từng đỏ thì chưa chứng minh được gì.

- [ ] **Step 6: Chạy cả bộ test**

Run: `pnpm test`
Expected: PASS toàn bộ. Ghi lại con số thật.

**KHÔNG commit.**

---

### Task 2: Ô Thu nhập / Chi tiêu ở Tổng quan

`MetricChip` đặt `truncate` lên dòng số tiền với `text-xl` cố định, ô chỉ
rộng ~130px trên 375px. `MetricChip` hiện là hàm nội bộ nên không test
riêng được; export nó ra, đúng khuôn `transaction-summary-strip.tsx` đã
làm với `capBannerCopy`. Làm vậy tránh phải dựng cả `DashboardReport` giả
chỉ để chạm vào một cái chip.

**Files:**
- Modify: `src/components/dashboard/dashboard-view.tsx:112-119` (export + class của `MetricChip`)
- Create: `src/components/dashboard/dashboard-view.test.tsx`

**Interfaces:**
- Consumes: không có.
- Produces: `export function MetricChip({ icon, label, value, tone }: { icon: LucideIcon; label: string; value: string; tone: "income" | "expense" })` — chữ ký giữ nguyên như hiện tại, chỉ thêm `export`.

- [ ] **Step 1: Viết test đỏ**

File mới. `MetricChip` không dùng `next/link` hay `next/navigation` nên
không cần mock gì.

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ArrowUpRight } from "lucide-react";

import { MetricChip } from "@/components/dashboard/dashboard-view";

describe("MetricChip", () => {
  it("không cắt số tiền bằng dấu ba chấm", () => {
    render(<MetricChip icon={ArrowUpRight} label="Thu nhập" value="1.020.000 đ" tone="income" />);
    expect(screen.getByText("1.020.000 đ")).not.toHaveClass("truncate");
  });

  it("không cắt số tiền cỡ tỷ", () => {
    render(<MetricChip icon={ArrowUpRight} label="Thu nhập" value="1.000.000.000 đ" tone="income" />);
    expect(screen.getByText("1.000.000.000 đ")).not.toHaveClass("truncate");
  });

  it("giữ cỡ chữ text-xl làm mức trên của clamp để desktop không đổi", () => {
    render(<MetricChip icon={ArrowUpRight} label="Chi tiêu" value="3.042.000 đ" tone="expense" />);
    expect(screen.getByText("3.042.000 đ").className).toMatch(/clamp\([^)]*1\.25rem\s*\)/);
  });
});
```

- [ ] **Step 2: Chạy để thấy nó đỏ**

Run: `pnpm vitest run src/components/dashboard/dashboard-view.test.tsx`
Expected: FAIL ngay ở import — `MetricChip` chưa được export.

- [ ] **Step 3: Export `MetricChip` và sửa class**

Thêm `export` vào khai báo `MetricChip`. Trong dòng số tiền: bỏ `truncate`,
đổi `text-xl` thành `text-[clamp(...)]` mức trên `1.25rem`, sàn không dưới
`0.75rem`. Giá trị `vw` để tạm, Task 3 chốt.

- [ ] **Step 4: Chạy để thấy nó xanh**

Run: `pnpm vitest run src/components/dashboard/dashboard-view.test.tsx`
Expected: PASS cả 3 test.

- [ ] **Step 5: Chứng minh test có thể đỏ**

Thêm lại `truncate`, chạy, xác nhận đỏ, bỏ ra.

- [ ] **Step 6: Chạy cả bộ test**

Run: `pnpm test`
Expected: PASS toàn bộ.

**KHÔNG commit.**

---

### Task 3: Đo và chốt số trên preview 375px

jsdom không có layout engine nên hai task trên chỉ chứng minh được "không
mất chữ số". Phần "vừa một dòng" — và cả lỗi tràn của số dư lớn, thứ
không có phần tử nào test được cho ra nghĩa — chỉ đo được trên trình
duyệt thật.

**Files:**
- Modify: `src/components/dashboard/dashboard-view.tsx:62` (bỏ `max-w-[18rem]`, hạ hệ số `vw`)
- Modify: giá trị `vw` trong `clamp()` của Task 1 và Task 2, nếu đo thấy chưa vừa

**Interfaces:**
- Consumes: các `clamp()` tạm từ Task 1 và Task 2.
- Produces: không có.

- [ ] **Step 1: Mở preview ở 375px**

Chạy dev server qua `preview_start`, đặt viewport `mobile` (375×812), mở
`/` và `/transactions`.

- [ ] **Step 2: Đo bằng DOM, không bằng mắt**

Với từng phần tử chứa số tiền, so `scrollWidth` với `clientWidth`:
`scrollWidth > clientWidth` nghĩa là đang tràn. Đo cả `<p>` số dư lớn.
Đây là số đo, không phải cảm nhận từ ảnh chụp.

- [ ] **Step 3: Sửa số dư lớn**

Bỏ `max-w-[18rem]` khỏi `dashboard-view.tsx:62` và hạ hệ số `vw` trong
`clamp()` hiện có (`clamp(2.15rem,9.5vw,4.5rem)`) tới mức `-3.042.000 đ`
không còn tràn. Giữ mức trên `4.5rem` để desktop không đổi.

- [ ] **Step 4: Chốt các hệ số `vw` còn lại**

Điều chỉnh `vw` của `MetricChip` và `MoneyCell` tới khi mọi phần tử tiền
có `scrollWidth <= clientWidth` ở 375px. Kiểm thêm với số cỡ tỷ nếu dữ
liệu thật không có số đủ lớn — tạm đổi giá trị trong DOM để đo rồi hoàn
nguyên.

- [ ] **Step 5: Kiểm desktop không đổi**

Đặt viewport về `desktop`, xác nhận cỡ chữ của ba chỗ bằng đúng cỡ cũ
(`1.25rem`, `0.875rem`, `4.5rem`) qua `getComputedStyle`.

- [ ] **Step 6: Chụp ảnh làm bằng chứng**

Chụp `/` và `/transactions` ở 375px, gửi cho người dùng xem.

- [ ] **Step 7: Chạy lại cả bộ test**

Run: `pnpm test`
Expected: PASS toàn bộ. Nếu đổi mức trên của `clamp()` thì test ở Task 1
và Task 2 sẽ đỏ — đó là test làm đúng việc, sửa code chứ không sửa test.

**KHÔNG commit. Báo lại cho người dùng review.**

---

## Self-review

**Spec coverage:** cả ba chỗ sửa trong spec đều có task (1, 2, 3); nguyên
tắc "không `truncate` lên tiền" được test chốt ở Task 1 và 2; yêu cầu
"desktop không đổi" có test riêng; yêu cầu "đo trên preview, không tính
nhẩm" là Task 3; dòng delta để lại có nêu rõ ở Task 1 Step 3.

**Review Focus:** mục 1 → test cỡ tỷ ở Task 1 và 2; mục 2 → Task 3
Step 3; mục 3 → test "ngoài bộ lọc" ở Task 1; mục 4 → test chốt mức trên
ở Task 1 và 2; mục 5 → test mức trần ở Task 1.

**Chỗ còn mở cho người làm:** hệ số `vw` giữa trong mỗi `clamp()` — cố ý
không chốt trong plan, vì chốt bằng số học sẽ sai.
