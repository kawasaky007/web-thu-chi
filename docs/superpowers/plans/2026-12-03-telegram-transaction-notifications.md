# Thông báo giao dịch qua Telegram — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mỗi giao dịch mới trong household gửi một tin nhắn Telegram tới chủ dự án, vì web push không nhảy trên máy của người đó.

**Architecture:** Một lớp thông báo mới (`notify.ts`) đứng trước hai kênh — web push đang có và Telegram Bot API mới — chạy chúng bằng `Promise.allSettled` để một kênh hỏng không kéo kênh kia xuống. Chỗ gọi chỉ biết tên sự kiện (`notifyNewTransaction`, `notifyRecurringMaterialized`), không biết có mấy kênh. Cấu hình bằng biến môi trường; không bảng mới, không migration, không giao diện.

**Tech Stack:** Next.js 16 App Router (server actions, `after()`), TypeScript, Vitest 4, Telegram Bot API qua `fetch` (không thêm dependency).

**Spec:** `docs/superpowers/specs/2026-12-03-telegram-transaction-notifications-design.md`

## Global Constraints

- **KHÔNG commit gì.** Người dùng tự review rồi commit. Không `git add`, không `git commit`, không `git push`.
- **KHÔNG** chạy `git checkout`, `git stash`, `git restore`, `git clean`, `git reset` — cây làm việc có thể chứa thay đổi chưa commit.
- **KHÔNG** chạy `pnpm install`, **KHÔNG** đặt `CI=true`, **KHÔNG** đặt `confirmModulesPurge=false` — cả ba làm pnpm xoá `node_modules` của người dùng.
- Gate chạy bằng `pnpm --config.verify-deps-before-run=false check` (cấu hình `store-dir` trong `.pnpmrc` trỏ vào thư mục đã bị dọn, `pnpm check` trần sẽ abort).
- **KHÔNG** tạo hay sửa file nào trong `supabase/migrations/`. Đợt này không có SQL.
- Bot token là bí mật: tên biến **không** được có tiền tố `NEXT_PUBLIC_`.
- Thiếu cấu hình Telegram → hàm **trả về im lặng**, không ném lỗi. Khác có chủ đích với `configureWebPush()`.
- Dùng `Promise.allSettled`, không bao giờ `Promise.all`, khi chạy nhiều kênh.
- **Không** đụng tới `sendTransactionPushNotifications()`; push giữ nguyên hành vi.
- **Không** thông báo khi sửa giao dịch, xoá giao dịch, hoặc nhập từ file backup.
- Toàn bộ câu chữ hiển thị cho người dùng nằm trong `src/lib/notifications/format.ts`.
- Tin nhắn gửi dạng **text thuần**, không `parse_mode` — để tên danh mục chứa `*`, `_`, `[` không phải escape.

## Review Focus

- **Cấu hình một nửa** (`TELEGRAM_BOT_TOKEN` có, `TELEGRAM_CHAT_ID` thiếu, hoặc ngược lại) → bỏ qua im lặng, không crash. *Test ở Task 1.*
- **Telegram trả về non-2xx** (token sai, chat không tồn tại, 429) → nuốt lỗi, log một lần, không bao giờ ném vào `after()`. *Test ở Task 1.*
- **`fetch` treo** → phải có timeout, nếu không `after()` giữ invocation sống vô ích trên serverless. *Test ở Task 1.*
- **Tên danh mục / ghi chú có emoji hoặc ký tự đặc biệt** → tin nhắn phải nguyên vẹn, không vỡ request. *Test ở Task 1.*
- **Email so sánh lệch hoa thường hoặc dư khoảng trắng** → vẫn phải nhận ra là cùng một người. *Test ở Task 2.*

---

### Task 1: Vận chuyển Telegram

**Files:**
- Create: `src/lib/notifications/telegram.ts`
- Create: `src/lib/notifications/telegram.test.ts`

