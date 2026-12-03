import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// Giữ lại giá trị callback trả về. Mock cũ `void callback()` bỏ nó đi, nên không
// test nào thấy được callback có reject hay không — xoá `.catch()` khỏi action mà
// cả bộ test vẫn xanh.
const { afterResults } = vi.hoisted(() => ({ afterResults: [] as unknown[] }));
vi.mock("next/server", () => ({ after: vi.fn((callback: () => unknown) => { afterResults.push(callback()); }) }));
vi.mock("@/lib/auth/session", () => ({ getCurrentMembership: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: vi.fn() }));
vi.mock("@/lib/notifications/notify", () => ({ notifyNewTransaction: vi.fn().mockResolvedValue(undefined) }));

import {
  createTransactionAction,
  deleteTransactionAction,
  updateTransactionAction,
} from "./actions";
import { getCurrentMembership } from "@/lib/auth/session";
import { notifyNewTransaction } from "@/lib/notifications/notify";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { initialTransactionActionState } from "@/lib/transactions/action-state";

const getMembership = vi.mocked(getCurrentMembership);
const createClient = vi.mocked(createServerSupabaseClient);
const notify = vi.mocked(notifyNewTransaction);

describe("transaction actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    afterResults.length = 0;
    getMembership.mockResolvedValue({
      userId: "user-1",
      email: "an@example.com",
      metadataFullName: "An",
      profile: { household_id: "household-1" },
      household: { id: "household-1" },
    } as never);
    notify.mockResolvedValue(undefined);
  });

  it("không gọi Supabase khi số tiền hoặc liên kết thiếu", async () => {
    const result = await createTransactionAction(
      initialTransactionActionState,
      makeFormData({ amountExpression: "0", categoryId: "", userId: "", transactionDate: "bad" }),
    );

    expect(result.status).toBe("error");
    expect(getMembership).not.toHaveBeenCalled();
    expect(createClient).not.toHaveBeenCalled();
  });

  it("tạo giao dịch bằng category và member cùng household", async () => {
    const categoryQuery = createChain({ data: { id: "cat-1", household_id: "household-1", name: "Ăn uống", type: "expense" }, error: null });
    const memberQuery = createChain({ data: { id: "user-1", household_id: "household-1" }, error: null });
    const insertQuery = createChain({ data: { id: "tx-new" }, error: null });
    const client = {
      from: vi.fn()
        .mockReturnValueOnce(categoryQuery)
        .mockReturnValueOnce(memberQuery)
        .mockReturnValueOnce(insertQuery),
    };
    createClient.mockResolvedValue(client as never);

    const result = await createTransactionAction(
      initialTransactionActionState,
      makeFormData({
        amountExpression: "125.000 + 25.000",
        categoryId: "cat-1",
        userId: "user-1",
        transactionDate: "2026-08-03",
        note: "Đi chợ",
      }),
    );

    expect(result.status).toBe("success");
    expect(result.transactionId).toBe("tx-new");
    expect(insertQuery.insert).toHaveBeenCalledWith({
      household_id: "household-1",
      category_id: "cat-1",
      user_id: "user-1",
      created_by: "user-1",
      type: "expense",
      amount: 150000,
      title: "Ăn uống",
      note: "Đi chợ",
      transaction_date: "2026-08-03T00:00:00",
    });
  });

  it("vẫn trả success dù gửi thông báo thất bại", async () => {
    const categoryQuery = createChain({ data: { id: "cat-1", household_id: "household-1", name: "Ăn uống", type: "expense" }, error: null });
    const memberQuery = createChain({ data: { id: "user-1", household_id: "household-1" }, error: null });
    const insertQuery = createChain({ data: { id: "tx-new" }, error: null });
    const client = {
      from: vi.fn()
        .mockReturnValueOnce(categoryQuery)
        .mockReturnValueOnce(memberQuery)
        .mockReturnValueOnce(insertQuery),
    };
    createClient.mockResolvedValue(client as never);
    notify.mockRejectedValueOnce(new Error("notify failed"));

    const result = await createTransactionAction(
      initialTransactionActionState,
      makeFormData({
        amountExpression: "45000",
        categoryId: "cat-1",
        userId: "user-1",
        transactionDate: "2026-08-03",
        note: "",
      }),
    );

    expect(result.status).toBe("success");
    expect(notify).toHaveBeenCalledOnce();
    // after() không được để lọt một rejection nào: trên Next thật đó là một
    // unhandled rejection trong request đã trả về xong.
    await expect(Promise.all(afterResults)).resolves.toBeInstanceOf(Array);
  });

  it("vẫn trả success dù lớp thông báo throw đồng bộ", async () => {
    // try/catch bao ngoài after() vẫn phải còn: một lỗi ném đồng bộ trước khi
    // có promise nào sẽ không bị .catch() nào bắt.
    const categoryQuery = createChain({ data: { id: "cat-1", household_id: "household-1", name: "Ăn uống", type: "expense" }, error: null });
    const memberQuery = createChain({ data: { id: "user-1", household_id: "household-1" }, error: null });
    const insertQuery = createChain({ data: { id: "tx-new" }, error: null });
    const client = {
      from: vi.fn()
        .mockReturnValueOnce(categoryQuery)
        .mockReturnValueOnce(memberQuery)
        .mockReturnValueOnce(insertQuery),
    };
    createClient.mockResolvedValue(client as never);
    notify.mockImplementationOnce(() => { throw new Error("notify exploded"); });

    const result = await createTransactionAction(
      initialTransactionActionState,
      makeFormData({
        amountExpression: "45000",
        categoryId: "cat-1",
        userId: "user-1",
        transactionDate: "2026-08-03",
        note: "",
      }),
    );

    expect(result.status).toBe("success");
  });

  it("gọi notifyNewTransaction đúng một lần với đúng actor", async () => {
    const categoryQuery = createChain({ data: { id: "cat-1", household_id: "household-1", name: "Ăn uống", type: "expense" }, error: null });
    const memberQuery = createChain({ data: { id: "user-1", household_id: "household-1" }, error: null });
    const insertQuery = createChain({ data: { id: "tx-new" }, error: null });
    const client = {
      from: vi.fn()
        .mockReturnValueOnce(categoryQuery)
        .mockReturnValueOnce(memberQuery)
        .mockReturnValueOnce(insertQuery),
    };
    createClient.mockResolvedValue(client as never);

    await createTransactionAction(
      initialTransactionActionState,
      makeFormData({
        amountExpression: "45000",
        categoryId: "cat-1",
        userId: "user-1",
        transactionDate: "2026-08-03",
        note: "",
      }),
    );

    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(client, {
      // email phải đi kèm, nếu không quy tắc TELEGRAM_OWNER_EMAIL không bao giờ khớp.
      actor: { name: "An", email: "an@example.com" },
      type: "expense",
      amount: 45000,
      categoryName: "Ăn uống",
    });
  });

  it("update luôn kèm household hiện tại", async () => {
    const categoryQuery = createChain({ data: { id: "cat-1", household_id: "household-1", name: "Lương", type: "income" }, error: null });
    const memberQuery = createChain({ data: { id: "user-1", household_id: "household-1" }, error: null });
    const updateQuery = createChain({ data: { id: "tx-1" }, error: null });
    const client = {
      from: vi.fn()
        .mockReturnValueOnce(categoryQuery)
        .mockReturnValueOnce(memberQuery)
        .mockReturnValueOnce(updateQuery),
    };
    createClient.mockResolvedValue(client as never);

    const result = await updateTransactionAction(
      initialTransactionActionState,
      makeFormData({
        transactionId: "tx-1",
        amountExpression: "5.000.000",
        categoryId: "cat-1",
        userId: "user-1",
        transactionDate: "2026-08-03",
        note: "Lương tháng này",
      }),
    );

    expect(result.status).toBe("success");
    expect(updateQuery.eq).toHaveBeenCalledWith("household_id", "household-1");
  });

  it("không giả vờ xóa thành công khi RLS không trả dòng", async () => {
    const deleteQuery = createChain({ data: null, error: null });
    const client = { from: vi.fn().mockReturnValue(deleteQuery) };
    createClient.mockResolvedValue(client as never);

    const result = await deleteTransactionAction(
      initialTransactionActionState,
      makeFormData({ transactionId: "tx-other" }),
    );

    expect(result).toEqual({
      status: "error",
      message: "Chỉ người thực hiện giao dịch mới có thể xóa giao dịch này.",
    });
  });
});

function createChain(result: { data: unknown; error: unknown }) {
  const chain = {
    eq: vi.fn(),
    insert: vi.fn(),
    select: vi.fn(),
    single: vi.fn().mockResolvedValue(result),
    update: vi.fn(),
    delete: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue(result),
  };
  chain.eq.mockReturnValue(chain);
  chain.insert.mockReturnValue(chain);
  chain.select.mockReturnValue(chain);
  chain.update.mockReturnValue(chain);
  chain.delete.mockReturnValue(chain);
  return chain;
}

function makeFormData(values: Record<string, string>) {
  const formData = new FormData();
  Object.entries(values).forEach(([key, value]) => formData.set(key, value));
  return formData;
}
