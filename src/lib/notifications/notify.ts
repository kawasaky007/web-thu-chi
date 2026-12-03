import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

import { formatRecurringNotificationText, formatTransactionNotificationText } from "./format";
import { sendTransactionPushNotifications } from "./push";
import { sendTelegramMessage } from "./telegram";

export type NotifyActor = { name: string; email: string | null };

type Channel = { name: string; run: () => Promise<void> };

// Hai hàm sự kiện riêng thay vì một hàm nhận cờ chọn kênh: đường định kỳ không
// gửi push, và một tham số `channels` sẽ đẩy quyết định đó ra chỗ gọi.
export async function notifyNewTransaction(
  supabase: SupabaseClient<Database>,
  input: { actor: NotifyActor; type: "income" | "expense"; amount: number; categoryName: string },
): Promise<void> {
  const { title, body } = formatTransactionNotificationText(
    input.actor.name,
    input.type,
    input.amount,
    input.categoryName,
  );

  const channels: Channel[] = [
    {
      name: "push",
      run: () => sendTransactionPushNotifications(supabase, { title, body, url: "/transactions" }),
    },
  ];

  if (!shouldSkipTelegram(input.actor)) {
    channels.push({ name: "Telegram", run: () => sendTelegramMessage(`${title}\n${body}`) });
  }

  await runChannels(channels);
}

export async function notifyRecurringMaterialized(
  input: { actor: NotifyActor; generatedCount: number },
): Promise<void> {
  // Một lần bấm nút sinh ra tối đa 48 kỳ nhưng chỉ một tin nhắn tổng.
  if (input.generatedCount <= 0) return;
  if (shouldSkipTelegram(input.actor)) return;

  await runChannels([
    {
      name: "Telegram",
      run: () => sendTelegramMessage(formatRecurringNotificationText(input.actor.name, input.generatedCount)),
    },
  ]);
}

// Chủ dự án tự tay tạo giao dịch thì không cần Telegram nhắc lại. Push vẫn chạy
// vì push chỉ đi tới các thành viên khác.
function shouldSkipTelegram(actor: NotifyActor): boolean {
  const ownerEmail = process.env.TELEGRAM_OWNER_EMAIL?.trim().toLowerCase();
  if (!ownerEmail) return false;

  // Chỉ trim + lowercase. Gộp dấu chấm hay bỏ phần +tag là quy ước riêng của
  // vài nhà cung cấp, không phải chuẩn email: áp dụng chung sẽ im lặng bỏ
  // thông báo của một người khác.
  const actorEmail = actor.email?.trim().toLowerCase();
  if (!actorEmail) return false;

  return actorEmail === ownerEmail;
}

// Một kênh hỏng không được chặn kênh còn lại, và không kênh nào được làm hỏng
// giao dịch đã lưu thành công.
async function runChannels(channels: Channel[]): Promise<void> {
  // Bọc trong async để lỗi ném đồng bộ cũng thành rejection, không lọt ra ngoài.
  const results = await Promise.allSettled(channels.map(async (channel) => channel.run()));

  results.forEach((result, index) => {
    if (result.status === "rejected") {
      console.error(`Không thể gửi thông báo qua ${channels[index].name}:`, result.reason);
    }
  });
}