**Interfaces:**
- Consumes: không có gì từ task khác.
- Produces:

```ts
export async function sendTelegramMessage(text: string): Promise<void>;
export const TELEGRAM_TIMEOUT_MS = 5000;
```

Hàm **không bao giờ ném**. Đọc `process.env.TELEGRAM_BOT_TOKEN` và
`process.env.TELEGRAM_CHAT_ID` tại thời điểm gọi (không cache ở module scope —
test cần đổi biến giữa các ca).

- [ ] **Step 1: Viết test fail**

Trong `telegram.test.ts`, stub `globalThis.fetch` bằng `vi.fn()`, dùng
`vi.stubEnv` cho biến môi trường, `vi.unstubAllEnvs()` ở `afterEach`.

```ts
it("không gọi fetch khi thiếu cả hai biến môi trường", ...)
it("không gọi fetch khi chỉ có token mà thiếu chat id", ...)
it("không gọi fetch khi chỉ có chat id mà thiếu token", ...)
it("không gọi fetch khi biến môi trường chỉ chứa khoảng trắng", ...)
it("POST tới đúng endpoint của Bot API với chat_id và text", ...)
  // URL chứa token; body JSON có chat_id và text; KHÔNG có parse_mode
it("giữ nguyên text có emoji và ký tự đặc biệt", ...)
  // "Ăn uống 🍜 *50%* _giảm_" đi tới body không bị đổi
it("không ném khi Telegram trả 400", ...)
it("không ném khi Telegram trả 429", ...)
it("không ném khi fetch bị reject", ...)
it("huỷ request khi quá TELEGRAM_TIMEOUT_MS", ...)
  // fetch nhận signal; dùng vi.useFakeTimers để đẩy thời gian
```

- [ ] **Step 2: Chạy để chắc chắn fail**

Run: `pnpm --config.verify-deps-before-run=false vitest run src/lib/notifications/telegram.test.ts`
Expected: FAIL — không resolve được `./telegram`.

- [ ] **Step 3: Implement `sendTelegramMessage(text: string): Promise<void>`**

Endpoint: `https://api.telegram.org/bot<token>/sendMessage`, POST, body JSON
`{ chat_id, text }`. Timeout bằng `AbortSignal.timeout(TELEGRAM_TIMEOUT_MS)`.
Mọi lỗi (non-2xx, reject, abort) → `console.error` rồi return; không ném.

- [ ] **Step 4: Chạy lại cho pass**

Run: lệnh ở Step 2. Expected: PASS.

- [ ] **Step 5: Chạy gate, BÁO CÁO, KHÔNG commit**

Run: `pnpm --config.verify-deps-before-run=false check`

---

### Task 2: Lớp thông báo và câu chữ

**Files:**
- Create: `src/lib/notifications/notify.ts`
- Create: `src/lib/notifications/notify.test.ts`
- Modify: `src/lib/notifications/format.ts` (thêm một hàm; giữ nguyên hàm đang có)
- Modify: `src/lib/notifications/format.test.ts`

**Interfaces:**
- Consumes: `sendTelegramMessage(text: string): Promise<void>` từ Task 1;
  `sendTransactionPushNotifications(supabase, { title, body, url })` đã có trong
  `src/lib/notifications/push.ts`; `formatTransactionNotificationText(actorName,
  type, amount, categoryName): { title, body }` đã có trong `format.ts`.
- Produces:

```ts
// format.ts
export function formatRecurringNotificationText(actorName: string, generatedCount: number): string;

// notify.ts
export type NotifyActor = { name: string; email: string | null };

export async function notifyNewTransaction(
  supabase: SupabaseClient<Database>,
  input: { actor: NotifyActor; type: "income" | "expense"; amount: number; categoryName: string },
): Promise<void>;

export async function notifyRecurringMaterialized(
  input: { actor: NotifyActor; generatedCount: number },
): Promise<void>;
```

