"use client";

import { Suspense, use, useState, type ReactNode } from "react";
import Link from "next/link";
import { LoaderCircle, MessageCircle, PiggyBank, Plus, Sparkles } from "lucide-react";

import { AssistantChat } from "@/components/assistant/assistant-chat";
import { Brand } from "@/components/brand";
import { DesktopNavigation, MobileNavigation } from "@/components/app/navigation";
import { NotificationBell } from "@/components/app/notification-bell";
import { TransactionForm } from "@/components/transactions/transaction-form";
import type { NotificationTransactionItem } from "@/lib/notifications/data";
import type { CategoryOption, MemberOption } from "@/lib/transactions/data";
import { LogoutButton } from "@/components/auth/logout-button";
import { Button } from "@/components/ui/button";
import { MAIN_CONTENT_CLASS, MOBILE_FAB_POSITION_CLASS } from "@/components/app/app-shell-layout";
import { RecurringReminderNotifier } from "@/components/recurring/recurring-reminder-notifier";

export type TransactionOptions = { categories: CategoryOption[]; members: MemberOption[] };
export type NotificationsSnapshot = { items: NotificationTransactionItem[]; unreadCount: number };

/**
 * Ba tập dữ liệu dưới đây nhận vào dạng PROMISE chứ không phải giá trị đã resolve.
 *
 * Trước đây layout `await` cả ba rồi mới trả markup, nên sau spinner của `app/loading.tsx`
 * người dùng không thấy gì cho tới khi vòng truy vấn cuối cùng về. (Byte đầu tiên thì vẫn ra
 * sớm như cũ — đo A/B: 24ms ở cả hai phiên bản. Thứ bị chặn là khung app, không phải tài liệu.)
 *
 * Giờ chỉ `getCurrentMembership` nằm trên đường tới hạn vì nó quyết định redirect. Ba thứ
 * này chảy về sau, và chỉ những phần thật sự cần chúng mới treo trong `Suspense`.
 *
 * Lưu ý: cố tình KHÔNG nuốt lỗi. Promise nào hỏng thì `use()` ném lên error boundary của
 * segment — vẫn là `(app)/error.tsx` như khi `Promise.all` cũ ném.
 *
 * Có một khác biệt thật sự cần biết: lỗi giờ xảy ra SAU khi response đã bắt đầu chảy, nên
 * mã trạng thái đã là 200 và error boundary chạy ở phía client thay vì server. Người dùng
 * vẫn thấy đúng trang lỗi đó, nhưng công cụ giám sát sẽ thấy 200 thay vì 500.
 */
export function AppShell({
  children,
  email,
  householdId,
  householdName,
  initials,
  profileName,
  currentUserId,
  notificationsPromise,
  recurringDueCountPromise,
  transactionOptionsPromise,
  todayLabel,
}: {
  children: ReactNode;
  email: string;
  householdId: string;
  householdName: string;
  initials: string;
  profileName: string;
  currentUserId: string;
  notificationsPromise: Promise<NotificationsSnapshot>;
  recurringDueCountPromise: Promise<number>;
  transactionOptionsPromise: Promise<TransactionOptions>;
  todayLabel: string;
}) {
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);

  return (
    <div className="min-h-dvh">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[17.5rem] flex-col border-r border-forest/10 bg-paper-raised/72 px-5 py-6 backdrop-blur-2xl lg:flex">
        <Brand />
        <DesktopNavigation />

        <div className="mt-auto rounded-[1.6rem] bg-forest p-4 text-paper shadow-[0_20px_60px_rgba(31,61,43,0.22)]">
          <div className="grid size-10 place-items-center rounded-2xl bg-paper/10 text-yellow">
            <Sparkles aria-hidden="true" className="size-5" />
          </div>
          <p className="mt-4 text-sm font-extrabold">Supabase đã kết nối</p>
          <p className="mt-1 text-xs font-medium leading-5 text-paper/58">
            Tài khoản, household và giao dịch đang dùng dữ liệu thật với RLS của Supabase.
          </p>
        </div>

        <LogoutButton
          email={email}
          initials={initials}
          profileName={profileName}
          variant="sidebar"
        />
      </aside>

      <div className="min-h-dvh lg:pl-[17.5rem]">
        <header className="sticky top-0 z-20 border-b border-forest/8 bg-paper/78 px-4 py-3 backdrop-blur-2xl sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <Brand className="lg:hidden" compact />
            <div className="hidden lg:block">
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-forest/44">
                {householdName}
              </p>
              <p className="mt-0.5 text-sm font-bold capitalize text-ink">{todayLabel}</p>
            </div>
            <div className="flex items-center gap-2">
              <Button aria-label="Mở trợ lý Thu Chi" className="hidden sm:inline-flex" onClick={() => setAssistantOpen(true)} size="icon" variant="secondary">
                <MessageCircle aria-hidden="true" className="size-5" />
              </Button>
              <Link
                aria-label="Mục tiêu và quỹ tiết kiệm"
                className="inline-flex size-11 items-center justify-center rounded-2xl border border-forest/14 bg-paper-raised/82 text-forest transition hover:bg-mist/70"
                href="/goals"
              >
                <PiggyBank aria-hidden="true" className="size-5" />
              </Link>
              <Suspense fallback={<NotificationBellPlaceholder />}>
                <NotificationBellSlot
                  currentUserId={currentUserId}
                  householdId={householdId}
                  notificationsPromise={notificationsPromise}
                  recurringDueCountPromise={recurringDueCountPromise}
                  transactionOptionsPromise={transactionOptionsPromise}
                />
              </Suspense>
              <Button className="hidden sm:inline-flex" onClick={() => setQuickAddOpen(true)}>
                <Plus aria-hidden="true" className="size-5" /> Thêm giao dịch
              </Button>
            </div>
          </div>
        </header>

        <main className={MAIN_CONTENT_CLASS} id="main-content" tabIndex={-1}>
          {children}
        </main>
      </div>

      <Button
        aria-label="Thêm giao dịch"
        className={`${MOBILE_FAB_POSITION_CLASS} right-4`}
        onClick={() => setQuickAddOpen(true)}
      >
        <Plus aria-hidden="true" className="size-6" />
      </Button>
      <Button
        aria-label="Mở trợ lý Thu Chi"
        className={`${MOBILE_FAB_POSITION_CLASS} left-4 bg-yellow text-ink shadow-[0_14px_32px_rgba(31,61,43,0.22)] hover:bg-yellow/86`}
        onClick={() => setAssistantOpen(true)}
      >
        <MessageCircle aria-hidden="true" className="size-6" />
      </Button>
      <MobileNavigation />
      {/* Không vẽ ra gì nên fallback để trống: nhắc nhở đến chậm vài trăm mili giây
          không ảnh hưởng ai, còn chặn cả khung app vì nó thì có. */}
      <Suspense fallback={null}>
        <RecurringReminderSlot currentUserId={currentUserId} recurringDueCountPromise={recurringDueCountPromise} />
      </Suspense>
      {/* Hai tấm này chỉ dựng khi người dùng bấm mở. Promise khởi chạy từ lúc nhận request
          nên gần như luôn xong trước cái chạm đầu tiên; fallback chỉ để cú chạm không bị
          "chết" trong trường hợp mạng rất chậm. */}
      {assistantOpen ? (
        <Suspense fallback={<OverlayLoading label="Đang mở trợ lý" />}>
          <AssistantSlot
            currentUserId={currentUserId}
            onClose={() => setAssistantOpen(false)}
            profileName={profileName}
            transactionOptionsPromise={transactionOptionsPromise}
          />
        </Suspense>
      ) : null}
      {quickAddOpen ? (
        <Suspense fallback={<OverlayLoading label="Đang mở biểu mẫu giao dịch" />}>
          <QuickAddSlot
            currentUserId={currentUserId}
            onClose={() => setQuickAddOpen(false)}
            transactionOptionsPromise={transactionOptionsPromise}
          />
        </Suspense>
      ) : null}
    </div>
  );
}

