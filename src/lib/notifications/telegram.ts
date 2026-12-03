// Telegram Bot API: chỉ một hàm vận chuyển, không biết gì về giao dịch.
// Chủ ý khác `configureWebPush()`: thiếu biến môi trường ở đây nghĩa là "chưa
// bật Telegram", một trạng thái bình thường, nên hàm im lặng chứ không ném.
export const TELEGRAM_TIMEOUT_MS = 5000;

const TELEGRAM_API_BASE = "https://api.telegram.org";

export async function sendTelegramMessage(text: string): Promise<void> {
  // Đọc tại thời điểm gọi, không cache ở module scope: process.env có thể được
  // nạp sau khi module này được import.
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (!token || !chatId) {
    // Cả hai trống nghĩa là chưa bật Telegram: im lặng. Nhưng đúng MỘT biến thì
    // không bao giờ là trạng thái hợp lệ — nếu cũng im lặng thì người dùng không
    // có gì để lần ra vì sao không nhận được tin.
    if (token || chatId) {
      const missing = token ? "TELEGRAM_CHAT_ID" : "TELEGRAM_BOT_TOKEN";
      console.warn(`Bỏ qua thông báo Telegram: thiếu ${missing}. Điền cả hai biến, hoặc bỏ trống cả hai để tắt.`);
    }
    return;
  }

  // AbortSignal.timeout() không đi qua globalThis.setTimeout nên fake timer
  // không điều khiển được; AbortController + setTimeout thì test đẩy được.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TELEGRAM_TIMEOUT_MS);

  try {
    const response = await fetch(`${TELEGRAM_API_BASE}/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // Không gửi parse_mode: giữ text thuần để tên danh mục chứa * _ [ không
      // bị Telegram diễn giải và trả 400.
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: controller.signal,
    });

    if (!response.ok) {
      // Log body, không log URL: token nằm trong URL, không nằm trong body. Mã
      // lỗi một mình không phân biệt được "chat not found" với "text is empty".
      // Đọc body trong try để signal 5s vẫn phủ cả lúc stream body bị treo.
      console.error(`Telegram trả về lỗi ${response.status}: ${await response.text()}`);
    } else {
      // Đọc hết body để undici trả connection về pool thay vì chờ GC.
      await response.text();
    }
  } catch (error) {
    // Nuốt mọi lỗi: thông báo hỏng không được làm hỏng giao dịch đã lưu. Không
    // thử lại — after() trên serverless bị cắt nếu chạy lâu.
    console.error("Không thể gửi thông báo Telegram:", error);
  } finally {
    clearTimeout(timer);
  }
}