Hai hàm sự kiện riêng thay vì một hàm nhận cờ chọn kênh: spec quy định đường
định kỳ **không** gửi push, và một tham số `channels` sẽ đẩy quyết định đó ra
chỗ gọi. Cả hai hàm **không bao giờ ném**.

- [ ] **Step 1: Viết test fail**

`format.test.ts` — thêm:

```ts
it("câu định kỳ nêu tên người và số kỳ", () => {
  expect(formatRecurringNotificationText("Minh Thư", 5)).toBe("Minh Thư vừa ghi 5 giao dịch định kỳ.");
});
it("câu định kỳ dùng được với 1 kỳ", () => {
  expect(formatRecurringNotificationText("Bạn", 1)).toBe("Bạn vừa ghi 1 giao dịch định kỳ.");
});
```

`notify.test.ts` — `vi.mock` cả `./telegram` và `./push`:

```ts
it("notifyNewTransaction gửi cả push lẫn telegram", ...)
it("telegram nhận title và body nối bằng xuống dòng", ...)
  // "Có giao dịch mới\nMinh Thư đã thêm khoản chi 25.000 đ · Cafe"
it("push hỏng không chặn telegram", ...)        // push reject → telegram vẫn được gọi
it("telegram hỏng không chặn push", ...)        // telegram reject → push vẫn được gọi
it("không ném khi cả hai kênh đều hỏng", ...)
it("bỏ qua telegram khi actor trùng TELEGRAM_OWNER_EMAIL", ...)  // push VẪN gửi
it("so email bỏ qua hoa thường và khoảng trắng thừa", ...)
  // actor.email = " HoangAn@Example.com ", TELEGRAM_OWNER_EMAIL = "hoangan@example.com" → bỏ qua.
  // Chỉ trim + lowercase. KHÔNG chuẩn hoá dấu chấm hay phần +tag: "hoang.an@..." là email khác.
it("không bỏ qua khi TELEGRAM_OWNER_EMAIL không được đặt", ...)
it("không bỏ qua khi actor.email là null", ...)
it("notifyRecurringMaterialized chỉ gửi telegram, không gửi push", ...)
it("notifyRecurringMaterialized không gửi gì khi generatedCount là 0", ...)
it("48 kỳ vẫn chỉ là MỘT tin nhắn", ...)
  // expect(sendTelegramMessage).toHaveBeenCalledTimes(1) với generatedCount = 48.
  // Đây là anti-goal của spec ("một lần bấm nút sinh ra hàng chục tin nhắn"), nên
  // phải có assertion đếm số lần gọi, không suy ra từ ca "không gửi push".
```

- [ ] **Step 2: Chạy để chắc chắn fail**

Run: `pnpm --config.verify-deps-before-run=false vitest run src/lib/notifications/notify.test.ts src/lib/notifications/format.test.ts`
Expected: FAIL — không resolve được `./notify`; `formatRecurringNotificationText` chưa tồn tại.

- [ ] **Step 3: Implement `formatRecurringNotificationText` trong `format.ts`**

- [ ] **Step 4: Implement `notifyNewTransaction` và `notifyRecurringMaterialized` trong `notify.ts`**

So email: `trim().toLowerCase()` cả hai vế. Chạy kênh bằng `Promise.allSettled`;
mỗi phần tử `rejected` ghi `console.error` riêng với tên kênh.

- [ ] **Step 5: Chạy lại cho pass**

Run: lệnh ở Step 2. Expected: PASS.

- [ ] **Step 6: Chạy gate, BÁO CÁO, KHÔNG commit**

---

### Task 3: Nối vào hai chỗ gọi

**Files:**
- Modify: `src/app/(app)/transactions/actions.ts` (khối `after()` ở dòng ~49-68, và `getTransactionContext()` ở ~152)
- Modify: `src/app/(app)/recurring/actions.ts` (`materializeRecurringTransactionsAction` ~156, và `getRecurringContext()` ~197)
- Modify: `.env.example`
- Test: `src/app/(app)/transactions/actions.test.ts` nếu đã có; nếu chưa thì **không** dựng mới — xem Step 1.

