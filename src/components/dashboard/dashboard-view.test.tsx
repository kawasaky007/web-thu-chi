import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ArrowUpRight } from "lucide-react";

import { MetricChip } from "@/components/dashboard/dashboard-view";

// MetricChip được export chỉ để test được riêng nó: dựng cả DashboardReport giả
// chỉ để chạm vào một cái chip là đổi lấy một test giòn và chậm hơn nhiều.
// Cùng khuôn mà transaction-summary-strip.tsx đã dùng với capBannerCopy.
describe("MetricChip", () => {
  it("không cắt số tiền bằng dấu ba chấm", () => {
    render(<MetricChip icon={ArrowUpRight} label="Thu nhập" value="1.020.000 đ" tone="income" />);
    expect(screen.getByText("1.020.000 đ")).not.toHaveClass("truncate");
  });

  it("không cắt số tiền cỡ tỷ", () => {
    render(<MetricChip icon={ArrowUpRight} label="Thu nhập" value="1.000.000.000 đ" tone="income" />);
    expect(screen.getByText("1.000.000.000 đ")).not.toHaveClass("truncate");
  });

  it("giữ cỡ chữ text-xl làm mức trên của clamp để desktop không đổi", () => {
    // Chỉ ghim mức trên. Hệ số vw ở giữa còn phải đo trên preview 375px nên sẽ đổi;
    // mức trên mà đổi thì desktop bị thu nhỏ chữ, lỗi mới do bản sửa này gây ra.
    render(<MetricChip icon={ArrowUpRight} label="Chi tiêu" value="3.042.000 đ" tone="expense" />);
    expect(screen.getByText("3.042.000 đ").className).toMatch(/clamp\([^)]*1\.25rem\s*\)/);
  });
});
