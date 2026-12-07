import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AllowanceCard } from "./allowance-card";
import type { AllowanceCard as AllowanceCardData } from "@/lib/allowance/balance";

function data(overrides: Partial<AllowanceCardData> = {}): AllowanceCardData {
  return {
    userId: "wife",
    name: "Vợ",
    handedOver: 1_000_000,
    spent: 180_000,
    remaining: 820_000,
    spentRatio: 0.18,
    state: "normal",
    ...overrides,
  };
}

function renderCard(overrides: Partial<AllowanceCardData> = {}) {
  return render(<AllowanceCard card={data(overrides)} onGive={vi.fn()} onOpenHistory={vi.fn()} />);
}

describe("AllowanceCard", () => {
  it("hiện số còn lại và hai con số phụ", () => {
    renderCard();

    expect(screen.getByTestId("allowance-remaining")).toHaveTextContent("820.000");
    expect(screen.getByTestId("allowance-handed-over")).toHaveTextContent("1.000.000");
    expect(screen.getByTestId("allowance-spent")).toHaveTextContent("180.000");
    expect(screen.getByText("Vợ", { exact: false })).toBeInTheDocument();
  });

  it("trạng thái overdrawn hiện dấu trừ và trông khác hẳn trạng thái thường", () => {
    const { unmount } = renderCard();
    const normalClass = screen.getByTestId("allowance-remaining").className;
    unmount();

    renderCard({ remaining: -150_000, spent: 1_150_000, spentRatio: 1, state: "overdrawn" });
    const warning = screen.getByTestId("allowance-remaining");

    expect(warning.textContent?.trim().startsWith("−")).toBe(true);
    expect(warning).toHaveAttribute("data-state", "overdrawn");
    // jsdom không đo được màu. Bất biến thay thế: trạng thái cảnh báo phải mang class khác
    // trạng thái thường — nếu ai đó gỡ tông cảnh báo đi, test này đỏ.
    expect(warning.className).not.toBe(normalClass);
  });

  it("trạng thái empty hiện dòng chưa đưa đồng nào", () => {
    renderCard({ handedOver: 0, spent: 0, remaining: 0, spentRatio: 0, state: "empty" });

    expect(screen.getByText(/chưa đưa đồng nào/i)).toBeInTheDocument();
  });

  it("dòng tiền KHÔNG mang class truncate", () => {
    // Số tiền hàng tỉ phải được xuống dòng hoặc co lại, không bị cắt cụt bằng "…".
    // Đây đúng là lỗi đã sửa ở PR #4; jsdom không đo được tràn chữ nên chốt bằng bất biến class.
    renderCard({ handedOver: 987_654_321_000, spent: 123_456_789_000, remaining: 864_197_532_000 });

    for (const id of ["allowance-remaining", "allowance-handed-over", "allowance-spent"]) {
      expect(screen.getByTestId(id).className).not.toContain("truncate");
    }
  });

  it("vừa đưa tiền chưa chi gì thì thanh vẫn có khúc còn lại", () => {
    // Trạng thái phổ biến nhất ngay sau khi ghi lần đưa. Thiếu khúc nhạt thì thanh rỗng trơn,
    // trông y hệt thẻ chưa đưa đồng nào — người dùng tưởng lần ghi vừa rồi không ăn thua.
    renderCard({ handedOver: 1_000_000, spent: 0, remaining: 1_000_000, spentRatio: 0, state: "normal" });

    expect(screen.getByTestId("allowance-bar-remaining").style.width).toBe("100%");
  });

  it("khúc đậm của thanh không bao giờ rộng quá 100%", () => {
    renderCard({ spentRatio: 1 });

    expect(screen.getByTestId("allowance-bar-spent").style.width).toBe("100%");
  });

  it("khúc đậm rộng đúng theo tỉ lệ đã chi", () => {
    renderCard({ spentRatio: 0.18 });

    expect(screen.getByTestId("allowance-bar-spent").style.width).toBe("18%");
  });
});
