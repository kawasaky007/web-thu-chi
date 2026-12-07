"use server";

import { revalidatePath } from "next/cache";

import { getCurrentMembership } from "@/lib/auth/session";
import { validateHandoverInput } from "@/lib/allowance/validation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { AllowanceActionState } from "@/lib/allowance/action-state";
import type { HandoverField } from "@/lib/allowance/validation";

export async function recordHandoverAction(
  _previousState: AllowanceActionState,
  formData: FormData,
): Promise<AllowanceActionState> {
  const validation = validateHandoverInput({
    amount: readString(formData, "amount"),
    toUserId: readString(formData, "toUserId"),
    entryType: readString(formData, "entryType"),
    handedOverOn: readString(formData, "handedOverOn"),
    note: readString(formData, "note"),
  });
  if (!validation.success) return { status: "error", fieldErrors: validation.fieldErrors };

  const context = await getAllowanceContext();
  if (!context) return sessionError();

  // requestId cố tình KHÔNG đi qua validation: nó không phải thứ người dùng nhập, và một
  // requestId hỏng không nên chặn việc ghi tiền. Hỏng thì coi như không có, RPC sẽ từ chối.
  const requestId = readUuid(formData, "requestId");
  if (!requestId) {
    return { status: "error", message: "Không tạo được mã chống trùng. Vui lòng thử lại." };
  }

  const { error } = await context.supabase.rpc("record_allowance_handover", {
    p_to_user_id: validation.data.toUserId,
    p_entry_type: validation.data.entryType,
    p_amount: validation.data.amount,
    p_handed_over_on: validation.data.handedOverOn,
    p_request_id: requestId,
    p_note: validation.data.note ?? undefined,
  });
  if (error) return mapAllowanceError(error);

  revalidatePath("/");
  const verb = validation.data.entryType === "return" ? "trả lại" : "đưa";
  // Nói rõ NGÀY: người dùng có thể đang xem tháng cũ, ghi vào hôm nay, rồi không thấy thẻ đổi gì.
  return {
    status: "success",
    message: `Đã ghi ${verb} ${formatMoney(validation.data.amount)} ngày ${formatDayLabel(validation.data.handedOverOn)}.`,
  };
}

export async function deleteHandoverAction(
  _previousState: AllowanceActionState,
  formData: FormData,
): Promise<AllowanceActionState> {
  const id = readUuid(formData, "id");
  if (!id) return { status: "error", message: "Không xác định được dòng cần xóa." };

  const context = await getAllowanceContext();
  if (!context) return sessionError();

  const { error } = await context.supabase.rpc("delete_allowance_handover", { p_id: id });
  if (error) return mapAllowanceError(error);

  revalidatePath("/");
  return { status: "success", message: "Đã xóa dòng ghi nhận." };
}

async function getAllowanceContext() {
  const membership = await getCurrentMembership();
  const householdId = membership?.profile?.household_id;
  if (!membership || !householdId) return null;
  return { householdId, userId: membership.userId, supabase: await createServerSupabaseClient() };
}

function readString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function readUuid(formData: FormData, key: string) {
  const value = readString(formData, key).trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value : null;
}

function formatDayLabel(isoDate: string) {
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

function formatMoney(value: number) {
  return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(value)} đ`;
}

function sessionError(): AllowanceActionState {
  return { status: "error", message: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." };
}

const MESSAGE_BY_MARKER: { marker: string; state: AllowanceActionState }[] = [
  {
    // Cùng request_id, khác nội dung: người dùng sửa số rồi gửi lại trên cùng một form.
    // Tải lại trang là có request_id mới.
    marker: "HANDOVER_REQUEST_ID_CONFLICT",
    state: {
      status: "error",
      message: "Lần ghi này đã được lưu với số khác. Tải lại trang rồi ghi lại giúp mình nhé.",
    },
  },
  {
    marker: "HANDOVER_DATE_IN_FUTURE",
    state: { status: "error", fieldErrors: fieldError("handedOverOn", "Không ghi được ngày ở tương lai.") },
  },
  {
    marker: "INVALID_HANDOVER_DATE",
    state: { status: "error", fieldErrors: fieldError("handedOverOn", "Ngày không hợp lệ.") },
  },
  {
    marker: "INVALID_HANDOVER_AMOUNT",
    state: { status: "error", fieldErrors: fieldError("amount", "Số tiền không hợp lệ.") },
  },
  {
    marker: "HANDOVER_NOTE_TOO_LONG",
    state: { status: "error", fieldErrors: fieldError("note", "Ghi chú quá dài.") },
  },
  {
    marker: "MEMBER_NOT_IN_HOUSEHOLD",
    state: { status: "error", fieldErrors: fieldError("toUserId", "Người nhận không thuộc household này.") },
  },
  {
    marker: "INVALID_HANDOVER_TYPE",
    state: { status: "error", fieldErrors: fieldError("entryType", "Loại ghi nhận không hợp lệ.") },
  },
  {
    marker: "HANDOVER_NOT_OWNED",
    state: { status: "error", message: "Chỉ người đã ghi dòng này mới xóa được nó." },
  },
];

function fieldError(field: HandoverField, message: string) {
  return { [field]: message } as Partial<Record<HandoverField, string>>;
}

function mapAllowanceError(error: { code?: string; message?: string }): AllowanceActionState {
  for (const { marker, state } of MESSAGE_BY_MARKER) {
    if (error.message?.includes(marker)) return state;
  }

  // Migration do người dùng tự chạy tay. Thiếu nó thì đây là lỗi đầu tiên họ gặp, nên nói thẳng
  // phải làm gì thay vì để một câu chung chung.
  if (error.code === "42P01" || error.message?.includes("allowance_handovers")) {
    return {
      status: "error",
      message:
        "Chưa có bảng dữ liệu cho tính năng này. Cần chạy migration " +
        "20261207010000_allowance_handovers.sql trong Supabase SQL Editor trước.",
    };
  }

  if (error.message?.includes("AUTH_REQUIRED")) return sessionError();

  switch (error.code) {
    case "23503":
      return { status: "error", message: "Household hoặc thành viên không hợp lệ." };
    case "23505":
      return { status: "error", message: "Dòng này đã được ghi rồi." };
    case "23514":
    case "22023":
      return { status: "error", message: "Số tiền, ngày hoặc dữ liệu ghi nhận không hợp lệ." };
    case "42501":
      return { status: "error", message: "Bạn không có quyền thực hiện thao tác này." };
    default:
      return { status: "error", message: error.message || "Không ghi được. Vui lòng thử lại." };
  }
}