function NotificationBellSlot({
  currentUserId,
  householdId,
  notificationsPromise,
  recurringDueCountPromise,
  transactionOptionsPromise,
}: {
  currentUserId: string;
  householdId: string;
  notificationsPromise: Promise<NotificationsSnapshot>;
  recurringDueCountPromise: Promise<number>;
  transactionOptionsPromise: Promise<TransactionOptions>;
}) {
  // Ba truy vấn chạy song song từ layout, nên chuông chỉ chờ cái chậm nhất chứ không cộng dồn.
  const notifications = use(notificationsPromise);
  const recurringDueCount = use(recurringDueCountPromise);
  const { categories, members } = use(transactionOptionsPromise);

  return (
    <NotificationBell
      categories={categories}
      currentUserId={currentUserId}
      householdId={householdId}
      initialItems={notifications.items}
      initialUnreadCount={notifications.unreadCount}
      members={members}
      recurringDueCount={recurringDueCount}
    />
  );
}

// Phải trùng kích thước nút chuông thật (size-11 rounded-2xl), nếu không hàng nút trên
// header sẽ giật sang một bên đúng lúc dữ liệu về.
function NotificationBellPlaceholder() {
  return (
    <div
      aria-hidden="true"
      className="size-11 rounded-2xl border border-forest/14 bg-paper-raised/82"
      data-testid="notification-bell-placeholder"
    />
  );
}

function RecurringReminderSlot({
  currentUserId,
  recurringDueCountPromise,
}: {
  currentUserId: string;
  recurringDueCountPromise: Promise<number>;
}) {
  return <RecurringReminderNotifier dueCount={use(recurringDueCountPromise)} userId={currentUserId} />;
}

function QuickAddSlot({
  currentUserId,
  onClose,
  transactionOptionsPromise,
}: {
  currentUserId: string;
  onClose: () => void;
  transactionOptionsPromise: Promise<TransactionOptions>;
}) {
  const { categories, members } = use(transactionOptionsPromise);
  return <TransactionForm categories={categories} currentUserId={currentUserId} members={members} onClose={onClose} />;
}

function AssistantSlot({
  currentUserId,
  onClose,
  profileName,
  transactionOptionsPromise,
}: {
  currentUserId: string;
  onClose: () => void;
  profileName: string;
  transactionOptionsPromise: Promise<TransactionOptions>;
}) {
  const { categories } = use(transactionOptionsPromise);
  return <AssistantChat categories={categories} currentUserId={currentUserId} onClose={onClose} profileName={profileName} />;
}

function OverlayLoading({ label }: { label: string }) {
  return (
    <div aria-label={label} className="fixed inset-0 z-50 grid place-items-center bg-ink/46 backdrop-blur-sm" role="status">
      <LoaderCircle aria-hidden="true" className="size-8 animate-spin text-paper" />
    </div>
  );
}
