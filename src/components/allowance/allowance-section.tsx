"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

import { AllowanceCard } from "@/components/allowance/allowance-card";
import { HandoverForm } from "@/components/allowance/handover-form";
import { HandoverHistory } from "@/components/allowance/handover-history";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/status-state";
import type { AllowanceCard as AllowanceCardData } from "@/lib/allowance/balance";
import type { HandoverRecord } from "@/lib/allowance/data";

export function AllowanceSection({
  cards,
  members,
  handovers,
  currentUserId,
  today,
  isCurrentMonth,
}: {
  cards: AllowanceCardData[];
  members: { id: string; name: string }[];
  handovers: HandoverRecord[];
  currentUserId: string;
  today: string;
  isCurrentMonth: boolean;
}) {
  const [giveTo, setGiveTo] = useState<string | null>(null);
  const [historyFor, setHistoryFor] = useState<AllowanceCardData | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const hasCards = cards.length > 0;

  // Không thẻ và đang xem tháng cũ: im lặng. Nếu hiện ô trống mời ghi tiền ở đây, người dùng sẽ
  // ghi vào tháng đang xem mà không để ý — đúng cái bẫy mà luật "chỉ hiện ở tháng có lần đưa"
  // sinh ra để tránh.
  if (!hasCards && !isCurrentMonth) return null;

  return (
    <section className="mt-4">
      {hasCards ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {cards.map((card) => (
            <AllowanceCard
              key={card.userId}
              card={card}
              // Nút trên thẻ của AI thì ghi cho người ĐÓ. Nếu dùng chung một mặc định, bấm trên
              // thẻ Vợ có thể ghi tiền vào thẻ Chồng mà chẳng báo gì.
              onGive={() => setGiveTo(card.userId)}
              onOpenHistory={() => setHistoryFor(card)}
            />
          ))}
        </div>
      ) : (
        // Đường khởi động: chưa ai từng nhận tiền thì không có thẻ nào, và không có ô này thì
        // không tồn tại cách nào tạo lần đưa đầu tiên ngoài việc insert tay bằng SQL.
        <EmptyState
          action={
            <Button onClick={() => setGiveTo(defaultRecipient(members, currentUserId))}>
              <Plus aria-hidden="true" className="size-4" /> Đưa tiền
            </Button>
          }
          description="Ghi lại lần đưa tiền đầu tiên để cả hai cùng thấy ai đang giữ bao nhiêu, đã chi bao nhiêu."
          title="Chưa theo dõi tiền đang giữ"
        />
      )}

      {notice ? (
        <p className="mt-3 rounded-2xl bg-mint-soft/60 px-4 py-3 text-sm font-semibold text-forest">
          {notice}
        </p>
      ) : null}

      {giveTo ? (
        <HandoverForm
          defaultToUserId={giveTo}
          members={members}
          onClose={() => setGiveTo(null)}
          onSaved={(message) => {
            setNotice(message);
            setGiveTo(null);
          }}
          today={today}
        />
      ) : null}

      {historyFor ? (
        <HandoverHistory
          currentUserId={currentUserId}
          memberName={historyFor.name}
          onClose={() => setHistoryFor(null)}
          records={handovers.filter((record) => record.toUserId === historyFor.userId)}
        />
      ) : null}
    </section>
  );
}

/** Chỉ dùng cho ô trống khởi động, nơi chưa có thẻ nào để biết đang đưa cho ai. */
function defaultRecipient(members: { id: string }[], currentUserId: string) {
  const other = members.find((member) => member.id !== currentUserId);
  return other?.id ?? currentUserId;
}
