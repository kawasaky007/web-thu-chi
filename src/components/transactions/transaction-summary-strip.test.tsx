import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { capBannerCopy, SUMMARY_GRID_CLASS, TransactionSummaryStrip } from "@/components/transactions/transaction-summary-strip";
import type { TransactionAnalytics } from "@/lib/transactions/analytics";
import { MONTH_ROW_CAP } from "@/lib/transactions/data";

// Dẫn ra từ chính MONTH_ROW_CAP để đổi trần là đổi cả kỳ vọng, không phải sửa hai chỗ bằng tay.
const CAP_COUNT = new Intl.NumberFormat("vi-VN").format(MONTH_ROW_CAP);
const CAP_COPY = `Tháng này có hơn ${CAP_COUNT} giao dịch. Số liệu tính trên ${CAP_COUNT} khoản gần nhất.`;

const BASE: TransactionAnalytics = {
  scopeLabel: "Toàn bộ tháng",
  scopeCount: 23,
  monthCount: 71,
  income: 10000000,
  expense: 4000000,
  incomeInScope: true,
  expenseInScope: true,
  filtered: false,
  previous: { income: 10000000, expense: 5000000 },
  comparable: true,
  categories: [],
  members: [],
  alerts: [],
};

function renderStrip(overrides: Partial<TransactionAnalytics> = {}, truncated = false) {
  return render(<TransactionSummaryStrip analytics={{ ...BASE, ...overrides }} truncated={truncated} />);
}

