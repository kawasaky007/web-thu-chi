import { cache } from "react";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Household, Profile } from "@/types/database";

export interface CurrentMembership {
  userId: string;
  email: string;
  metadataFullName: string;
  profile: Profile | null;
  household: Household | null;
}

// Mỗi lần tải một trang, Next render layout RỒI page trong cùng một request, mà cả
// hai đều cần membership — nên hàm này chạy 2 lần, tức 2 getClaims + 4 truy vấn DB
// cho dữ liệu y hệt nhau. `cache` của React gom chúng lại trong phạm vi MỘT request:
// lần gọi thứ hai nhận lại đúng promise của lần đầu. Phạm vi là từng request nên hai
// người dùng khác nhau không bao giờ thấy dữ liệu của nhau.
//
// Lưu ý cho người sửa sau: `cache` CHỈ memo hóa bên trong một lần render RSC. Trong
// vitest nó gọi lại thật — nên đừng viết unit test hòng chứng minh việc gom này;
// số đo thật nằm trong ledger, lấy bằng cách đếm log trên dev server.
export const getCurrentMembership = cache(loadCurrentMembership);

async function loadCurrentMembership(): Promise<CurrentMembership | null> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;

  if (error || !userId) return null;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) throw profileError;

  let household: Household | null = null;
  if (profile?.household_id) {
    const { data: householdRow, error: householdError } = await supabase
      .from("households")
      .select("*")
      .eq("id", profile.household_id)
      .maybeSingle();

    if (householdError) throw householdError;
    household = householdRow;
  }

  return {
    userId,
    email: readClaimString(data.claims.email),
    metadataFullName: readMetadataName(data.claims.user_metadata),
    profile,
    household,
  };
}

function readClaimString(value: unknown) {
  return typeof value === "string" ? value : "";
}

function readMetadataName(value: unknown) {
  if (!value || typeof value !== "object") return "";
  return readClaimString((value as Record<string, unknown>).full_name);
}
