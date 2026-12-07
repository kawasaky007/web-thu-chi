import { currentVietnamDate } from "@/lib/recurring/data";
import { normalizeTransactionNote } from "@/lib/transactions/validation";

import type { HandoverEntryType } from "./balance";

export const HANDOVER_NOTE_MAX_LENGTH = 240;
export const HANDOVER_AMOUNT_MAX = 1_000_000_000_000;

export type HandoverField = "amount" | "toUserId" | "entryType" | "handedOverOn" | "note";

export type HandoverInput = {
  toUserId: string;
  entryType: HandoverEntryType;
  amount: number;
  handedOverOn: string;
  note: string | null;
};

const handoverEntryTypes: HandoverEntryType[] = ["handover", "return"];

/**
 * `CurrencyInput` hiển thị và gửi lên chuỗi đã định dạng ("500.000 đ"), không phải số trần.
 * Bỏ hết ký tự không phải chữ số là cách chính component đó đang đọc giá trị người dùng gõ.
 */
export function parseCurrencyAmount(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits ? Number(digits) : 0;
}

export function validateHandoverInput(
  raw: Record<HandoverField, string>,
  today = currentVietnamDate(),
) {
  const fieldErrors: Partial<Record<HandoverField, string>> = {};

  const toUserId = raw.toUserId.trim();
  const entryType = handoverEntryTypes.find((value) => value === raw.entryType);
  const amount = parseCurrencyAmount(raw.amount ?? "");
  const handedOverOn = (raw.handedOverOn ?? "").trim();
  const note = normalizeTransactionNote(raw.note ?? "");

  // Cố ý KHÔNG kiểm người nhận có cùng household: tầng này không biết ai đang đăng nhập.
  // Việc đó thuộc về RPC, nơi có auth.uid(). Nhà chỉ một người thì tự đưa cho mình vẫn hợp lệ.
  if (!toUserId) fieldErrors.toUserId = "Vui lòng chọn người nhận tiền.";
  if (!entryType) fieldErrors.entryType = "Loại ghi nhận không hợp lệ.";

  if (amount <= 0) fieldErrors.amount = "Số tiền phải lớn hơn 0.";
  else if (amount > HANDOVER_AMOUNT_MAX) fieldErrors.amount = "Số tiền quá lớn.";

  if (!isDateOnly(handedOverOn)) fieldErrors.handedOverOn = "Ngày không hợp lệ.";
  else if (handedOverOn > today) {
    // Đưa tiền là việc đã xảy ra. Ngày tương lai luôn là nhầm, và nó đẩy số sang tháng khác.
    fieldErrors.handedOverOn = "Không ghi được ngày ở tương lai.";
  }

  if (note && note.length > HANDOVER_NOTE_MAX_LENGTH) {
    fieldErrors.note = `Ghi chú tối đa ${HANDOVER_NOTE_MAX_LENGTH} ký tự.`;
  }

  if (Object.keys(fieldErrors).length > 0 || !entryType) {
    return { success: false as const, fieldErrors };
  }

  return {
    success: true as const,
    data: { toUserId, entryType, amount, handedOverOn, note } satisfies HandoverInput,
  };
}

function isDateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return !Number.isNaN(new Date(`${value}T00:00:00+07:00`).getTime());
}
