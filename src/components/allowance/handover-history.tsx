"use client";

import { useActionState } from "react";
import { Trash2 } from "lucide-react";

import { deleteHandoverAction } from "@/app/(app)/allowance/actions";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { EmptyState } from "@/components/ui/status-state";
import { initialAllowanceActionState } from "@/lib/allowance/action-state";
import { formatMoney } from "@/lib/transactions/format";
import type { HandoverRecord } from "@/lib/allowance/data";

export function HandoverHistory({
  memberName,
  records,
  currentUserId,
  onClose,
}: {
  memberName: string;
  records: HandoverRecord[];
  currentUserId: string;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(deleteHandoverAction, initialAllowanceActionState);

  return (
    <Sheet
      description="Hai người cùng ghi được, nên nếu thấy một lần đưa bị ghi hai lần thì xóa bớt ở đây."
      eyebrow="Tiền đang giữ"
      onClose={onClose}
      open
      title={`Lịch sử · ${memberName}`}
    >
      {records.length === 0 ? (
        <EmptyState description="Tháng này chưa có lần đưa tiền nào." title="Chưa có gì" />
      ) : (
        <ul className="space-y-2">
          {records.map((record) => (
            <li
              key={record.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-forest/10 bg-paper-raised/60 px-4 py-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-extrabold">
                  {record.entryType === "return" ? "−" : ""}
                  {formatMoney(record.amount)}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-ink/50">
                  {record.handedOverOn}
                  {record.note ? ` · ${record.note}` : ""}
                </p>
              </div>
              {/* Chỉ người đã ghi mới xóa được — RPC cũng chặn, đây chỉ là ẩn nút cho đỡ bực. */}
              {record.createdBy === currentUserId ? (
                <form action={action}>
                  <input name="id" type="hidden" value={record.id} />
                  <Button
                    aria-label={`Xóa khoản ${formatMoney(record.amount)}`}
                    disabled={pending}
                    size="icon"
                    type="submit"
                    variant="secondary"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </Button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {state.status === "error" && state.message ? (
        <p className="mt-3 text-sm font-semibold text-expense">{state.message}</p>
      ) : null}
    </Sheet>
  );
}
