import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { RecurringSummary } from "@/components/recurring/recurring-manager";
import type { RecurringPageData } from "@/lib/recurring/data";

function makeData(estimatedMonthlyAmount: number): RecurringPageData {
  return { rules: [], categories: [], members: [], today: "2026-12-04", dueCount: 0, activeCount: 0, estimatedMonthlyAmount };
}

// Chỗ này KHÁC ba chỗ kia: ô hẹp vì nằm trong lưới sm:grid-cols-3, không phải vì
// viewport hẹp. Đo được: ở viewport 1024px ô chỉ còn 113px mà chữ cần 142px.
// Nên clamp theo vw là sai công cụ — ở 1024px thì 3.85vw = 39px, clamp trả về trần
// 20px, vẫn cắt y nguyên. Cách đúng là để nó xuống dòng.
describe("RecurringSummary — cân đối ước tính/tháng", () => {
  it("không cắt số tiền bằng dấu ba chấm", () => {
    render(<RecurringSummary data={makeData(3042000)} />);
    expect(screen.getByText(/3\.042\.000/)).not.toHaveClass("truncate");
  });

  it("không cắt số tiền âm cỡ lớn", () => {
    render(<RecurringSummary data={makeData(-123456789)} />);
    expect(screen.getByText(/123\.456\.789/)).not.toHaveClass("truncate");
  });
});
