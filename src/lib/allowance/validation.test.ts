import { describe, expect, it } from "vitest";

import { validateHandoverInput } from "./validation";

const TODAY = "2026-12-07";

function raw(overrides: Partial<Record<string, string>> = {}) {
  return {
    amount: "500.000 đ",
    toUserId: "wife",
    entryType: "handover",
    handedOverOn: "2026-12-07",
    note: "",
    ...overrides,
  } as Parameters<typeof validateHandoverInput>[0];
}

const run = (overrides: Partial<Record<string, string>> = {}, today = TODAY) =>
  validateHandoverInput(raw(overrides), today);

describe("validateHandoverInput", () => {
  it("nhận đầu vào hợp lệ", () => {
    const result = run();

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toEqual({
      toUserId: "wife",
      entryType: "handover",
      amount: 500_000,
      handedOverOn: "2026-12-07",
      note: null,
    });
  });

  it("đọc được số tiền đã định dạng từ CurrencyInput", () => {
    // CurrencyInput gửi lên chuỗi kiểu "1.250.000 đ", không phải số trần.
    const result = run({ amount: "1.250.000 đ" });

    expect(result.success && result.data.amount).toBe(1_250_000);
  });

  it("từ chối số tiền bằng 0", () => {
    const result = run({ amount: "0 đ" });

    expect(result.success).toBe(false);
    expect(result.success === false && result.fieldErrors.amount).toBeTruthy();
  });

  it("từ chối số tiền vượt trần", () => {
    const result = run({ amount: "1000000000001" });

    expect(result.success === false && result.fieldErrors.amount).toBeTruthy();
  });

  it("từ chối ngày trong tương lai", () => {
    const result = run({ handedOverOn: "2026-12-08" });

    expect(result.success === false && result.fieldErrors.handedOverOn).toBeTruthy();
  });

  it("chấp nhận đúng ngày hôm nay", () => {
    expect(run({ handedOverOn: TODAY }).success).toBe(true);
  });

  it("từ chối ngày không đọc được", () => {
    const result = run({ handedOverOn: "linh tinh" });

    expect(result.success === false && result.fieldErrors.handedOverOn).toBeTruthy();
  });

  it("từ chối khi thiếu người nhận", () => {
    const result = run({ toUserId: "  " });

    expect(result.success === false && result.fieldErrors.toUserId).toBeTruthy();
  });

  it("cho phép tự đưa cho chính mình khi nhà chỉ có một người", () => {
    // Tầng validation không biết ai đang đăng nhập, nên không được tự chặn.
    // Việc kiểm người nhận có cùng household thuộc về RPC.
    expect(run({ toUserId: "chinh-minh" }).success).toBe(true);
  });

  it("chấp nhận entryType là return", () => {
    expect(run({ entryType: "return" }).success && run({ entryType: "return" })).toMatchObject({
      data: { entryType: "return" },
    });
  });

  it("từ chối entryType lạ", () => {
    const result = run({ entryType: "transfer" });

    expect(result.success === false && result.fieldErrors.entryType).toBeTruthy();
  });

  it("từ chối ghi chú quá 240 ký tự", () => {
    const result = run({ note: "a".repeat(241) });

    expect(result.success === false && result.fieldErrors.note).toBeTruthy();
  });

  it("ghi chú rỗng thành null, ghi chú thừa khoảng trắng được chuẩn hóa", () => {
    expect(run({ note: "   " }).success && run({ note: "   " })).toMatchObject({ data: { note: null } });
    expect(run({ note: "  tiền   tuần  " })).toMatchObject({ data: { note: "tiền tuần" } });
  });
});
