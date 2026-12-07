"use client";

import { useActionState, useEffect, useMemo, useState } from "react";

import { recordHandoverAction } from "@/app/(app)/allowance/actions";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { initialAllowanceActionState } from "@/lib/allowance/action-state";
import type { HandoverEntryType } from "@/lib/allowance/balance";

export type HandoverFormMember = { id: string; name: string };

export function HandoverForm({
  members,
  defaultToUserId,
  today,
  onClose,
  onSaved,
}: {
  members: HandoverFormMember[];
  defaultToUserId: string;
  today: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [state, action, pending] = useActionState(recordHandoverAction, initialAllowanceActionState);
  const [amount, setAmount] = useState(0);
  const [entryType, setEntryType] = useState<HandoverEntryType>("handover");

  // Một mã cho mỗi lần mở sheet. Bấm nút hai lần sẽ gửi cùng mã, và RPC trả về dòng cũ thay vì
  // tạo dòng thứ hai — rủi ro lớn nhất của tính năng này, vì cả hai vợ chồng đều ghi được.
  const requestId = useMemo(() => crypto.randomUUID(), []);

  // Trước đây chỗ này chỉ gọi onClose(), nên `state.message` chết theo sheet và MỌI lần lưu
  // thành công đều im lặng. Khi đang xem tháng cũ mà ghi vào hôm nay, thẻ không đổi con số nào
  // — người dùng kết luận nút hỏng rồi bấm lại, lần này requestId mới nên ra dòng thứ hai thật.
  useEffect(() => {
    if (state.status === "success") onSaved(state.message ?? "Đã lưu.");
  }, [state.status, state.message, onSaved]);

  return (
    <Sheet
      description="Ghi lại lần đưa tiền mặt. Khoản này không tính vào thu chi của nhà."
      eyebrow="Tiền đang giữ"
      onClose={onClose}
      open
      stickyFooter
      title={entryType === "return" ? "Ghi nhận trả lại" : "Đưa tiền"}
    >
      <form action={action} className="space-y-4">
        <input name="requestId" type="hidden" value={requestId} />
        <input name="entryType" type="hidden" value={entryType} />

        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Loại ghi nhận">
          {(["handover", "return"] as const).map((value) => (
            <Button
              key={value}
              aria-pressed={entryType === value}
              onClick={() => setEntryType(value)}
              type="button"
              variant={entryType === value ? "primary" : "secondary"}
            >
              {value === "handover" ? "Đưa tiền" : "Trả lại"}
            </Button>
          ))}
        </div>

        <CurrencyInput
          error={state.fieldErrors?.amount}
          name="amount"
          onValueChange={setAmount}
          value={amount}
        />

        <label className="block text-sm font-bold text-ink/76">
          <span className="mb-2 block">{entryType === "return" ? "Người trả lại" : "Đưa cho ai"}</span>
          <select
            className="w-full rounded-2xl border border-forest/14 bg-paper-raised/70 px-4 py-3 text-base font-semibold text-ink"
            defaultValue={defaultToUserId}
            name="toUserId"
          >
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
          {state.fieldErrors?.toUserId ? (
            <span className="mt-1 block text-xs font-semibold text-expense">
              {state.fieldErrors.toUserId}
            </span>
          ) : null}
        </label>

        <Input
          defaultValue={today}
          error={state.fieldErrors?.handedOverOn}
          label="Ngày"
          max={today}
          name="handedOverOn"
          type="date"
        />

        <Input
          error={state.fieldErrors?.note}
          hint="Tùy chọn"
          label="Ghi chú"
          name="note"
          placeholder="Ví dụ: tiền tuần"
        />

        {state.status === "error" && state.message ? (
          <p className="text-sm font-semibold text-expense">{state.message}</p>
        ) : null}

        <div className="sticky bottom-0 -mx-5 flex gap-3 border-t border-forest/10 bg-paper px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-4 md:-mx-6 md:px-6 md:pb-6">
          <Button className="flex-1" onClick={onClose} type="button" variant="secondary">
            Hủy
          </Button>
          <Button className="flex-[2]" disabled={pending} type="submit">
            {pending ? "Đang lưu…" : "Lưu"}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
