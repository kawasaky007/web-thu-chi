# Thông báo giao dịch mới qua Telegram

**Ngày:** 2026-12-03
**Quy mô:** thay đổi nhỏ — không migration, không bảng mới, không giao diện.

## Vì sao

Web push không nhảy trên máy của chủ dự án. Hệ thống thông báo đã có và vẫn
đúng về mặt logic, nhưng kênh giao hàng thì im lặng với đúng một người — và đó
là người cần nó nhất. Telegram là **kênh thay thế cho riêng người đó**, không
phải một tính năng mới cho cả household.

Hệ quả của việc hiểu đúng chữ "cho riêng một người": không cần bảng liên kết
user ↔ chat, không cần luồng `/start` với mã xác thực, không cần nút trong giao
diện. `chat_id` nằm trong biến môi trường. Đây là lý do việc này nhỏ.

Lưu ý thuật ngữ: Telegram có sản phẩm tên *Gateway API* nhưng nó dùng để gửi mã
xác thực, không phải thông báo. Thứ dùng ở đây là **Bot API** — miễn phí.

## Mục tiêu

- Mỗi giao dịch mới trong household sinh ra một tin nhắn Telegram tới chủ dự án.
- Gửi hỏng không bao giờ ảnh hưởng tới giao dịch đã lưu.
- Thiếu cấu hình Telegram không được làm hỏng push đang chạy, và ngược lại.

## Không làm

- **Không** đụng tới push hiện có. Push vẫn chạy nguyên như cũ cho các thành viên khác.
- **Không** sửa việc 2 đường tạo giao dịch hiện không gửi push (xem bảng dưới).
  Việc đó có thật và nên làm, nhưng là đợt khác.
- **Không** báo khi **sửa** hoặc **xoá** giao dịch. Hiện tại hai hành động này
  cũng không gửi push; giữ nguyên.
- **Không** báo khi nhập từ file backup.
- **Không** làm luồng liên kết Telegram cho thành viên khác.

## Không được để xảy ra

- Một giao dịch lưu thất bại, hoặc người dùng thấy lỗi, vì Telegram hỏng.
- Bot token lọt vào bundle client.
- Một lần bấm nút sinh ra hàng chục tin nhắn liên tiếp.

## Ràng buộc

- Không migration SQL trong đợt này.
- Cấu hình bằng biến môi trường, không có giao diện.
- Bot token là bí mật: **không** đặt tiền tố `NEXT_PUBLIC_`.
- Dữ liệu tài chính của gia đình sẽ nằm trên máy chủ Telegram. Chủ dự án đã
  chọn như vậy khi chọn Telegram; ghi ở đây để không ai coi đó là chuyện tình cờ.

## Phạm vi: đường nào báo

App có 3 đường tạo giao dịch. Số liệu dưới đây đã kiểm trực tiếp trong code,
không suy đoán:

| Đường | Ở đâu | Push hiện tại | Telegram |
|---|---|---|---|
| Form thêm giao dịch | `transactions/actions.ts:33` `.insert()` | ✅ | ✅ |
| Giao dịch định kỳ | RPC `materialize_due_recurring_transactions`, do người dùng bấm nút | ❌ | ✅ gộp một tin |
| Nhập từ file backup | `backup/actions.ts:101` `.upsert()` | ❌ | ❌ |

Quét hoá đơn không phải đường thứ tư: nó điền vào form rồi đi qua đường 1.
Trợ lý AI **không** tạo giao dịch, chỉ đọc.

Nguyên tắc phân loại: Telegram báo **tiền vừa được tiêu**, không báo **dữ liệu
vừa được nhập**. Nhập file là chuyện thứ hai nên không báo.

Giao dịch định kỳ gộp thành một tin vì một lần bấm sinh tối đa 48 kỳ
(`p_max_occurrences: 48`); báo lẻ là 48 tin nhắn liên tiếp.

**Bất đối xứng đã biết và chấp nhận:** sau đợt này Telegram phủ cả đường định kỳ
còn push thì không, nên chủ dự án nhận được nhiều hơn các thành viên khác. Đây
là hệ quả của việc không mở rộng phạm vi sang sửa push, không phải sơ suất.

## Cách làm

Hai hướng đã cân nhắc:

1. **Hàm song song** — thêm `sendTelegramNotification()` đứng cạnh
   `sendTransactionPushNotifications()`; mỗi chỗ gọi gọi hai hàm. Ít code hơn
   một file. Nhưng số chỗ gọi × số kênh tăng theo cấp nhân, và sót một chỗ là
   chuyện sớm muộn — đúng kiểu lỗi đã xảy ra với push ở đường định kỳ.
