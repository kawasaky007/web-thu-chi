import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { reorderBudgetsAction } from "@/app/(app)/budgets/actions";
import { BudgetsManager, statusParts } from "@/components/budgets/budgets-manager";
import { ToastProvider } from "@/components/ui/toast";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock("@/app/(app)/budgets/actions", () => ({
  cloneBudgetAction: vi.fn(),
  deleteBudgetAction: vi.fn(),
  reorderBudgetsAction: vi.fn(async () => ({ status: "success", message: "Đã cập nhật thứ tự ngân sách." })),
  upsertBudgetAction: vi.fn(),
}));

const data = {
  month: "2026-08",
  categories: [
    { id: "food", name: "Ăn uống", color: "#087a5b", icon: "food", sortOrder: 1 },
    { id: "transport", name: "Di chuyển", color: "#5b5bd6", icon: "transport", sortOrder: 2 },
    { id: "shopping", name: "Mua sắm", color: "#b4234d", icon: "shopping", sortOrder: 3 },
  ],
  budgets: [
    {
      id: "budget-food",
      categoryId: "food",
      categoryName: "Ăn uống",
      categoryColor: "#087a5b",
      categoryIcon: "food",
      categorySortOrder: 1,
      amount: 3000000,
      note: "Tháng này tăng vì Tết",
      displayOrder: 0,
      spent: 1200000,
    },
    {
      id: "budget-transport",
      categoryId: "transport",
      categoryName: "Di chuyển",
      categoryColor: "#5b5bd6",
      categoryIcon: "transport",
      categorySortOrder: 2,
      amount: 1500000,
      note: null,
      displayOrder: 1,
      spent: 400000,
    },
    {
      id: null,
      categoryId: "shopping",
      categoryName: "Mua sắm",
      categoryColor: "#b4234d",
      categoryIcon: "shopping",
      categorySortOrder: 3,
      amount: 0,
      note: null,
      displayOrder: 2,
      spent: 0,
    },
  ],
  summary: {
    totalBudget: 4500000,
    totalExpense: 1600000,
    remaining: 2900000,
    usedPercent: 1600000 / 4500000,
  },
};

function renderManager() {
  render(
    <ToastProvider>
      <BudgetsManager data={data} />
    </ToastProvider>,
  );
}

describe("BudgetsManager reorder", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("hiện tay nắm kéo cho các ngân sách đã thiết lập", () => {
    renderManager();

    expect(screen.getByRole("button", { name: "Kéo để sắp xếp ngân sách Ăn uống" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kéo để sắp xếp ngân sách Di chuyển" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Kéo để sắp xếp ngân sách Mua sắm" })).not.toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Danh mục chưa thiết lập ngân sách" })).toHaveTextContent("Mua sắm");
  });

  it("cập nhật giao diện và gửi toàn bộ thứ tự khi dùng nút dự phòng", async () => {
    renderManager();

    fireEvent.click(screen.getByRole("button", { name: "Đưa ngân sách Ăn uống xuống" }));

    const sortableList = screen.getByRole("list", { name: "Ngân sách đã thiết lập" });
    const rows = within(sortableList).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Di chuyển");
    expect(rows[1]).toHaveTextContent("Ăn uống");

    await waitFor(() => expect(reorderBudgetsAction).toHaveBeenCalledOnce());
    const formData = vi.mocked(reorderBudgetsAction).mock.calls[0][1];
    expect(JSON.parse(String(formData.get("orderedIds")))).toEqual(["budget-transport", "budget-food"]);
  });
});

describe("BudgetsManager ghi chú", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("hiện ghi chú trên dòng ngân sách có ghi chú", () => {
    renderManager();

    const rows = within(screen.getByRole("list", { name: "Ngân sách đã thiết lập" })).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Tháng này tăng vì Tết");
  });

  it("không hiện gì thêm trên dòng ngân sách không có ghi chú", () => {
    renderManager();

    const rows = within(screen.getByRole("list", { name: "Ngân sách đã thiết lập" })).getAllByRole("listitem");
    expect(rows[1]).not.toHaveTextContent("Tháng này tăng vì Tết");
    expect(within(rows[1]).queryByTestId("budget-note")).not.toBeInTheDocument();
  });

  it("mở form sửa thì ô ghi chú có sẵn ghi chú cũ và giới hạn 240 ký tự", () => {
    renderManager();

    fireEvent.click(screen.getByRole("button", { name: "Sửa ngân sách Ăn uống" }));

    const textarea = screen.getByLabelText("Ghi chú");
    expect(textarea).toHaveValue("Tháng này tăng vì Tết");
    expect(textarea).toHaveAttribute("maxlength", "240");
  });
});

