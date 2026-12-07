/**
 * Phép tính cho "tiền đang giữ". Hàm thuần, không biết gì về Supabase, để test thẳng.
 *
 * Ranh giới nghiệp vụ: tiền rời hũ chung là tiền của người nhận, nên MỌI khoản chi mang tên
 * người đó đều trừ vào đây — kể cả khi ghi vào danh mục Tiền ăn hay Mua sắm, kể cả khi mua đồ
 * cho cả nhà. Không lọc theo danh mục.
 *
 * Phạm vi là từng tháng, không cộng dồn.
 */

export type HandoverEntryType = "handover" | "return";

export type AllowanceCardState = "empty" | "normal" | "overdrawn";

export type HandoverEntry = {
  toUserId: string;
  entryType: HandoverEntryType;
  amount: number;
};

export type AllowanceCard = {
  userId: string;
  name: string;
  handedOver: number;
  spent: number;
  remaining: number;
  /** 0–1, dùng cho bề rộng khúc đậm của thanh. Luôn hữu hạn và không bao giờ vượt 1. */
  spentRatio: number;
  state: AllowanceCardState;
};

/**
 * Mốc tháng dạng NGÀY TRẦN, khác `vietnamMonthBounds` của dashboard (trả timestamptz).
 *
 * Cột `allowance_handovers.handed_over_on` là `date`, nên so với chuỗi timestamptz sẽ khiến
 * Postgres ép kiểu ngầm — dễ lệch đúng một ngày ở biên tháng.
 *
 * BẤT BIẾN ĐANG GÁNH TÍNH ĐÚNG, đừng phá mà không đọc chỗ này: "đã chi" đến từ
 * `get_dashboard_report`, vốn cắt theo timestamptz `[01/T 00:00+07, 01/T+1 00:00+07)`. Hai cửa
 * sổ đó trùng nhau CHỈ VÌ mọi đường ghi `transaction_date` hiện nay đều ghim 00:00:00 hoặc đã
 * quy đổi sang giờ VN. Nếu sau này có đường ghi đặt giờ thật (nhập CSV kèm giờ, hay `now()`),
 * giao dịch sau 17:00 UTC ngày cuối tháng sẽ rơi sang tháng khác ở cửa sổ dashboard trong khi
 * handovers vẫn theo ngày trần — "còn lại" lệch mà KHÔNG có lỗi nào báo ra.
 */
export function vietnamMonthDateBounds(month: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return null;

  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  if (monthNumber < 1 || monthNumber > 12) return null;

  const nextYear = monthNumber === 12 ? year + 1 : year;
  const nextMonth = monthNumber === 12 ? 1 : monthNumber + 1;

  return {
    start: `${year}-${String(monthNumber).padStart(2, "0")}-01`,
    endExclusive: `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`,
  };
}

export function buildAllowanceCards({
  month,
  currentMonth,
  members,
  handovers,
  expenseTotals,
  everReceivedUserIds,
}: {
  month: string;
  currentMonth: string;
  members: { id: string; name: string }[];
  /** Đã lọc sẵn về đúng tháng đang xem. */
  handovers: HandoverEntry[];
  /** Từ `report.memberTotals` đã lọc `type === "expense"`. */
  expenseTotals: { userId: string | null; amount: number }[];
  /** Toàn thời gian, không riêng tháng này. */
  everReceivedUserIds: string[];
}): AllowanceCard[] {
  const everReceived = new Set(everReceivedUserIds);

  const handedOverByUser = new Map<string, number>();
  for (const entry of handovers) {
    const signed = entry.entryType === "return" ? -entry.amount : entry.amount;
    handedOverByUser.set(entry.toUserId, (handedOverByUser.get(entry.toUserId) ?? 0) + signed);
  }

  const spentByUser = new Map<string, number>();
  for (const total of expenseTotals) {
    // Giao dịch không gắn thành viên nào thì không thuộc về ví của ai cả.
    if (!total.userId) continue;
    spentByUser.set(total.userId, (spentByUser.get(total.userId) ?? 0) + total.amount);
  }

  const isCurrentMonth = month === currentMonth;

  return members.flatMap((member) => {
    if (!everReceived.has(member.id)) return [];

    // Dashboard cho lướt tới bất kỳ tháng nào. Thẻ chỉ hiện ở tháng có lần đưa tiền — nếu không,
    // mở một tháng trước khi có tính năng sẽ ra "0 trừ toàn bộ chi tháng đó" = âm vài triệu, kèm
    // dòng giải thích sai hẳn ngữ cảnh. Riêng tháng hiện tại luôn hiện, để còn chỗ bấm nút đưa
    // lần đầu.
    const hasHandoverThisMonth = handedOverByUser.has(member.id);
    if (!hasHandoverThisMonth && !isCurrentMonth) return [];

    const handedOver = handedOverByUser.get(member.id) ?? 0;
    const spent = spentByUser.get(member.id) ?? 0;
    const remaining = handedOver - spent;

    // Kẹp ở 1 chỉ để VẼ. Con số tiền không bị kẹp: còn lại vẫn âm đúng như thực tế.
    const spentRatio = handedOver <= 0 ? 0 : Math.min(spent / handedOver, 1);

    const state: AllowanceCardState =
      remaining < 0 ? "overdrawn" : handedOver === 0 && spent === 0 ? "empty" : "normal";

    return [{ userId: member.id, name: member.name, handedOver, spent, remaining, spentRatio, state }];
  });
}