**Interfaces:**
- Consumes: `notifyNewTransaction`, `notifyRecurringMaterialized`, `NotifyActor` từ Task 2.
- Produces: không có gì cho task sau.

- [ ] **Step 1: Kiểm tra có test cho server action chưa**

Run: `ls "src/app/(app)/transactions/actions.test.ts" "src/app/(app)/recurring/actions.test.ts" 2>&1`

Nếu **chưa có**: không dựng khung test server action trong task này — dựng nó cần
mock Supabase, `next/cache` và `after()`, lớn hơn cả phần việc đang làm. Thay vào
đó ghi rõ trong báo cáo rằng hai chỗ gọi chỉ được xác minh bằng `pnpm check` và
bằng một lần chạy thật. Nếu **đã có**: thêm ca "server action gọi
`notifyNewTransaction` đúng một lần với đúng actor" vào file đang có.

- [ ] **Step 2: Thêm `actorEmail` vào hai context**

`getTransactionContext()` đã có `membership.email`; thêm `actorEmail: membership.email`.
`getRecurringContext()` chưa có cả `actorName` lẫn email; thêm cả hai, dùng lại
`resolveProfileName(membership.profile, membership.metadataFullName || membership.email.split("@")[0])`
y như `transactions/actions.ts:159` — không viết cách dựng tên thứ hai.

- [ ] **Step 3: Đổi chỗ gọi trong `transactions/actions.ts`**

Khối `after()` hiện tự gọi `formatTransactionNotificationText` rồi
`sendTransactionPushNotifications`. Thay bằng một lời gọi `notifyNewTransaction`;
việc dựng câu chữ giờ nằm trong `notify.ts`. Giữ nguyên `after()`, giữ nguyên
`try/catch` bao ngoài.

- [ ] **Step 4: Thêm chỗ gọi trong `recurring/actions.ts`**

Sau khi RPC trả về và `report.generatedCount > 0`, gọi
`notifyRecurringMaterialized` trong `after()`, theo đúng khuôn `after()` của
`transactions/actions.ts`. Không chặn giá trị trả về của action.

- [ ] **Step 5: Thêm ba biến vào `.env.example`**

Kèm một dòng chú thích nói rõ token là bí mật và `TELEGRAM_OWNER_EMAIL` là tuỳ chọn:

```
# Telegram (tuỳ chọn) — tạo bot bằng @BotFather. TELEGRAM_BOT_TOKEN là bí mật,
# không bao giờ đặt tiền tố NEXT_PUBLIC_. Bỏ trống cả hai để tắt Telegram.
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=
# Đặt email của bạn để KHÔNG nhận thông báo về giao dịch do chính bạn tạo.
TELEGRAM_OWNER_EMAIL=
```

- [ ] **Step 6: Chạy gate, BÁO CÁO, KHÔNG commit**

Run: `pnpm --config.verify-deps-before-run=false check`
Expected: PASS toàn bộ.

---

## Sau khi xong — việc người dùng phải tự làm

Test dùng mock nên chỉ chứng minh ta **gọi đúng thứ ta định gọi**, không chứng
minh Telegram hiểu nó. Cần một lần gửi thật:

1. Tạo bot bằng `@BotFather`, lấy token.
2. Nhắn cho bot một câu bất kỳ, rồi lấy `chat_id` từ
   `https://api.telegram.org/bot<token>/getUpdates`.
3. Điền `TELEGRAM_BOT_TOKEN` và `TELEGRAM_CHAT_ID` vào `.env.local`.
4. Thêm một giao dịch → phải nhận được tin nhắn.
5. Bấm ghi giao dịch định kỳ → phải nhận được **một** tin, không phải nhiều tin.
6. Xoá token đi, thêm một giao dịch nữa → phải lưu bình thường, không lỗi.
