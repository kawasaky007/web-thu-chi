import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Database } from "@/types/database";

import { notifyNewTransaction, notifyRecurringMaterialized } from "./notify";
import { sendTransactionPushNotifications } from "./push";
import { sendTelegramMessage } from "./telegram";

vi.mock("./telegram", () => ({ sendTelegramMessage: vi.fn() }));
vi.mock("./push", () => ({ sendTransactionPushNotifications: vi.fn() }));

const pushMock = vi.mocked(sendTransactionPushNotifications);
const telegramMock = vi.mocked(sendTelegramMessage);

// push đã được mock nên client không bị dùng tới; chỉ cần một vật thế chỗ.
const supabase = {} as SupabaseClient<Database>;

const ACTOR = { name: "Minh Thư", email: "minhthu@example.com" };

function transactionInput(overrides: Partial<Parameters<typeof notifyNewTransaction>[1]> = {}) {
  return {
    actor: ACTOR,
    type: "expense" as const,
    amount: 25000,
    categoryName: "Cafe",
    ...overrides,
  };
}

describe("notifyNewTransaction", () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    pushMock.mockResolvedValue(undefined);
    telegramMock.mockResolvedValue(undefined);
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it("gửi cả push lẫn telegram", async () => {
    await notifyNewTransaction(supabase, transactionInput());
    expect(pushMock).toHaveBeenCalledTimes(1);
    expect(telegramMock).toHaveBeenCalledTimes(1);
  });

  it("push nhận title, body và url", async () => {
    await notifyNewTransaction(supabase, transactionInput());
    expect(pushMock).toHaveBeenCalledWith(supabase, {
      title: "Có giao dịch mới",
      body: "Minh Thư đã thêm khoản chi 25.000 đ · Cafe",
      url: "/transactions",
    });
  });

  it("telegram nhận title và body nối bằng xuống dòng", async () => {
    await notifyNewTransaction(supabase, transactionInput());
    expect(telegramMock).toHaveBeenCalledWith("Có giao dịch mới\nMinh Thư đã thêm khoản chi 25.000 đ · Cafe");
  });

  it("push hỏng không chặn telegram", async () => {
    pushMock.mockRejectedValueOnce(new Error("VAPID chưa cấu hình"));
    await notifyNewTransaction(supabase, transactionInput());
    expect(telegramMock).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalled();
  });

  it("telegram hỏng không chặn push", async () => {
    telegramMock.mockRejectedValueOnce(new Error("mạng hỏng"));
    await notifyNewTransaction(supabase, transactionInput());
    expect(pushMock).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalled();
  });

  it("không ném khi cả hai kênh đều hỏng", async () => {
    pushMock.mockRejectedValueOnce(new Error("push hỏng"));
    telegramMock.mockRejectedValueOnce(new Error("telegram hỏng"));
    await expect(notifyNewTransaction(supabase, transactionInput())).resolves.toBeUndefined();
    // Mỗi kênh một dòng log riêng để biết kênh nào hỏng.
    expect(errorSpy).toHaveBeenCalledTimes(2);
  });

  it("bỏ qua telegram khi actor trùng TELEGRAM_OWNER_EMAIL", async () => {
    // Chủ dự án vừa tự tay thêm giao dịch nên không cần nhắc lại; push vẫn chạy
    // vì push đi tới các thành viên KHÁC.
    vi.stubEnv("TELEGRAM_OWNER_EMAIL", ACTOR.email);
    await notifyNewTransaction(supabase, transactionInput());
    expect(telegramMock).not.toHaveBeenCalled();
    expect(pushMock).toHaveBeenCalledTimes(1);
  });

  it("so email bỏ qua hoa thường và khoảng trắng thừa", async () => {
    vi.stubEnv("TELEGRAM_OWNER_EMAIL", "hoangan@example.com");
    await notifyNewTransaction(supabase, transactionInput({
      actor: { name: "Hoàng Ân", email: " HoangAn@Example.com " },
    }));
    expect(telegramMock).not.toHaveBeenCalled();
  });

  it("không chuẩn hoá dấu chấm: hoang.an là email khác", async () => {
    // Gộp dấu chấm là quy ước riêng của Gmail, không phải chuẩn email; áp dụng
    // chung sẽ im lặng bỏ thông báo của một người khác.
    vi.stubEnv("TELEGRAM_OWNER_EMAIL", "hoangan@example.com");
    await notifyNewTransaction(supabase, transactionInput({
      actor: { name: "Hoàng Ân", email: "hoang.an@example.com" },
    }));
    expect(telegramMock).toHaveBeenCalledTimes(1);
  });

  it("không bỏ qua khi TELEGRAM_OWNER_EMAIL không được đặt", async () => {
    vi.stubEnv("TELEGRAM_OWNER_EMAIL", "");
    await notifyNewTransaction(supabase, transactionInput());
    expect(telegramMock).toHaveBeenCalledTimes(1);
  });

  it("không bỏ qua khi actor.email là null", async () => {
    vi.stubEnv("TELEGRAM_OWNER_EMAIL", "hoangan@example.com");
    await notifyNewTransaction(supabase, transactionInput({
      actor: { name: "Khách", email: null },
    }));
    expect(telegramMock).toHaveBeenCalledTimes(1);
  });
});

describe("notifyRecurringMaterialized", () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    pushMock.mockResolvedValue(undefined);
    telegramMock.mockResolvedValue(undefined);
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it("chỉ gửi telegram, không gửi push", async () => {
    await notifyRecurringMaterialized({ actor: ACTOR, generatedCount: 3 });
    expect(telegramMock).toHaveBeenCalledWith("Minh Thư vừa ghi 3 giao dịch định kỳ.");
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("không gửi gì khi generatedCount là 0", async () => {
    await notifyRecurringMaterialized({ actor: ACTOR, generatedCount: 0 });
    expect(telegramMock).not.toHaveBeenCalled();
  });

  it("48 kỳ vẫn chỉ là MỘT tin nhắn", async () => {
    // Anti-goal của spec: một lần bấm nút không được sinh ra hàng chục tin nhắn.
    await notifyRecurringMaterialized({ actor: ACTOR, generatedCount: 48 });
    expect(telegramMock).toHaveBeenCalledTimes(1);
  });

  it("bỏ qua telegram khi actor trùng TELEGRAM_OWNER_EMAIL", async () => {
    // Quy tắc nói về người thực hiện, không về loại sự kiện, nên nó áp cho cả
    // đường định kỳ: chủ dự án vừa tự bấm nút thì không cần nhắc lại.
    vi.stubEnv("TELEGRAM_OWNER_EMAIL", ACTOR.email);
    await notifyRecurringMaterialized({ actor: ACTOR, generatedCount: 3 });
    expect(telegramMock).not.toHaveBeenCalled();
  });

  it("không ném khi telegram hỏng", async () => {
    telegramMock.mockRejectedValueOnce(new Error("mạng hỏng"));
    await expect(notifyRecurringMaterialized({ actor: ACTOR, generatedCount: 3 })).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalled();
  });
});
