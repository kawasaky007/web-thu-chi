"use client";

import { History, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatMoney } from "@/lib/transactions/format";
import type { AllowanceCard as AllowanceCardData } from "@/lib/allowance/balance";

/**
 * `formatMoney` dùng chung bỏ dấu (Math.abs), nên số âm phải tự gắn dấu ở đây — nếu không,
 * "còn lại −150.000" sẽ hiện thành "150.000" và nói ngược hẳn sự thật.
 *
 * Dùng U+2212 (−) chứ không phải gạch nối, để không bị xuống dòng tách khỏi con số.
 */
function formatSigned(value: number) {
  return value < 0 ? `−${formatMoney(value)}` : formatMoney(value);
}

export function AllowanceCard({
  card,
  onGive,
  onOpenHistory,
}: {
  card: AllowanceCardData;
  onGive: () => void;
  onOpenHistory: () => void;
}) {
  const isOverdrawn = card.state === "overdrawn";
  const isEmpty = card.state === "empty";

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 text-sm font-extrabold text-forest">Tiền đang giữ · {card.name}</p>
          <Button
            aria-label={`Lịch sử đưa tiền cho ${card.name}`}
            onClick={onOpenHistory}
            size="icon"
            variant="secondary"
          >
            <History aria-hidden="true" className="size-4" />
          </Button>
        </div>

        <p className="mt-3 text-[0.68rem] font-extrabold uppercase tracking-[0.11em] text-forest/50">
          Còn lại
        </p>
        {/*
          Không `truncate`: số tiền hàng tỉ phải xuống dòng hoặc co lại chứ không bị cắt cụt.
          Cỡ chữ dùng clamp theo bề rộng màn hình, đúng cách đã sửa ở PR #4.
        */}
        <p
          className={`text-[clamp(1.5rem,8vw,2.25rem)] font-extrabold leading-tight tracking-[-0.03em] ${
            isOverdrawn ? "text-expense" : isEmpty ? "text-ink/30" : "text-ink"
          }`}
          data-state={card.state}
          data-testid="allowance-remaining"
        >
          {formatSigned(card.remaining)}
        </p>

        <div className="mt-3 flex h-3.5 overflow-hidden rounded-full bg-forest/10">
          <div
            className={isOverdrawn ? "bg-expense" : "bg-forest"}
            data-testid="allowance-bar-spent"
            style={{ width: `${card.spentRatio * 100}%` }}
          />
          {/*
            Điều kiện là `handedOver > 0`, KHÔNG phải `spentRatio > 0`. Vừa đưa tiền mà chưa chi
            gì là trạng thái phổ biến nhất ngay sau khi ghi — lúc đó spentRatio bằng 0, và nếu
            lấy nó làm điều kiện thì thanh rỗng trơn, trông y hệt thẻ chưa đưa đồng nào.
          */}
          {!isOverdrawn && card.handedOver > 0 ? (
            <div
              className="bg-mint"
              data-testid="allowance-bar-remaining"
              style={{ width: `${(1 - card.spentRatio) * 100}%` }}
            />
          ) : null}
        </div>

        {isEmpty ? (
          <p className="mt-3 text-xs font-semibold text-ink/50">Tháng này chưa đưa đồng nào.</p>
        ) : (
          <div className="mt-3 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[0.62rem] font-extrabold uppercase tracking-[0.09em] text-ink/42">
                Đã đưa
              </p>
              <p className="mt-0.5 text-sm font-extrabold" data-testid="allowance-handed-over">
                {formatSigned(card.handedOver)}
              </p>
            </div>
            <div className="min-w-0 text-right">
              <p className="text-[0.62rem] font-extrabold uppercase tracking-[0.09em] text-ink/42">
                Đã chi
              </p>
              <p className="mt-0.5 text-sm font-extrabold" data-testid="allowance-spent">
                {formatMoney(card.spent)}
              </p>
            </div>
          </div>
        )}

        {isOverdrawn ? (
          <p className="mt-3 text-xs font-semibold leading-relaxed text-expense">
            Đã tiêu quá {formatMoney(card.remaining)} so với phần nhận tháng này — có thể là tiền
            dư tháng trước.
          </p>
        ) : null}

        <Button className="mt-4 w-full" onClick={onGive}>
          <Plus aria-hidden="true" className="size-4" /> {isEmpty ? "Đưa tiền" : "Đưa thêm tiền"}
        </Button>
      </CardContent>
    </Card>
  );
}
