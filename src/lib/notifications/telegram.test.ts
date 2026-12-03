import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sendTelegramMessage, TELEGRAM_TIMEOUT_MS } from "./telegram";

const TOKEN = "123456:AAHtestTokenValue";
const CHAT_ID = "987654321";

function okResponse() {
  return { ok: true, status: 200, text: async () => '{"ok":true}' } as unknown as Response;
}

function errorResponse(status: number) {
  return { ok: false, status, text: async () => `{"ok":false,"error_code":${status}}` } as unknown as Response;
}

function configure({ token = TOKEN, chatId = CHAT_ID } = {}) {
  vi.stubEnv("TELEGRAM_BOT_TOKEN", token);
  vi.stubEnv("TELEGRAM_CHAT_ID", chatId);
}

function lastRequestBody(fetchMock: ReturnType<typeof vi.fn>) {
  return JSON.parse(fetchMock.mock.calls.at(-1)![1].body as string);
}

describe("sendTelegramMessage", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    fetchMock = vi.fn(async () => okResponse());
    vi.stubGlobal("fetch", fetchMock);
    // Hàm nuốt lỗi bằng console.error; nếu không chặn thì output của bộ test đầy
    // lỗi giả và ta không còn phân biệt được lỗi thật.
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe("chưa cấu hình thì không gửi", () => {
    it("không gọi fetch khi thiếu cả hai biến môi trường", async () => {
      configure({ token: "", chatId: "" });
      await sendTelegramMessage("xin chào");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("không gọi fetch khi chỉ có token mà thiếu chat id", async () => {
      configure({ chatId: "" });
      await sendTelegramMessage("xin chào");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("không gọi fetch khi chỉ có chat id mà thiếu token", async () => {
      configure({ token: "" });
      await sendTelegramMessage("xin chào");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("không gọi fetch khi biến môi trường chỉ chứa khoảng trắng", async () => {
      configure({ token: "   ", chatId: "\t\n " });
      await sendTelegramMessage("xin chào");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("cảnh báo khi chỉ đặt token mà quên chat id", async () => {
      // Trạng thái dễ xảy ra nhất: dán token vào .env.local rồi định lấy chat_id
      // sau và quên. Im lặng hoàn toàn thì không có gì để lần ra.
      configure({ chatId: "" });
      await sendTelegramMessage("xin chào");
      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(String(warnSpy.mock.calls[0][0])).toContain("TELEGRAM_CHAT_ID");
    });

    it("cảnh báo khi chỉ đặt chat id mà quên token", async () => {
      configure({ token: "" });
      await sendTelegramMessage("xin chào");
      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(String(warnSpy.mock.calls[0][0])).toContain("TELEGRAM_BOT_TOKEN");
    });

    it("không cảnh báo khi cả hai đều trống — đó là 'chưa bật', không phải lỗi cấu hình", async () => {
      configure({ token: "", chatId: "" });
      await sendTelegramMessage("xin chào");
      expect(warnSpy).not.toHaveBeenCalled();
    });

    it("thiếu cấu hình không phải lỗi nên không log", async () => {
      // Khác có chủ đích với configureWebPush(), vốn ném khi thiếu biến môi trường:
      // ở đây "chưa điền token" nghĩa là "chưa bật Telegram", một trạng thái bình thường.
      configure({ token: "", chatId: "" });
      await sendTelegramMessage("xin chào");
      expect(errorSpy).not.toHaveBeenCalled();
    });
  });

  describe("gửi", () => {
    it("POST tới đúng endpoint của Bot API với chat_id và text", async () => {
      configure();
      await sendTelegramMessage("Có giao dịch mới");

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`);
      expect(init.method).toBe("POST");
      expect(init.headers["Content-Type"]).toBe("application/json");
      expect(lastRequestBody(fetchMock)).toEqual({ chat_id: CHAT_ID, text: "Có giao dịch mới" });
    });

    it("không gửi parse_mode", async () => {
      // Text thuần là lý do tên danh mục chứa * _ [ không phải escape. Gửi kèm
      // parse_mode sẽ làm Telegram diễn giải chúng và có thể trả 400.
      configure();
      await sendTelegramMessage("Ăn uống *50%*");
      expect(lastRequestBody(fetchMock)).not.toHaveProperty("parse_mode");
    });

    it("giữ nguyên text có emoji và ký tự đặc biệt", async () => {
      configure();
      const text = 'Ăn uống 🍜 *50%* _giảm_ [a](b) `x` \\ " \n xuống dòng';
      await sendTelegramMessage(text);
      expect(lastRequestBody(fetchMock).text).toBe(text);
    });

    it("truyền một AbortSignal cho fetch", async () => {
      configure();
      await sendTelegramMessage("xin chào");
      expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
    });
  });

  describe("hỏng thì nuốt, không bao giờ ném", () => {
    it("không ném khi Telegram trả 400", async () => {
      configure();
      fetchMock.mockResolvedValueOnce(errorResponse(400));
      await expect(sendTelegramMessage("xin chào")).resolves.toBeUndefined();
      expect(errorSpy).toHaveBeenCalled();
    });

    it("log kèm description của Telegram, không chỉ mã lỗi", async () => {
      // "400" một mình không phân biệt được "chat not found" với "message text
      // is empty". Body an toàn để log: token nằm trong URL, không nằm trong body.
      configure();
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 400,
        text: async () => '{"ok":false,"error_code":400,"description":"Bad Request: chat not found"}',
      } as unknown as Response);

      await sendTelegramMessage("xin chào");

      expect(String(errorSpy.mock.calls[0][0])).toContain("chat not found");
    });

    it("không ném khi Telegram trả 429", async () => {
      configure();
      fetchMock.mockResolvedValueOnce(errorResponse(429));
      await expect(sendTelegramMessage("xin chào")).resolves.toBeUndefined();
      expect(errorSpy).toHaveBeenCalled();
    });

    it("không ném khi fetch bị reject", async () => {
      configure();
      fetchMock.mockRejectedValueOnce(new Error("ECONNRESET"));
      await expect(sendTelegramMessage("xin chào")).resolves.toBeUndefined();
      expect(errorSpy).toHaveBeenCalled();
    });

    it("không gọi lại khi hỏng", async () => {
      // after() trên serverless bị cắt nếu chạy lâu; thử lại vòng lặp là cách
      // nhanh nhất để một tin nhắn hỏng kéo theo cả invocation.
      configure();
      fetchMock.mockRejectedValueOnce(new Error("ECONNRESET"));
      await sendTelegramMessage("xin chào");
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe("timeout", () => {
    it("TELEGRAM_TIMEOUT_MS là 5000", () => {
      expect(TELEGRAM_TIMEOUT_MS).toBe(5000);
    });

    it("huỷ request khi quá TELEGRAM_TIMEOUT_MS", async () => {
      configure();
      vi.useFakeTimers();
      // fetch chỉ kết thúc khi signal báo abort — đúng như fetch thật xử sự.
      fetchMock.mockImplementationOnce((_url: string, init: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener("abort", () => reject(new Error("The operation was aborted")));
        }));

      let settled = false;
      const pending = sendTelegramMessage("xin chào").then(() => { settled = true; });

      // Ngay trước mốc: chưa được huỷ. Không có khẳng định này thì test vẫn xanh
      // khi hằng số bị đổi thành 50ms, hoặc khi timeout bị xoá hẳn.
      await vi.advanceTimersByTimeAsync(TELEGRAM_TIMEOUT_MS - 1);
      expect(settled).toBe(false);
      expect(errorSpy).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(2);
      await pending;
      expect(settled).toBe(true);
      expect(errorSpy).toHaveBeenCalled();
    });

    it("không để timer treo khi fetch xong sớm", async () => {
      // Một timer chưa clear giữ event loop sống thêm 5 giây sau khi việc đã xong.
      configure();
      vi.useFakeTimers();
      const clearSpy = vi.spyOn(globalThis, "clearTimeout");
      await sendTelegramMessage("xin chào");
      expect(clearSpy).toHaveBeenCalled();
    });
  });
});
