import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getCurrentMembership: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: vi.fn() }));

import { upsertBudgetAction } from "./actions";
import { getCurrentMembership } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { initialBudgetActionState } from "@/lib/budgets/action-state";

const getMembership = vi.mocked(getCurrentMembership);
const createClient = vi.mocked(createServerSupabaseClient);

const EXPENSE_CATEGORY = { data: { id: "cat-1", type: "expense" }, error: null };

describe("upsertBudgetAction — ghi chú", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getMembership.mockResolvedValue({
      userId: "user-1",
      profile: { household_id: "household-1" },
      household: { id: "household-1" },
    } as never);
  });

  it("lưu ghi chú khi cập nhật ngân sách đã có", async () => {
    const categoryQuery = createChain(EXPENSE_CATEGORY);
    const existingQuery = createChain({ data: { id: "budget-1" }, error: null });
    const updateQuery = createChain({ data: null, error: null });
    createClient.mockResolvedValue(clientOf(categoryQuery, existingQuery, updateQuery) as never);

    const result = await upsertBudgetAction(
      initialBudgetActionState,
      makeFormData({ categoryId: "cat-1", month: "2026-12", amount: "1200000", note: "  Tháng này tăng vì Tết  " }),
    );

    expect(result.status).toBe("success");
    expect(updateQuery.update).toHaveBeenCalledWith(expect.objectContaining({ note: "Tháng này tăng vì Tết" }));
  });

  it("xoá hết chữ trong ghi chú thì ghi null, không giữ ghi chú cũ", async () => {
    const categoryQuery = createChain(EXPENSE_CATEGORY);
    const existingQuery = createChain({ data: { id: "budget-1" }, error: null });
    const updateQuery = createChain({ data: null, error: null });
    createClient.mockResolvedValue(clientOf(categoryQuery, existingQuery, updateQuery) as never);

    const result = await upsertBudgetAction(
      initialBudgetActionState,
      makeFormData({ categoryId: "cat-1", month: "2026-12", amount: "1200000", note: "   " }),
    );

    expect(result.status).toBe("success");
    expect(updateQuery.update).toHaveBeenCalledWith(expect.objectContaining({ note: null }));
  });

  it("lưu ghi chú ngay ở lần đặt ngân sách đầu tiên", async () => {
    const categoryQuery = createChain(EXPENSE_CATEGORY);
    const existingQuery = createChain({ data: null, error: null });
    const orderQuery = createChain({ data: { display_order: 4 }, error: null });
    const insertQuery = createChain({ data: null, error: null });
    createClient.mockResolvedValue(clientOf(categoryQuery, existingQuery, orderQuery, insertQuery) as never);

    const result = await upsertBudgetAction(
      initialBudgetActionState,
      makeFormData({ categoryId: "cat-1", month: "2026-12", amount: "1200000", note: "Mới đặt lần đầu" }),
    );

    expect(result.status).toBe("success");
    expect(insertQuery.insert).toHaveBeenCalledWith(expect.objectContaining({ note: "Mới đặt lần đầu" }));
  });

  it("dịch lỗi check_violation 23514 của Postgres thành câu tiếng Việt", async () => {
    const categoryQuery = createChain(EXPENSE_CATEGORY);
    const existingQuery = createChain({ data: { id: "budget-1" }, error: null });
    const updateQuery = createChain({
      data: null,
      error: { code: "23514", message: 'new row for relation "budgets" violates check constraint "budgets_note_check"' },
    });
    createClient.mockResolvedValue(clientOf(categoryQuery, existingQuery, updateQuery) as never);

    const result = await upsertBudgetAction(
      initialBudgetActionState,
      makeFormData({ categoryId: "cat-1", month: "2026-12", amount: "1200000", note: "ghi chú" }),
    );

    expect(result.status).toBe("error");
    expect(result.message).toBe("Ghi chú tối đa 240 ký tự.");
    expect(result.message).not.toContain("check constraint");
  });

  it("check_violation của ràng buộc khác thì không đổ lỗi cho ghi chú", async () => {
    // Nếu bảng có thêm ràng buộc khác, nói "ghi chú quá dài" là nói sai.
    const categoryQuery = createChain(EXPENSE_CATEGORY);
    const existingQuery = createChain({ data: { id: "budget-1" }, error: null });
    const updateQuery = createChain({
      data: null,
      error: { code: "23514", message: 'violates check constraint "budgets_amount_check"' },
    });
    createClient.mockResolvedValue(clientOf(categoryQuery, existingQuery, updateQuery) as never);

    const result = await upsertBudgetAction(
      initialBudgetActionState,
      makeFormData({ categoryId: "cat-1", month: "2026-12", amount: "1200000", note: "ghi chú" }),
    );

    expect(result.status).toBe("error");
    expect(result.message).toBe("Dữ liệu ngân sách không hợp lệ.");
  });

  it("ghi chú quá 240 ký tự thì trả lỗi field và không gọi Supabase", async () => {
    const result = await upsertBudgetAction(
      initialBudgetActionState,
      makeFormData({ categoryId: "cat-1", month: "2026-12", amount: "1200000", note: "a".repeat(241) }),
    );

    expect(result.status).toBe("error");
    expect(result.fieldErrors?.note).toBe("Ghi chú tối đa 240 ký tự.");
    expect(createClient).not.toHaveBeenCalled();
  });
});

function clientOf(...queries: ReturnType<typeof createChain>[]) {
  const from = vi.fn();
  queries.forEach((query) => from.mockReturnValueOnce(query));
  return { from };
}

function createChain(result: { data: unknown; error: unknown }) {
  const chain = {
    eq: vi.fn(),
    insert: vi.fn(),
    select: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    single: vi.fn().mockResolvedValue(result),
    update: vi.fn(),
    delete: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue(result),
    // Không có `then`, `await chain` trả về chính chain và `const { error }`
    // luôn undefined — nhánh mapBudgetError không bao giờ chạy được trong test.
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve),
  };
  chain.eq.mockReturnValue(chain);
  chain.insert.mockReturnValue(chain);
  chain.select.mockReturnValue(chain);
  chain.order.mockReturnValue(chain);
  chain.limit.mockReturnValue(chain);
  chain.update.mockReturnValue(chain);
  chain.delete.mockReturnValue(chain);
  return chain;
}

function makeFormData(values: Record<string, string>) {
  const formData = new FormData();
  Object.entries(values).forEach(([key, value]) => formData.set(key, value));
  return formData;
}
