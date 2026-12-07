import { DashboardView } from "@/components/dashboard/dashboard-view";
import { getCurrentMembership } from "@/lib/auth/session";
import { resolveProfileName } from "@/lib/auth/profile";
import { buildAllowanceCards } from "@/lib/allowance/balance";
import { getEverReceivedUserIds, getMonthHandovers } from "@/lib/allowance/data";
import { currentVietnamMonth, getDashboardReport, vietnamMonthBounds } from "@/lib/dashboard/data";
import { currentVietnamDate } from "@/lib/recurring/data";
import { createServerSupabaseClient } from "@/lib/supabase/server";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function DashboardPage({ searchParams }: { searchParams?: SearchParams } = {}) {
  const membership = await getCurrentMembership();
  const householdId = membership?.profile?.household_id;
  if (!householdId || !membership) return null;

  const params = searchParams ? await searchParams : {};
  const requestedMonth = readParam(params.month);
  const thisMonth = currentVietnamMonth();
  const month = requestedMonth && vietnamMonthBounds(requestedMonth) ? requestedMonth : thisMonth;
  const supabase = await createServerSupabaseClient();

  // Song song, không nối tiếp: phiên trước vừa tối ưu đúng điểm này trên đường tới hạn.
  const [report, handovers, everReceivedUserIds, memberResult] = await Promise.all([
    getDashboardReport(supabase, month),
    getMonthHandovers(supabase, householdId, month),
    getEverReceivedUserIds(supabase, householdId),
    supabase
      .from("profiles")
      .select("id, full_name, email")
      .eq("household_id", householdId)
      .order("full_name", { ascending: true }),
  ]);
  if (memberResult.error) throw memberResult.error;

  const members = memberResult.data.map((profile) => ({
    id: profile.id,
    name: profile.full_name?.trim() || profile.email?.split("@")[0] || "Thành viên",
  }));

  const allowanceCards = buildAllowanceCards({
    month,
    currentMonth: thisMonth,
    members,
    handovers,
    expenseTotals: report.memberTotals
      .filter((total) => total.type === "expense")
      .map((total) => ({ userId: total.userId, amount: total.amount })),
    everReceivedUserIds,
  });

  const profileName = resolveProfileName(
    membership.profile,
    membership.metadataFullName || membership.email.split("@")[0],
  );

  return (
    <DashboardView
      allowanceCards={allowanceCards}
      allowanceHandovers={handovers}
      currentUserId={membership.userId}
      isCurrentMonth={month === thisMonth}
      members={members}
      monthlyBudget={membership.household?.monthly_budget ?? null}
      profileName={profileName}
      report={report}
      today={currentVietnamDate()}
    />
  );
}

function readParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}
