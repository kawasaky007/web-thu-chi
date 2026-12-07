import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/(app)/allowance/actions", () => ({
  recordHandoverAction: vi.fn(async () => ({ status: "idle" })),
  deleteHandoverAction: vi.fn(async () => ({ status: "idle" })),
}));

import { AllowanceSection } from "./allowance-section";
import type { AllowanceCard } from "@/lib/allowance/balance";

const members = [
  { id: "wife", name: "Vợ" },
  { id: "husband", name: "Chồng" },
];

function card(userId: string, name: string): AllowanceCard {
  return {
    userId,
    name,
    handedOver: 1_000_000,
    spent: 180_000,
    remaining: 820_000,
    spentRatio: 0.18,
    state: "normal",
  };
}

type Props = Parameters<typeof AllowanceSection>[0];

function renderSection(overrides: Partial<Props> = {}) {
  return render(
    <AllowanceSection
      cards={[card("wife", "Vợ")]}
      currentUserId="husband"
      handovers={[]}
      isCurrentMonth
      members={members}
      today="2026-12-07"
      {...overrides}
    />,
  );
}

describe("AllowanceSection", () => {
  it("vẫn có nút đưa tiền khi cả nhà chưa ai từng nhận", async () => {
    // Không có nút này thì tính năng chết ngay sau khi chạy migration: bảng rỗng -> không ai
    // từng nhận -> không thẻ nào -> không đường nào tạo dòng đầu tiên.
    renderSection({ cards: [] });

    const button = screen.getByRole("button", { name: /đưa tiền/i });
    await userEvent.click(button);

    expect(screen.getByRole("button", { name: /^lưu$/i })).toBeInTheDocument();
  });

  it("KHÔNG hiện gì khi tháng đang xem không phải tháng hiện tại và không có thẻ", () => {
    // Lá chắn Review Focus #5: lướt về tháng cũ không được hiện ô trống mời ghi tiền vào đó.
    const { container } = renderSection({ cards: [], isCurrentMonth: false });

    expect(container).toBeEmptyDOMElement();
  });

  it("nút trên thẻ của ai thì mặc định ghi tiền cho người đó", async () => {
    // Trước khi sửa: nút nào cũng mở form với cùng một người nhận, nên bấm trên thẻ của Vợ
    // có thể ghi tiền vào thẻ của Chồng mà không báo gì.
    renderSection({
      cards: [card("wife", "Vợ"), card("husband", "Chồng")],
      handovers: [
        { id: "h1", toUserId: "husband", entryType: "handover", amount: 1_000_000, handedOverOn: "2026-12-05", note: null, createdBy: "husband" },
      ],
    });

    const buttons = screen.getAllByRole("button", { name: /đưa thêm tiền/i });
    await userEvent.click(buttons[0]);

    expect(screen.getByRole("combobox")).toHaveValue("wife");
  });
});
