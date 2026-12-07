# Tiền đang giữ — tài liệu thiết kế

**Ngày:** 2026-12-07
**Trạng thái:** chờ duyệt

## Ý định và lý do

Hai vợ chồng dồn tiền chung về một người giữ. Người giữ đưa tiền ra theo đợt — tuần một ít,
hoặc thỉnh thoảng đưa thêm khi cần.

Người cầm tiền **không biết phần của riêng mình còn bao nhiêu**. Không biết tháng này đã nhận
tổng cộng bao nhiêu, đã tiêu hết bao nhiêu, còn lại bao nhiêu — nên không tự liệu được nên
tiêu thế nào cho hết tháng.

Màn hình ngân sách hiện tại **không** trả lời được câu đó, và tệ hơn là trả lời sai lệch.
Ví dụ thật: ngân sách tháng 12 cho tiền tiêu vặt là 2.000.000, chồng mới đưa 1.000.000, vợ
tiêu 180.000.

- Màn hình ngân sách nói: *đã dùng 180.000 / 2.000.000 — còn 1.820.000.*
- Trong ví vợ thực tế có: **820.000**.

Vợ nhìn con số 1,82 triệu rồi tưởng mình tiêu thoải mái được chừng ấy. Đó chính là cái bẫy.

Thứ app đang thiếu đúng một mảnh: **không chỗ nào ghi lại việc đưa tiền tay ba tay**. Có mảnh
đó thì ba con số kia tự khớp.

## Mục tiêu

1. Ghi lại mỗi lần đưa tiền cho một thành viên: bao nhiêu, cho ai, ngày nào.
2. Hiện cho **cả hai vợ chồng** cùng thấy, cho từng người đang giữ tiền:
   - **Còn lại** (số chính)
   - Đã đưa trong tháng
   - Đã chi trong tháng
3. Không làm sai lệch bất kỳ con số nào đang đúng: thu, chi, ngân sách, tiết kiệm.

## Không phải mục tiêu

- **Không** mô hình hóa "hũ chung" hay số dư tiền mặt của cả nhà. Đã cân nhắc và bỏ: người giữ
  tiền "rút ra tiêu rồi thôi, không tách" giữa tiêu cho bản thân và trả hóa đơn cho nhà, nên
  một số dư hũ chung sẽ không có ý nghĩa thật và sẽ sai âm thầm.
- **Không** gắn lần đưa tiền vào dòng ngân sách nguồn. Xem phần "Vì sao không đụng tới ngân sách".
- **Không** làm ngân sách riêng cho từng người. Ngân sách theo danh mục hiện có đã đủ: khoản
  tiền tiêu vặt vốn đã là một dòng ngân sách riêng, nên trần chi tháng đã được quản lý rồi.
- **Không** thông báo, không nhắc nhở, không realtime ở vòng này.
- **Không** cộng dồn tiền dư sang tháng sau.

## Phản mục tiêu

Những thứ khiến tính năng này coi như thất bại kể cả khi chạy đúng:

- **Thêm thao tác vào việc nhập giao dịch.** Nếu người dùng phải đánh dấu "khoản này trả bằng
  tiền riêng" mỗi lần nhập, họ sẽ quên, và một con số sai mà trông như đúng còn tệ hơn không có
  con số nào.
- **Số dư hiển thị không khớp với tiền thật trong ví.** Thà hiện số âm khó coi còn hơn kẹp về 0
  cho đẹp.
- **Đếm tiền hai lần** trong tổng thu/chi của nhà.

## Ràng buộc

- Next.js 16 App Router + Supabase, RLS theo household — theo đúng khuôn các bảng hiện có.
- **Tệp migration được viết ra nhưng TUYỆT ĐỐI không chạy vào database.** Người dùng tự chạy
  trong Supabase SQL Editor. Sau khi chạy xong mới sinh lại `src/types/database.generated.ts`.