// Cùng bất biến với dải CHI–THU: `truncate` để cắt chữ còn nghĩa khi mất đuôi,
// không phải để cắt số. Câu "Vượt ngân sách 1.234.567 đ" đặt số ở CUỐI nên
// truncate ăn đúng vào con số — thứ duy nhất trong câu không đoán được.
describe("BudgetsManager câu trạng thái", () => {
  it("tách số tiền vượt ra khỏi nhãn để nhãn co được mà số thì không", () => {
    expect(statusParts({ ...data.budgets[0], amount: 1000000, spent: 3500000 }, 3.5)).toEqual({
      label: "Vượt ngân sách",
      value: "2.500.000 đ",
    });
  });

  it("tách cả phần trăm, vì phần trăm cũng là con số không đoán được khi mất đuôi", () => {
    expect(statusParts({ ...data.budgets[0], amount: 1000000, spent: 850000 }, 0.85)).toEqual({
      label: "Sắp vượt ngân sách",
      value: "(85%)",
    });
    expect(statusParts({ ...data.budgets[0], amount: 1000000, spent: 190000 }, 0.19)).toEqual({
      label: "Bình thường",
      value: "(19%)",
    });
  });

  it("trạng thái chưa đặt ngân sách không có phần số nào để giữ", () => {
    expect(statusParts({ ...data.budgets[2], spent: 0 }, 0).value).toBeNull();
    expect(statusParts({ ...data.budgets[2], spent: 5000 }, 0).value).toBeNull();
  });

  it("không cắt số tiền vượt bằng dấu ba chấm", () => {
    const over = {
      ...data,
      budgets: [{ ...data.budgets[0], amount: 1000000, spent: 124500000 }, ...data.budgets.slice(1)],
    };
    render(
      <ToastProvider>
        <BudgetsManager data={over} />
      </ToastProvider>,
    );

    // 123.500.000 đ là 13 ký tự — chuỗi dài nhất mà ô này thực tế phải chứa.
    expect(screen.getByText("123.500.000 đ")).not.toHaveClass("truncate");
    expect(screen.getByText("Vượt ngân sách")).toHaveClass("truncate");
    // Phần trăm của các dòng còn lại cũng không được cắt.
    expect(screen.getAllByText(/^\(\d+%\)$/)[0]).not.toHaveClass("truncate");
  });
});

// dnd-kit sinh aria-describedby bằng BIẾN ĐẾM CẤP MODULE (ids[prefix] trong
// useUniqueId), không phải useId. Server render bắt đầu từ 0, client thì bộ đếm
// đã tăng sẵn, nên hai bên ra "DndDescribedBy-0" và "DndDescribedBy-3" -> React
// báo hydration mismatch. Truyền id cố định vào DndContext thì useUniqueId trả
// thẳng id đó, hai bên khớp.
//
// Test này mô phỏng đúng tình huống đó: lần mount thứ nhất đóng vai server,
// lần thứ hai đóng vai client. Bộ đếm kia là toàn cục nên nếu id không cố định,
// hai lần sẽ khác nhau.
describe("BudgetsManager id kéo thả ổn định giữa hai lần render", () => {
  it("cho cùng một aria-describedby ở hai lần mount khác nhau", () => {
    renderManager();
    const lanDau = screen.getByRole("button", { name: "Kéo để sắp xếp ngân sách Ăn uống" }).getAttribute("aria-describedby");
    cleanup();

    renderManager();
    const lanSau = screen.getByRole("button", { name: "Kéo để sắp xếp ngân sách Ăn uống" }).getAttribute("aria-describedby");

    expect(lanDau).toBeTruthy();
    expect(lanSau).toBe(lanDau);
  });

  it("phần tử mô tả mà aria-describedby trỏ tới có thật", () => {
    const { baseElement } = render(
      <ToastProvider>
        <BudgetsManager data={data} />
      </ToastProvider>,
    );
    const moTaId = screen.getByRole("button", { name: "Kéo để sắp xếp ngân sách Ăn uống" }).getAttribute("aria-describedby");
    expect(baseElement.querySelector(`#${CSS.escape(String(moTaId))}`)).toBeInTheDocument();
  });
});
