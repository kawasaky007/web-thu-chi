import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

import { vietnamMonthDateBounds } from "./balance";
import type { HandoverEntry, HandoverEntryType } from "./balance";

export type HandoverRecord = HandoverEntry & {
  id: string;
  handedOverOn: string;
  note: string | null;
  createdBy: string;
};

/**
 * Migration của tính năng này người dùng tự chạy tay trong Supabase SQL Editor. Cho tới lúc đó
 * bảng chưa tồn tại, và nếu để lỗi ném lên thì CẢ TRANG CHỦ sập — không chỉ phần tiền đang giữ.
 *
 * Nên nuốt đúng một mã lỗi: 42P01 (undefined_table). Mọi lỗi khác vẫn ném, vì chúng là lỗi thật.
 */
function isMissingTable(error: PostgrestError) {
  return error.code === "42P01";
}

function warnMissingTable() {
  console.warn(
    "Bảng allowance_handovers chưa tồn tại — phần tiền đang giữ sẽ ẩn cho tới khi chạy migration " +
      "supabase/migrations/20261207010000_allowance_handovers.sql trong Supabase SQL Editor.",
  );
}

export async function getMonthHandovers(
  supabase: SupabaseClient<Database>,
  householdId: string,
  month: string,
): Promise<HandoverRecord[]> {
  const bounds = vietnamMonthDateBounds(month);
  if (!bounds) return [];

  const { data, error } = await supabase
    .from("allowance_handovers")
    .select("id, to_user_id, entry_type, amount, note, handed_over_on, created_by")
    .eq("household_id", householdId)
    .gte("handed_over_on", bounds.start)
    .lt("handed_over_on", bounds.endExclusive)
    .order("handed_over_on", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    if (!isMissingTable(error)) throw error;
    warnMissingTable();
    return [];
  }

  return data.flatMap((row) => {
    if (row.entry_type !== "handover" && row.entry_type !== "return") return [];
    return [
      {
        id: row.id,
        toUserId: row.to_user_id,
        entryType: row.entry_type as HandoverEntryType,
        amount: Number(row.amount),
        handedOverOn: row.handed_over_on,
        note: row.note,
        createdBy: row.created_by,
      },
    ];
  });
}

/** Toàn thời gian, không riêng tháng nào: quyết định ai được có thẻ. */
export async function getEverReceivedUserIds(
  supabase: SupabaseClient<Database>,
  householdId: string,
): Promise<string[]> {
  const { data, error } = await supabase
    .from("allowance_handovers")
    .select("to_user_id")
    .eq("household_id", householdId);

  if (error) {
    if (!isMissingTable(error)) throw error;
    warnMissingTable();
    return [];
  }

  return [...new Set(data.map((row) => row.to_user_id))];
}