- Giao diện ưu tiên điện thoại; tiếng Việt; tiền tệ VND không có phần thập phân.
- Test chạy trên vitest + jsdom — **không có layout engine**, nên mọi khẳng định về hình học
  phải kiểm bằng cách khác hoặc chuyển thành bất biến về class.

## Luật nghiệp vụ

Ranh giới do người dùng chốt: **tiền rời hũ chung là tiền của người nhận.**

Hệ quả, và đây là chỗ dễ hiểu nhầm nhất nên ghi rõ:

> **Mọi** khoản chi mang tên người đó đều trừ vào số đang giữ — kể cả khi khoản đó được ghi vào
> danh mục Tiền ăn hay Mua sắm, và kể cả khi nó mua đồ cho cả nhà. Không riêng danh mục tiền
> tiêu vặt.

Lý do: tiền đã ra khỏi hũ chung rồi, nên tiêu vào việc gì cũng là tiêu phần của mình. Đây là câu
trả lời trực tiếp của người dùng cho tình huống "vợ cầm tiền tuần đi chợ mua đồ ăn cho cả nhà".

Phạm vi tính là **theo tháng, không cộng dồn**. Đầu tháng mọi con số về 0.

Hệ quả cần chấp nhận: nếu sang tháng mới người đó tiêu nốt tiền dư của tháng trước, "còn lại" sẽ
ra **số âm**. Đó là phản ánh đúng của luật "về mo", không phải lỗi.

## Vì sao không đụng tới ngân sách

Tiền đưa ra lấy từ dòng ngân sách "tiền tiêu vặt". Nhưng lần **đưa tiền** không được trừ vào
ngân sách đó, vì khoản **chi** của người nhận đã trừ rồi. Trừ cả hai là đếm hai lần.

Nên lần đưa tiền không mang `category_id`. Mối liên hệ với ngân sách chỉ tồn tại trong đầu người
giữ tiền, và điều đó là đủ — ngân sách theo danh mục đã lo phần trần chi tháng.

Giá trị thật mà chi tiết "dòng ngân sách riêng" mang lại cho thiết kế: nó **loại bỏ** nhu cầu xây
cơ chế hạn mức cho tính năng này.

## Các hướng đã cân nhắc

### 1 — Coi "chuyển tiền" là một loại giao dịch mới (`type = 'transfer'`)

Dùng lại được toàn bộ form nhập, bộ lọc, báo cáo đã có.

**Bỏ.** `transactions.type` hiện chỉ có `income`/`expense`, và mọi chỗ cộng tổng đều ngầm giả
định điều đó — dashboard RPC (`where type in ('income','expense')`), ngân sách, báo cáo, trợ lý,
xuất dữ liệu. Thêm loại thứ ba nghĩa là phải sửa và nhớ loại trừ ở từng nơi. Sót một chỗ là tiền
bị đếm hai lần, và lỗi kiểu đó rất khó phát hiện bằng mắt.

### 2 — Hũ chung + hũ riêng, sổ cái đầy đủ

Mô hình hóa cả số dư tiền chung: nạp vào, chuyển ra, chi trực tiếp.

**Bỏ.** Người giữ tiền không tách bạch chi cho bản thân và chi cho nhà, nên số dư hũ chung không
có nghĩa thật. Nó cũng đòi một số dư ban đầu và kỷ luật ghi chép mà người dùng nói thẳng là không
có. Một con số sai âm thầm còn tệ hơn không có.

### 3 — Bảng riêng ghi các lần đưa tiền ✅ **chọn**

Một bảng mới, không đụng gì vào bảng giao dịch. "Đã chi" đọc từ dữ liệu giao dịch sẵn có.

Đây cũng là lối mà codebase đã chọn khi gặp đúng bài toán này với quỹ tiết kiệm — dòng đầu
migration `20260803130000_savings_goals.sql` viết thẳng: *"Savings are earmarked assets, not
expenses. Keep a separate immutable ledger so dashboard income/expense remains accurate."*

