import { describe, expect, it } from "vitest";

import { MAIN_CONTENT_CLASS, MOBILE_FAB_POSITION_CLASS } from "@/components/app/app-shell-layout";

// Đọc số rem ra từ CHÍNH chuỗi class, không từ hằng số chép tay riêng: nếu
// chép tay thì hai bên trôi khỏi nhau mà test vẫn xanh.
function remFromCalc(cls: string, prefix: string) {
  const m = new RegExp(`${prefix}-\\[calc\\(([\\d.]+)rem`).exec(cls);
  return m ? Number(m[1]) : null;
}
function remFromScale(cls: string, prefix: string) {
  const m = new RegExp(`(?:^|\\s)${prefix}-(\\d+)(?:\\s|$)`).exec(cls);
  return m ? Number(m[1]) / 4 : null; // thang spacing của Tailwind: 4 đơn vị = 1rem
}
function rem(cls: string, prefix: string) {
  const v = remFromCalc(cls, prefix) ?? remFromScale(cls, prefix);
  if (v === null) throw new Error(`không đọc được ${prefix} từ: ${cls}`);
  return v;
}

describe("đệm đáy của nội dung so với nút nổi trên mobile", () => {
  it("nội dung cuộn được ra khỏi nút nổi, không bị nút che vĩnh viễn", () => {
    const fabBottom = rem(MOBILE_FAB_POSITION_CLASS, "bottom");
    const fabSize = rem(MOBILE_FAB_POSITION_CLASS, "size");
    const pad = rem(MAIN_CONTENT_CLASS, "pb");
    // Mép trên của nút tính từ đáy màn hình = bottom + chiều cao nút.
    expect(pad).toBeGreaterThanOrEqual(fabBottom + fabSize);
  });

  it("desktop giữ nguyên đệm cũ, vì ở đó không có nút nổi (nút là sm:hidden)", () => {
    expect(MOBILE_FAB_POSITION_CLASS).toContain("sm:hidden");
    expect(MAIN_CONTENT_CLASS).toContain("lg:pb-12");
  });
});