2. **Một lớp gom** ← **chọn hướng này**. `notifyNewTransaction()` bọc cả hai
   kênh; chỗ gọi chỉ biết một hàm. Đắt hơn một file. Đổi lại, việc sửa push cho
   đường định kỳ — gần như chắc chắn sẽ tới — trở thành sửa một chỗ thay vì hai.

Đây là **quyết định của người viết spec**, không phải thứ chủ dự án đã chọn:
toàn bộ trao đổi diễn ra bằng kết quả mong muốn, không bằng cách làm.

### Hình dạng

```
src/lib/notifications/telegram.ts     gửi một tin qua Bot API
src/lib/notifications/notify.ts       notifyNewTransaction(): gom push + telegram
```

- `notifyNewTransaction()` chạy hai kênh bằng `Promise.allSettled`, **không**
  phải `Promise.all`: một kênh hỏng hoặc thiếu cấu hình không được kéo kênh kia
  xuống. Mỗi lỗi ghi `console.error` riêng rồi nuốt.
- Hàm Telegram **trả về mà không làm gì** khi thiếu `TELEGRAM_BOT_TOKEN` hoặc
  `TELEGRAM_CHAT_ID`. Nó **không** ném lỗi. Khác có chủ đích với
  `configureWebPush()`, vốn ném khi thiếu biến môi trường: ở đây thiếu cấu hình
  nghĩa là "chủ dự án chưa bật Telegram", một trạng thái bình thường, không
  phải sự cố.
- Gọi trong `after()` ở cả hai chỗ, giống cách push đang làm.

### Biến môi trường

| Tên | Bắt buộc | Ý nghĩa |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | để bật | Token từ @BotFather. Bí mật. |
| `TELEGRAM_CHAT_ID` | để bật | Chat nhận tin. |
| `TELEGRAM_OWNER_EMAIL` | không | Nếu đặt, **bỏ qua** giao dịch do chính người này tạo. |

Về biến thứ ba: push hiện chỉ gửi cho **thành viên khác**, không gửi cho người
vừa nhập. Chủ dự án thì nói "ai có giao dịch mới" — nghĩa đen là gồm cả chính
mình. Hai thứ đó mâu thuẫn nhau, nên mặc định làm theo lời chủ dự án (gửi tất),
và để sẵn một biến để tắt nếu thấy ồn. Đây là quyết định của người viết spec;
nếu sai thì sửa bằng cách điền một biến môi trường, không phải sửa code.

### Nội dung tin nhắn

Dùng lại `formatTransactionNotificationText()` đang có, để Telegram và push
không bao giờ nói khác nhau về cùng một giao dịch:

```
Có giao dịch mới
Minh Thư đã thêm khoản chi 25.000 đ · Cafe
```

Định kỳ dùng câu riêng, nêu số kỳ — không liệt kê từng khoản:

```
Minh Thư vừa ghi 5 giao dịch định kỳ.
```

Không kèm link: app chưa có biến URL gốc, và thêm một biến môi trường nữa chỉ để
có một đường dẫn là không đáng. Quyết định của người viết spec.

### Chỗ cần sửa ngoài hai file mới

- `transactions/actions.ts` — đổi lời gọi push thành `notifyNewTransaction()`.
- `recurring/actions.ts` — thêm lời gọi sau khi RPC trả `generatedCount > 0`.
  Context ở đây **chưa có `actorName`** (chỉ `transactions/actions.ts:159` dựng
  nó qua `resolveProfileName`); cần lấy tên người thực hiện ở đây, dùng lại
  `resolveProfileName` thay vì viết cách thứ hai.
- `.env.example` — thêm ba biến, kèm một dòng nói rõ token là bí mật.

## Để lại cho người làm

- Dùng `fetch` thẳng tới Bot API hay một thư viện: tự quyết. Chỉ gửi một tin
  nhắn text thì `fetch` đã đủ và không thêm dependency.
- Có đặt timeout cho lời gọi Telegram hay không, và bao lâu.
- Cách test: hàm Telegram phải test được mà không chạm mạng thật.
- Có escape ký tự đặc biệt cho `parse_mode` hay gửi text thuần. Gửi text thuần
  thì không phải escape gì — nếu chọn Markdown thì phải xử lý tên danh mục có
  ký tự đặc biệt.

## Rủi ro

- **Chưa ai chạy thử Bot API trong dự án này.** Toàn bộ phần gửi sẽ được test
  bằng mock, nên test chỉ chứng minh ta *gọi đúng thứ ta định gọi*. Cần một lần
  gửi thật trước khi coi là xong — giống bài học của đợt trước với PostgREST.
- `after()` trên môi trường serverless có thể bị cắt nếu chạy quá lâu. Một lời
  gọi HTTP thì không sao, nhưng đó là lý do không nên nhét thêm việc vào đó.