Đi cùng một lối thì ít rủi ro hơn, và hoàn toàn không chạm vào đường tính thu/chi đang chạy đúng.

## Thiết kế

### Bảng mới

```sql
create table public.allowance_handovers (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  to_user_id uuid not null references public.profiles(id) on delete restrict,
  created_by uuid not null references public.profiles(id) on delete restrict,
  entry_type text not null default 'handover' check (entry_type in ('handover', 'return')),
  amount numeric not null check (amount > 0 and amount <= 1000000000000),
  note text,
  handed_over_on date not null,
  request_id uuid,
  created_at timestamptz not null default now(),
  constraint allowance_handovers_note_check check (note is null or char_length(note) <= 240)
);

create unique index allowance_handovers_request_idx
on public.allowance_handovers (household_id, request_id)
where request_id is not null;
```

Giới hạn `amount` và độ dài `note` lấy đúng theo `savings_goal_entries` để nhất quán.

**`entry_type`** mang hai chiều: `handover` là đưa tiền, `return` là trả lại hoặc lấy bớt. Đưa
cộng, trả lại trừ. Cột này có **ngay từ đầu** dù ban đầu ít dùng: migration phải chạy tay trong
SQL Editor, nên nới schema về sau tốn thêm một lần chạy tay cộng một lần sửa
`database.generated.ts`. Rẻ hơn hẳn nếu làm luôn. Xóa một dòng ghi nhầm khác với ghi nhận một
lần trả tiền có thật — cái sau là lịch sử, không được làm mất.

**`request_id`** chống bấm nút hai lần, theo đúng cách `20260803132000_idempotent_savings_entries.sql`
đã làm cho quỹ tiết kiệm.

Chỉ mục: `(household_id, handed_over_on desc, created_at desc, id desc)` cho truy vấn theo tháng,
và `(to_user_id, handed_over_on desc)` cho lịch sử của một người.

### RLS và đường ghi

Theo đúng khuôn `savings_goal_entries`, và cần đọc kỹ khuôn đó: bảng ấy **chỉ có duy nhất một
policy select**. Mọi thao tác ghi đi qua RPC `record_savings_goal_entry` (`security definer`), và
chính hàm đó mới chứa phần kiểm.

Làm y như vậy:

- **select**: mọi thành viên trong household. Đây là cốt lõi của tính năng — cả hai phải cùng thấy.
- **Không có policy insert/update/delete.** Ghi qua RPC `record_allowance_handover`, xóa qua RPC
  `delete_allowance_handover`.

RPC ghi phải kiểm, giống hàm của savings:

- số tiền trong khoảng cho phép;
- `handed_over_on` **không được ở tương lai** theo giờ Việt Nam;
- `to_user_id` cùng household với người gọi;
- `request_id` trùng thì trả về dòng cũ, không tạo dòng mới.

Xóa: chỉ `created_by` xóa được dòng mình ghi.

**Cả hai vợ chồng đều ghi được lần đưa tiền** — người đưa ghi "đã đưa", hoặc người nhận tự ghi
"đã nhận". Không phân vai. Đây là lựa chọn của người dùng, không phải mặc định kỹ thuật.

### Cách tính

Cho một tháng và một thành viên:

```
đã đưa  = tổng handover − tổng return, to_user_id = người đó, handed_over_on trong tháng
đã chi  = tổng transactions.amount, user_id = người đó, type = 'expense', trong tháng
còn lại = đã đưa − đã chi
```

Hai thứ **không** nằm trong "đã chi", đã cân nhắc rồi loại:

- **Nạp quỹ tiết kiệm.** Nằm ở `savings_goal_entries`, cố tình không phải chi tiêu. Nếu người nhận
  lấy tiền tuần nạp vào quỹ thì ví rỗng mà "còn lại" vẫn cao. Chấp nhận lệch này: quỹ là sổ riêng,
  kéo nó vào đây là phá vỡ ranh giới mà codebase đã cố ý dựng.