describe("TransactionSummaryStrip", () => {
  it("hiện ba ô Chi, Thu và Số khoản", () => {
    renderStrip();
    expect(screen.getByText("Chi")).toBeInTheDocument();
    expect(screen.getByText("Thu")).toBeInTheDocument();
    expect(screen.getByText("Số khoản")).toBeInTheDocument();
    expect(screen.getByText("4.000.000 đ")).toBeInTheDocument();
    expect(screen.getByText("10.000.000 đ")).toBeInTheDocument();
  });

  it("ô Số khoản hiện scopeCount trên monthCount", () => {
    renderStrip();
    // Câu nằm trên nhiều span nên assert theo tên truy cập của ô và từng phần lá.
    const cell = screen.getByRole("group", { name: "Số khoản: 23 / 71 cả tháng" });
    expect(within(cell).getByText("23")).toBeInTheDocument();
    expect(within(cell).getByText("/ 71 cả tháng")).toBeInTheDocument();
  });

  it("hiện ngoài bộ lọc thay vì số 0 khi incomeInScope false", () => {
    renderStrip({ incomeInScope: false, income: 0, filtered: true });
    const cell = screen.getByRole("group", { name: /^Thu:/ });
    expect(within(cell).getByText("ngoài bộ lọc")).toBeInTheDocument();
    expect(within(cell).queryByText("0 đ")).not.toBeInTheDocument();
  });

  it("hiện ngoài bộ lọc cho Chi khi expenseInScope false", () => {
    renderStrip({ expenseInScope: false, expense: 0, filtered: true });
    const cell = screen.getByRole("group", { name: /^Chi:/ });
    expect(within(cell).getByText("ngoài bộ lọc")).toBeInTheDocument();
    expect(within(cell).queryByText("0 đ")).not.toBeInTheDocument();
  });

  it("hiện số 0 khi không lọc gì và tháng thật sự không có thu nhập", () => {
    renderStrip({ income: 0, filtered: false, previous: { income: 0, expense: 5000000 } });
    const cell = screen.getByRole("group", { name: /^Thu:/ });
    expect(within(cell).getByText("0 đ")).toBeInTheDocument();
    expect(within(cell).queryByText("ngoài bộ lọc")).not.toBeInTheDocument();
    expect(within(cell).queryByText("0 trong phạm vi")).not.toBeInTheDocument();
  });

  it("hiện 0 trong phạm vi khi đang lọc mà phạm vi không có khoản thu nào", () => {
    // Lọc đúng một thành viên không có thu nhập: "Thu 0 đ" dễ bị đọc thành "tháng này không có thu nhập",
    // hai chuyện khác nhau. incomeInScope vẫn true vì filter không loại loại thu nào.
    renderStrip({ income: 0, filtered: true, incomeInScope: true, previous: null, comparable: false });
    const cell = screen.getByRole("group", { name: "Thu: 0 trong phạm vi" });
    expect(within(cell).getByText("0 trong phạm vi")).toBeInTheDocument();
    expect(within(cell).queryByText("0 đ")).not.toBeInTheDocument();
    expect(within(cell).queryByText("ngoài bộ lọc")).not.toBeInTheDocument();
  });

  it("đang lọc mà vẫn có tiền thì hiện số thật, không hiện 0 trong phạm vi", () => {
    renderStrip({ filtered: true });
    expect(screen.getByRole("group", { name: /^Thu: 10\.000\.000 đ/ })).toBeInTheDocument();
    expect(screen.queryByText("0 trong phạm vi")).not.toBeInTheDocument();
  });

  it("hiện delta so tháng trước khi comparable true", () => {
    renderStrip();
    const expenseCell = screen.getByRole("group", { name: /^Chi:/ });
    expect(within(expenseCell).getByText("↓20% so tháng trước")).toBeInTheDocument();
    const incomeCell = screen.getByRole("group", { name: /^Thu:/ });
    expect(within(incomeCell).getByText("không đổi so tháng trước")).toBeInTheDocument();
    expect(screen.queryByText("không đủ dữ liệu so sánh")).not.toBeInTheDocument();
  });

  it("không chia cho 0 khi tháng trước bằng 0", () => {
    renderStrip({ previous: { income: 0, expense: 0 } });
    const expenseCell = screen.getByRole("group", { name: /^Chi:/ });
    expect(within(expenseCell).getByText("mới so tháng trước")).toBeInTheDocument();
  });

  it("hiện hết (khớp analytics) khi tháng này bằng 0 mà tháng trước có số", () => {
    renderStrip({ expense: 0, previous: { income: 10000000, expense: 5000000 } });
    const cell = screen.getByRole("group", { name: /^Chi:/ });
    expect(within(cell).getByText("hết so tháng trước")).toBeInTheDocument();
    expect(within(cell).queryByText(/100%/)).not.toBeInTheDocument();
  });

  it("ô ngoài bộ lọc không có delta dù comparable true", () => {
    renderStrip({ incomeInScope: false, income: 0, filtered: true });
    const cell = screen.getByRole("group", { name: /^Thu:/ });
    expect(within(cell).queryByText(/so tháng trước/)).not.toBeInTheDocument();
  });

  it("ẩn delta và ghi không đủ dữ liệu so sánh khi comparable false", () => {
    renderStrip({ comparable: false });
    expect(screen.getByText("không đủ dữ liệu so sánh")).toBeInTheDocument();
    expect(screen.queryByText(/so tháng trước/)).not.toBeInTheDocument();
  });

  it("ẩn delta khi comparable false dù previous còn dữ liệu một phần", () => {
    renderStrip({ comparable: false, previous: { income: 1, expense: 1 } });
    expect(screen.queryByText(/↑|↓|mới/)).not.toBeInTheDocument();
  });

  it("hiện banner cap khi truncated true", () => {
    renderStrip({}, true);
    expect(screen.getByRole("status")).toHaveTextContent(CAP_COPY);
    expect(screen.getByText(CAP_COPY)).toBeInTheDocument();
  });

  it("không hiện banner khi truncated false", () => {
    renderStrip({}, false);
    expect(screen.queryByText(CAP_COPY)).not.toBeInTheDocument();
  });

  it("câu banner dựng từ trần dòng nên đổi trần là đổi câu", () => {
    // Trước đây câu được viết tay "1.500": đổi MONTH_ROW_CAP thành 2000 thì banner vẫn nói 1.500
    // và không test nào đỏ. Kỳ vọng dưới đây là chữ thật, không dẫn từ hằng.
    expect(capBannerCopy(2000)).toBe("Tháng này có hơn 2.000 giao dịch. Số liệu tính trên 2.000 khoản gần nhất.");
    renderStrip({}, true);
    expect(screen.getByRole("status")).toHaveTextContent(capBannerCopy(MONTH_ROW_CAP));
  });

  // Các test dưới đây chốt một bất biến thị giác: `truncate` sinh ra để cắt văn bản
  // mà mất đuôi vẫn còn nghĩa (tên danh mục), KHÔNG phải để cắt số. "1.020.00..."
  // có thể là một triệu hay một trăm triệu — đó là mất dữ liệu, không phải rút gọn.
  // jsdom không có layout engine nên test không chứng minh được "chữ vừa ô";
  // nó chỉ chứng minh "không có gì bị cắt". Phần vừa ô đo trên preview 375px.
  it("không cắt số tiền bằng dấu ba chấm", () => {
    renderStrip();
    expect(screen.getByText("4.000.000 đ")).not.toHaveClass("truncate");
    expect(screen.getByText("10.000.000 đ")).not.toHaveClass("truncate");
  });

  it("không cắt số tiền cỡ tỷ", () => {
    // 15 ký tự, dài hơn 4.000.000 đ tới 4 ký tự: nếu chỗ nào còn cắt thì đây lộ ra trước.
    renderStrip({ expense: 1000000000, previous: { income: 10000000, expense: 1000000000 } });
    const cell = screen.getByText("1.000.000.000 đ");
    expect(cell).toBeInTheDocument();
    expect(cell).not.toHaveClass("truncate");
  });

  it("không cắt chữ thay cho số trong cùng ô", () => {
    // Cùng một <p> còn in "ngoài bộ lọc" và "0 trong phạm vi", không chỉ số tiền.
    renderStrip({ incomeInScope: false, income: 0, filtered: true });
    expect(screen.getByText("ngoài bộ lọc")).not.toHaveClass("truncate");
  });

  // Cố ý KHÔNG có test "ô Số khoản không được truncate". Chuỗi ô đó là
  // "24 / 24 cả tháng": truncate chỉ cắt mấy chữ "cả tháng", không cắt chữ số nào,
  // và aria-label của ô mang đủ câu. Bỏ truncate ở đó làm ô cao 3 dòng trên 375px —
  // xấu hơn mà không cứu được dữ liệu nào. Đo được ở Task 3, xem ledger.
  it("trần dòng vẫn còn đủ ngắn để ô Số khoản được phép truncate", () => {
    // Đây là CHỐT CHẶN cho kết luận ngay trên, không phải test giao diện.
    // Kết luận "truncate ở ô Số khoản là an toàn" đo trên chuỗi xấu nhất
    // "1500 / 1500 cả tháng" (4 chữ số) ở 375px: dấu ba chấm rơi vào chữ
    // "cả tháng", không rơi vào chữ số nào.
    //
    // Nếu test này đỏ: MONTH_ROW_CAP đã lên 5 chữ số, chuỗi dài thêm ~2 ký tự
    // và phép đo cũ hết hiệu lực. ĐỪNG sửa con số trong test này cho hết đỏ —
    // mở preview ở 375px với trần mới, xem truncate có ăn vào chữ số không;
    // nếu có thì bỏ truncate ở dòng :100 của transaction-summary-strip.tsx
    // và chấp nhận ô cao thêm dòng.
    expect(MONTH_ROW_CAP).toBeLessThan(10000);
  });
  it("giữ cỡ chữ text-sm làm mức trên của clamp để desktop không đổi", () => {
    // Chỉ ghim MỨC TRÊN của clamp, không ghim hệ số vw ở giữa: hệ số giữa còn phải
    // đo trên preview và sẽ đổi, còn mức trên mà đổi thì desktop bị thu nhỏ chữ —
    // một lỗi mới do chính bản sửa này gây ra.
    renderStrip();
    expect(screen.getByText("4.000.000 đ").className).toMatch(/clamp\([^)]*0\.875rem\s*\)/);
  });

  // Ba ô dàn ngang trên điện thoại để hộp chữ chỉ còn 83px ở 375px, mà
  // "1.000.000.000 đ" cần 106px ở cỡ 12px — và vẫn cần 88px nếu hạ xuống 10px.
  // Nghĩa là KHÔNG cỡ chữ nào cứu được; chỉ ô rộng hơn mới cứu. Hai cột dưới sm
  // cho hộp chữ ~116px ngay cả ở 320px, dư cho chuỗi dài nhất.
  it("xếp hai cột dưới sm để ô tiền đủ rộng, ba cột từ sm", () => {
    expect(SUMMARY_GRID_CLASS).toMatch(/(^|\s)grid-cols-2(\s|$)/);
    expect(SUMMARY_GRID_CLASS).toMatch(/(^|\s)sm:grid-cols-3(\s|$)/);
    expect(SUMMARY_GRID_CLASS).not.toMatch(/(^|\s)grid-cols-3(\s|$)/);
  });

  it("ô Số khoản chiếm trọn hàng dưới khi chỉ có hai cột", () => {
    renderStrip();
    const cell = screen.getByRole("group", { name: /^Số khoản:/ });
    expect(cell).toHaveClass("col-span-2");
    expect(cell).toHaveClass("sm:col-span-1");
  });
});
