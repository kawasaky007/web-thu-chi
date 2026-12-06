import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/app/app-shell";
import { getInitials } from "@/lib/auth/display";
import { resolveProfileName } from "@/lib/auth/profile";
import { getCurrentMembership } from "@/lib/auth/session";
import { getUnreadTransactionNotifications } from "@/lib/notifications/data";
import { getRecurringDueCount } from "@/lib/recurring/data";
import { getTransactionFormOptions } from "@/lib/transactions/data";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export default async function MainAppLayout({ children }: { children: ReactNode }) {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login?error=session_expired");
  if (!membership.profile?.household_id || !membership.household) {
    redirect("/onboarding");
  }

  const profileName = resolveProfileName(
    membership.profile,
    membership.metadataFullName || membership.email.split("@")[0],
  );
  const householdId = membership.profile.household_id;
  const userId = membership.userId;

  // KHÔNG await ba truy vấn này.
  //
  // Byte đầu tiên vốn đã ra sớm từ trước nhờ `app/loading.tsx` ở root — đo A/B cho thấy 24ms
  // ở cả hai phiên bản. Thứ bị chặn không phải tài liệu, mà là KHUNG APP: trước đây layout
  // await cả ba truy vấn dưới đây rồi mới trả markup, nên người dùng nhìn spinner cho tới khi
  // vòng truy vấn cuối cùng về.
  //
  // Truyền thẳng promise xuống client component: khung app gửi đi ngay sau membership, ba
  // tập dữ liệu này chảy về sau vào đúng ô `Suspense` của chúng. Chúng vẫn chạy song song
  // với nhau như `Promise.all` cũ, và vẫn khởi chạy ngay tại đây chứ không đợi ai gọi.
  //
  // Đo trên `next start` cục bộ, trung vị 4 lần chạy ấm, trang chủ đã đăng nhập: khung app +
  // nội dung trang tới nơi ở 790ms thay vì 1574ms. Tổng thời gian stream gần như không đổi
  // (1574ms → 1583ms) — tức tổng công việc y hệt, chỉ là thứ tự gửi khác đi.
  const clientPromise = createServerSupabaseClient();
  const transactionOptionsPromise = clientPromise.then((supabase) =>
    getTransactionFormOptions(supabase, householdId),
  );
  const recurringDueCountPromise = clientPromise.then((supabase) =>
    getRecurringDueCount(supabase, householdId),
  );
  const notificationsPromise = clientPromise.then((supabase) =>
    getUnreadTransactionNotifications(supabase, userId, householdId),
  );

  return (
    <AppShell
      currentUserId={userId}
      email={membership.profile.email || membership.email}
      householdId={householdId}
      householdName={membership.household.name}
      initials={getInitials(profileName)}
      notificationsPromise={notificationsPromise}
      profileName={profileName}
      recurringDueCountPromise={recurringDueCountPromise}
      todayLabel={formatVietnameseDate(new Date())}
      transactionOptionsPromise={transactionOptionsPromise}
    >
      {children}
    </AppShell>
  );
}

function formatVietnameseDate(date: Date) {
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}