- **Không loại trừ giao dịch định kỳ tự sinh.** `materialize_due_recurring_transactions` sinh ra
  khoản chi mang tên người lập quy tắc; nếu người nhận tiền có quy tắc định kỳ thì thẻ sẽ âm oan
  mỗi đầu tháng. Người dùng xác nhận **nhà không có quy tắc định kỳ nào đứng tên người nhận**, nên
  không xây cơ chế loại trừ. Nếu sau này có, đây là chỗ phải sửa trước tiên — và sẽ tốn một truy
  vấn qua `recurring_occurrences`, vì bảng giao dịch không đánh dấu khoản nào do định kỳ sinh ra.

**"Đã chi" đã có sẵn.** `get_dashboard_report` trả về `member_totals` — tổng theo từng thành viên,
từng loại, cho đúng khoảng tháng đang xem (`supabase/migrations/20260803090000_dashboard_report_rpc.sql:60`),
và đã được đưa tới client qua `DashboardReport.memberTotals`.

Nên **phía đọc không cần RPC nào cả**. Chỉ một truy vấn select các lần đưa tiền trong khoảng
tháng, rồi cộng theo người ở phía TypeScript. Quy mô một gia đình là vài dòng mỗi tháng. (Phía
ghi thì vẫn có RPC, vì nó cần `security definer` để kiểm — xem mục trên.)

Phép cộng và phép trừ đặt trong một hàm thuần, tách khỏi tầng truy vấn, để test thẳng.

### Giao diện

**Vị trí:** trên trang chủ (dashboard). Đây là màn hình cả hai cùng nhìn, mà mục đích của tính
năng là để cả hai cùng thấy.

**Thẻ** (người dùng đã chọn kiểu này sau khi xem ba bản nháp):

```
┌─────────────────────────────────┐
│ (V) Tiền đang giữ · Vợ    TH 12 │
│                                 │
│ CÒN LẠI                         │
│ 820.000 ₫                       │
│ ███▌──────────────────────────  │
│ ĐÃ ĐƯA            ĐÃ CHI        │
│ 1.000.000         180.000       │
│                                 │
│ [     Đưa thêm tiền     ]       │
└─────────────────────────────────┘
```

- Thanh ngang dài đúng bằng **đã đưa**, chia hai khúc: đã chi (đậm) và còn lại (nhạt).
- Số âm hiện **đúng là số âm**, màu cảnh báo, kèm một dòng giải thích ngắn
  ("Đã tiêu quá X so với phần nhận tháng này — có thể là tiền dư tháng trước"). Không kẹp về 0.
- Chưa đưa đồng nào và cũng chưa chi gì: hiện 0 mờ, thanh rỗng, một dòng "Tháng này chưa đưa
  đồng nào".

**Hiện thẻ ở tháng nào — và cho ai.** Dashboard không chỉ xem tháng hiện tại: `MonthPicker` đi tới
bất kỳ tháng nào, cả quá khứ lẫn tương lai, không chặn biên. Nếu thẻ hiện ở mọi tháng thì mở một
tháng trước khi có tính năng sẽ ra `đã đưa 0 − toàn bộ chi tháng đó` = âm vài triệu, kèm dòng giải
thích "có thể là tiền dư tháng trước" hoàn toàn sai ngữ cảnh.

Luật:

| Tháng đang xem | Có lần đưa nào trong tháng? | Hiện gì |
|---|---|---|
| bất kỳ | có | thẻ đầy đủ (âm thì hiện âm) |
| tháng hiện tại | không | thẻ trạng thái rỗng, có nút — để còn đường tạo lần đưa đầu tiên |
| tháng khác | không | **không hiện thẻ** |

Trong tháng hiện tại, nếu chưa đưa gì mà đã có chi thì "còn lại" ra âm — đúng ý đồ, vì đó là tiêu
nốt tiền dư tháng trước, đúng tình huống dòng giải thích nói tới.

