import { describe, expect, it } from "vitest";

import { buildAllowanceCards, vietnamMonthDateBounds } from "./balance";
import type { HandoverEntry } from "./balance";

const members = [
  { id: "wife", name: "Vợ" },
  { id: "husband", name: "Chồng" },
];

const give = (toUserId: string, amount: number): HandoverEntry => ({
  toUserId,
  entryType: "handover",
  amount,
});
const back = (toUserId: string, amount: number): HandoverEntry => ({
  toUserId,
  entryType: "return",
  amount,
});

type Input = Parameters<typeof buildAllowanceCards>[0];

function cards(overrides: Partial<Input> = {}) {
  return buildAllowanceCards({
    month: "2026-12",
    currentMonth: "2026-12",
    members,
    handovers: [],
    expenseTotals: [],
    everReceivedUserIds: ["wife"],
    ...overrides,
  });
}

describe("buildAllowanceCards", () => {
  it("còn lại = đã đưa trừ đã chi", () => {
    const [card] = cards({
      handovers: [give("wife", 500_000), give("wife", 500_000)],
      expenseTotals: [{ userId: "wife", amount: 180_000 }],
    });

    expect(card.name).toBe("Vợ");
    expect(card.handedOver).toBe(1_000_000);
    expect(card.spent).toBe(180_000);
    expect(card.remaining).toBe(820_000);
    expect(card.state).toBe("normal");
  });

  it("trả lại thì trừ vào đã đưa", () => {
    const [card] = cards({ handovers: [give("wife", 1_000_000), back("wife", 300_000)] });

    expect(card.handedOver).toBe(700_000);
  });

  it("chi vượt phần đã đưa thì còn lại âm và state là overdrawn", () => {
    const [card] = cards({
      handovers: [give("wife", 1_000_000)],
      expenseTotals: [{ userId: "wife", amount: 1_150_000 }],
    });

    expect(card.remaining).toBe(-150_000);
    expect(card.state).toBe("overdrawn");
  });

  it("tỉ lệ thanh kẹp ở 1 khi chi vượt, để khúc đậm không tràn khỏi hộp", () => {
    const [card] = cards({
      handovers: [give("wife", 1_000_000)],
      expenseTotals: [{ userId: "wife", amount: 3_000_000 }],
    });

    expect(card.spentRatio).toBe(1);
  });

  it("tỉ lệ thanh là 0 khi chưa đưa đồng nào, không chia cho 0", () => {
    const [card] = cards({ expenseTotals: [{ userId: "wife", amount: 500_000 }] });

    expect(card.spentRatio).toBe(0);
    expect(Number.isFinite(card.spentRatio)).toBe(true);
  });

  it("tháng hiện tại chưa đưa gì và chưa chi gì vẫn có thẻ, state empty", () => {
    const result = cards();

    expect(result).toHaveLength(1);
    expect(result[0].state).toBe("empty");
    expect(result[0].remaining).toBe(0);
  });

  it("tháng hiện tại chưa đưa nhưng đã chi thì ra âm, không phải empty", () => {
    const [card] = cards({ expenseTotals: [{ userId: "wife", amount: 500_000 }] });

    expect(card.remaining).toBe(-500_000);
    expect(card.state).toBe("overdrawn");
  });

  it("tháng khác không có lần đưa nào thì KHÔNG hiện thẻ, dù tháng đó có chi tiêu", () => {
    // Lá chắn chính: dashboard cho lướt bất kỳ tháng nào. Nếu không có luật này, mở một
    // tháng trước khi có tính năng sẽ ra "0 trừ toàn bộ chi tháng đó" = âm vài triệu.
    const result = cards({
      month: "2026-11",
      expenseTotals: [{ userId: "wife", amount: 5_000_000 }],
    });

    expect(result).toEqual([]);
  });

  it("tháng khác có lần đưa thì vẫn hiện thẻ", () => {
    const result = cards({ month: "2026-11", handovers: [give("wife", 1_000_000)] });

    expect(result).toHaveLength(1);
    expect(result[0].handedOver).toBe(1_000_000);
  });

  it("người chưa từng nhận tiền thì không có thẻ", () => {
    expect(cards({ everReceivedUserIds: [] })).toEqual([]);
  });

  it("chỉ cộng lần đưa của đúng người", () => {
    const result = cards({
      handovers: [give("husband", 1_000_000)],
      everReceivedUserIds: ["wife", "husband"],
    });

    expect(result.map((card) => [card.userId, card.handedOver])).toEqual([
      ["wife", 0],
      ["husband", 1_000_000],
    ]);
  });

  it("giữ đúng thứ tự của danh sách thành viên", () => {
    const result = cards({ everReceivedUserIds: ["husband", "wife"] });

    expect(result.map((card) => card.userId)).toEqual(["wife", "husband"]);
  });

  it("bỏ qua tổng chi không gắn với thành viên nào", () => {
    const [card] = cards({
      handovers: [give("wife", 1_000_000)],
      expenseTotals: [{ userId: null, amount: 900_000 }],
    });

    expect(card.spent).toBe(0);
  });
});

describe("vietnamMonthDateBounds", () => {
  it("trả ngày trần, đầu tháng tới là mốc loại trừ", () => {
    expect(vietnamMonthDateBounds("2026-12")).toEqual({
      start: "2026-12-01",
      endExclusive: "2027-01-01",
    });
  });

  it("tháng giữa năm không nhảy năm", () => {
    expect(vietnamMonthDateBounds("2026-03")).toEqual({
      start: "2026-03-01",
      endExclusive: "2026-04-01",
    });
  });

  it("tháng không hợp lệ trả null", () => {
    expect(vietnamMonthDateBounds("2026-13")).toBeNull();
    expect(vietnamMonthDateBounds("linh tinh")).toBeNull();
  });
});
