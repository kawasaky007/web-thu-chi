import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

// `next/font/google` chỉ chạy được trong pipeline build của Next, nên phải thay thế mới
// import được layout. Bài test này chỉ quan tâm tới `metadata`, không đụng tới font.
vi.mock("next/font/google", () => ({
  Be_Vietnam_Pro: () => ({ variable: "--font-be-vietnam-pro", className: "font-mock" }),
}));

const { metadata } = await import("@/app/layout");

// iOS KHÔNG dùng `background_color` của manifest cho màn hình khởi động PWA — field đó chỉ
// Android/Chrome đọc. iOS chỉ nhận `apple-touch-startup-image`, và chỉ khi media query khớp
// CHÍNH XÁC kích thước điểm ảnh logic, tỉ lệ pixel và hướng màn hình của máy. Không khớp thì
// iOS lấy một tấm trống, và tấm trống đó hiện ra màu đen.
//
// Người dùng quay lại màn hình đen 4,8 giây mỗi lần mở app trên iPhone 16 Pro Max
// (440×956pt @3x = 1320×2868px). Máy đó phải nằm trong danh sách dưới đây.
//
// Thêm máy mới: thêm một dòng vào DEVICES rồi chạy `node scripts/generate-splash.mjs`.
const DEVICES = [
  { name: "iPhone 16 Pro Max", width: 440, height: 956, ratio: 3 },
  { name: "iPhone 16 Plus / 15 Pro Max / 14 Pro Max", width: 430, height: 932, ratio: 3 },
  { name: "iPhone 16 Pro", width: 402, height: 874, ratio: 3 },
  { name: "iPhone 16 / 15 / 15 Pro / 14 Pro", width: 393, height: 852, ratio: 3 },
  { name: "iPhone 14 Plus / 13 Pro Max / 12 Pro Max", width: 428, height: 926, ratio: 3 },
  { name: "iPhone 14 / 13 / 13 Pro / 12 / 12 Pro", width: 390, height: 844, ratio: 3 },
  { name: "iPhone 13 mini / 12 mini / 11 Pro / XS / X", width: 375, height: 812, ratio: 3 },
  { name: "iPhone 11 Pro Max / XS Max", width: 414, height: 896, ratio: 3 },
  { name: "iPhone 11 / XR", width: 414, height: 896, ratio: 2 },
  { name: "iPhone 8 Plus / 7 Plus / 6s Plus", width: 414, height: 736, ratio: 3 },
  { name: "iPhone SE / 8 / 7 / 6s", width: 375, height: 667, ratio: 2 },
];

type StartupImage = { url: string; media?: string };

function startupImages(): StartupImage[] {
  const entry = metadata.appleWebApp;
  if (!entry || typeof entry === "boolean") return [];
  const images = entry.startupImage;
  if (!images) return [];
  const list = Array.isArray(images) ? images : [images];
  return list.map((image) => (typeof image === "string" ? { url: image } : image));
}

describe("màn hình khởi động PWA trên iOS", () => {
  it("khai báo đủ mọi máy trong danh sách, mỗi máy một media query khớp chính xác", () => {
    const images = startupImages();
    expect(images.length).toBeGreaterThanOrEqual(DEVICES.length);

    for (const device of DEVICES) {
      // iOS so khớp theo điểm ảnh LOGIC chứ không phải pixel vật lý, và cần cả ba điều kiện.
      // Thiếu `orientation` thì một máy có thể nhận nhầm ảnh của máy khác cùng cỡ.
      const match = images.find(
        (image) =>
          image.media?.includes(`(device-width: ${device.width}px)`) &&
          image.media.includes(`(device-height: ${device.height}px)`) &&
          image.media.includes(`(-webkit-device-pixel-ratio: ${device.ratio})`) &&
          image.media.includes("(orientation: portrait)"),
      );
      expect(match, `thiếu màn hình khởi động cho ${device.name}`).toBeDefined();
    }
  });

  it("mọi tệp được khai báo đều có thật và đúng kích thước pixel của máy đó", () => {
    // Khai báo trỏ vào tệp không tồn tại thì iOS lặng lẽ quay lại nền đen — không lỗi,
    // không cảnh báo. Nên phải kiểm tệp có thật, và đúng cỡ, ngay tại đây.
    for (const device of DEVICES) {
      const file = join(process.cwd(), "public", "splash", `${device.width}x${device.height}@${device.ratio}x.png`);
      expect(existsSync(file), `thiếu tệp ${file}`).toBe(true);

      // Đọc IHDR của PNG: 8 byte chữ ký, 4 byte độ dài, 4 byte "IHDR", rồi rộng và cao.
      const header = readFileSync(file).subarray(16, 24);
      expect(
        [header.readUInt32BE(0), header.readUInt32BE(4)],
        `sai kích thước ở ${device.name}`,
      ).toEqual([device.width * device.ratio, device.height * device.ratio]);
    }
  });

  it("service worker không chặn /splash/ khỏi lớp cache", () => {
    // sw.js mặc định BỎ QUA mọi request không nằm trong precache và không phải /_next/static,
    // nên nếu không khai báo gì thì ảnh khởi động chẳng bao giờ vào cache.
    //
    // Cố ý cache lúc chạy chứ không nạp sẵn: cả bộ nặng ~1,76 MB mà mỗi máy chỉ cần một tấm.
    //
    // Lưu ý cho người sửa sau: chưa kiểm chứng được iOS lấy ảnh khởi động qua service worker
    // hay WebKit tự lấy ngoài luồng. Dòng này là bảo hiểm rẻ tiền, KHÔNG phải bảo đảm rằng
    // lần mở đầu tiên sẽ không đen.
    const serviceWorker = readFileSync(join(process.cwd(), "public", "sw.js"), "utf8");
    expect(serviceWorker).toContain('url.pathname.startsWith("/splash/")');
  });
});
