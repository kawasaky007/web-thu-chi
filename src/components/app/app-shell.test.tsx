import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const { createBrowserSupabaseClientMock } = vi.hoisted(() => {
  const channel = { on: vi.fn(), subscribe: vi.fn(), unsubscribe: vi.fn() };
  channel.on.mockReturnValue(channel);
  channel.subscribe.mockReturnValue(channel);
  channel.unsubscribe.mockResolvedValue("ok");
  return {
    createBrowserSupabaseClientMock: vi.fn(() => ({
      channel: vi.fn(() => channel),
      removeChannel: vi.fn().mockResolvedValue("ok"),
    })),
  };
});
vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabaseClient: createBrowserSupabaseClientMock,
}));
vi.mock("@/app/(app)/profile/actions", () => ({
  markNotificationsReadAction: vi.fn().mockResolvedValue(undefined),
}));

import { AppShell } from "./app-shell";
import type { CategoryOption, MemberOption } from "@/lib/transactions/data";

const categories: CategoryOption[] = [
  { id: "food", name: "Ăn uống", type: "expense", color: "#087a5b", icon: "food", sortOrder: 1 },
];
const members: MemberOption[] = [{ id: "user-1", name: "Bạn", email: "an@example.com" }];

function renderShell(overrides: Partial<Parameters<typeof AppShell>[0]> = {}) {
  return render(
    <AppShell
      currentUserId="user-1"
      email="an@example.com"
      householdId="house-1"
      householdName="Nhà An"
      initials="A"
      notificationsPromise={Promise.resolve({ items: [], unreadCount: 3 })}
      profileName="Hoàng Ân"
      recurringDueCountPromise={Promise.resolve(0)}
      todayLabel="Thứ Sáu, 5 tháng 12"
      transactionOptionsPromise={Promise.resolve({ categories, members })}
      {...overrides}
    >
      <p>nội dung trang</p>
    </AppShell>,
  );
}

describe("AppShell không chờ dữ liệu phụ mới vẽ khung", () => {
  it("vẽ ngay nội dung trang và khung điều hướng khi ba truy vấn phụ còn treo", () => {
    // Đây là bản chất của bản sửa. Trước đây layout `await` cả ba truy vấn rồi mới trả
    // markup, nên trình duyệt không có gì để vẽ cho tới khi vòng cuối cùng về — người dùng
    // ngồi nhìn màn hình trống. Giờ ba thứ đó là promise, chỉ phần tiêu thụ chúng mới treo.
    //
    // Promise không bao giờ resolve ở đây đóng vai "mạng chậm": nếu có ai lỡ `use()` chúng
    // ngoài Suspense, hoặc layout quay lại await, bài test này đỏ ngay.
    const neverResolves = new Promise<never>(() => {});
    renderShell({
      notificationsPromise: neverResolves as Parameters<typeof AppShell>[0]["notificationsPromise"],
      recurringDueCountPromise: neverResolves as Parameters<typeof AppShell>[0]["recurringDueCountPromise"],
      transactionOptionsPromise: neverResolves as Parameters<typeof AppShell>[0]["transactionOptionsPromise"],
    });

    expect(screen.getByText("nội dung trang")).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByText("Nhà An")).toBeInTheDocument();
  });

  it("giữ đúng chỗ của chuông thông báo trong lúc chờ, để không bị nhảy bố cục", () => {
    // Fallback phải chiếm đúng kích thước nút thật (size-11). Fallback rỗng thì khi dữ liệu
    // về, hàng nút trên header giật sang một bên — đúng kiểu lỗi vặt mà người dùng thấy ngay.
    const neverResolves = new Promise<never>(() => {});
    renderShell({
      notificationsPromise: neverResolves as Parameters<typeof AppShell>[0]["notificationsPromise"],
    });

    const placeholder = screen.getByTestId("notification-bell-placeholder");
    expect(placeholder.className).toContain("size-11");
  });

  it("hiện chuông thật với số chưa đọc khi dữ liệu về", async () => {
    renderShell();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /thông báo/i })).toBeInTheDocument();
    });
    expect(screen.queryByTestId("notification-bell-placeholder")).not.toBeInTheDocument();
  });
});