**Cho ai:** mỗi thành viên từng được đưa tiền ít nhất một lần được một thẻ. Người chưa từng nhận
thì không có thẻ — tránh để người giữ tiền nhìn một thẻ rỗng vô nghĩa của chính mình.

**Khi cả nhà chưa ai từng nhận:** một ô trống gọn kèm nút, để còn đường tạo lần đưa đầu tiên.

**Form đưa tiền:** sheet, dùng lại `Sheet` và `CurrencyInput`.

**Không có bàn phím máy tính.** `CalculatorPad` đang là component private nằm trong
`src/components/transactions/transaction-form.tsx`, dính chặt vào state cục bộ của form đó. Tách
ra dùng chung nghĩa là sửa đúng tệp vừa được vá trong PR #5 đang mở. Không đáng. Trang quỹ tiết
kiệm và định kỳ cũng chỉ dùng `CurrencyInput`, nên vẫn nhất quán.
Trường: số tiền, đưa cho ai, ngày (mặc định hôm nay), ghi chú (tùy chọn).

**Mặc định cho "đưa cho ai"**: thành viên đã từng nhận tiền gần đây nhất. Vì cả hai vợ chồng đều
ghi được, mặc định "thành viên còn lại" sẽ sai một nửa số lần — đúng cho chồng ghi, sai cho vợ tự
ghi. Mặc định theo người từng nhận thì đúng cho cả hai, vì trong nhà chỉ một người nhận tiền.
Lần đưa đầu tiên chưa có lịch sử: mặc định là thành viên còn lại.

**Lịch sử:** chạm vào thẻ mở danh sách các lần đưa trong tháng, mỗi dòng xóa được bởi người đã ghi.

## Những gì để người code tự quyết

- Tên component, cách chia tệp, chỗ đặt trong `src/lib/`.
- Cách cuộn/bố trí danh sách lịch sử.
- Màu chính xác cho khúc thanh và trạng thái âm, miễn trùng hệ màu đang dùng.
- Có tách `allowance` thành thư mục riêng trong `src/lib/` hay không.

## Kiểm thử

Hàm tính là trọng tâm — nó thuần, nên test được đầy đủ:

- đã đưa − đã chi ra đúng số còn lại
- ranh giới tháng: khoản đưa ngày cuối tháng trước không lọt vào tháng này
- về mo: đầu tháng mọi số về 0 dù tháng trước còn dư
- số âm khi chi vượt phần đã đưa
- chỉ tính `type = 'expense'`, khoản thu nhập mang tên người đó không làm tăng số đang giữ
- thành viên chưa từng nhận thì không sinh thẻ

Về giao diện, **jsdom không đo được layout**, nên không test được độ dài thanh ngang. Thay vào đó
chốt bất biến: tỉ lệ khúc đã chi được tính đúng (test hàm, không test DOM), và thẻ ở trạng thái
âm mang class cảnh báo.

## Rủi ro và điều chưa chắc

- **Số âm đầu tháng sẽ xảy ra thường xuyên** nếu tháng nào cũng còn dư. Nếu dùng vài tháng thấy
  phiền, hướng xử lý tiếp theo là cho cộng dồn — nhưng người dùng đã chọn "về mo", nên không
  đoán trước.
- **"Đã chi" phụ thuộc vào việc ghi giao dịch đúng tên người.** Nếu một người ghi hộ người kia mà
  để nhầm tên, số sẽ lệch. Đây là rủi ro sẵn có của app, tính năng này chỉ làm nó dễ thấy hơn.
- **Hai người cùng ghi một lần đưa tiền** sẽ thành hai dòng, và số "đã đưa" bị gấp đôi. Không có
  cơ chế chống trùng ở vòng này — danh sách lịch sử trong tháng là chỗ để họ tự nhìn ra và xóa.
  Nếu dùng vài tuần thấy xảy ra thật thì mới tính tới cảnh báo trùng.
