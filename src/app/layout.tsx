import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";

import { RegisterServiceWorker } from "@/components/pwa/register-service-worker";
import { ToastProvider } from "@/components/ui/toast";

import "./globals.css";

const beVietnamPro = Be_Vietnam_Pro({
  variable: "--font-be-vietnam-pro",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

// Kích thước là ĐIỂM ẢNH LOGIC (pt), còn tệp ảnh là pt × tỉ lệ pixel.
const APPLE_STARTUP_DEVICES = [
  { width: 440, height: 956, ratio: 3 }, // iPhone 16 Pro Max
  { width: 430, height: 932, ratio: 3 }, // iPhone 16 Plus · 15 Pro Max · 14 Pro Max
  { width: 402, height: 874, ratio: 3 }, // iPhone 16 Pro
  { width: 393, height: 852, ratio: 3 }, // iPhone 16 · 15 · 15 Pro · 14 Pro
  { width: 428, height: 926, ratio: 3 }, // iPhone 14 Plus · 13 Pro Max · 12 Pro Max
  { width: 390, height: 844, ratio: 3 }, // iPhone 14 · 13 · 13 Pro · 12 · 12 Pro
  { width: 375, height: 812, ratio: 3 }, // iPhone 13 mini · 12 mini · 11 Pro · XS · X
  { width: 414, height: 896, ratio: 3 }, // iPhone 11 Pro Max · XS Max
  { width: 414, height: 896, ratio: 2 }, // iPhone 11 · XR
  { width: 414, height: 736, ratio: 3 }, // iPhone 8 Plus · 7 Plus · 6s Plus
  { width: 375, height: 667, ratio: 2 }, // iPhone SE · 8 · 7 · 6s
];

const APPLE_STARTUP_IMAGES = APPLE_STARTUP_DEVICES.map(({ width, height, ratio }) => ({
  url: `/splash/${width}x${height}@${ratio}x.png`,
  media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
}));

export const metadata: Metadata = {
  title: {
    default: "Thu Chi Gia Đình",
    template: "%s · Thu Chi Gia Đình",
  },
  description:
    "Ứng dụng quản lý thu chi gia đình mobile-first, sử dụng Next.js và Supabase.",
  applicationName: "Thu Chi Gia Đình",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Thu Chi",
    // iOS KHÔNG đọc `background_color` của manifest — field đó chỉ dành cho Android/Chrome.
    // Thiếu những khai báo dưới đây thì màn hình khởi động PWA là một tấm trống, và iOS vẽ
    // tấm trống đó màu ĐEN: người dùng ngồi nhìn mấy giây đen thui mỗi lần mở app.
    //
    // Media query phải khớp CHÍNH XÁC điểm ảnh logic, tỉ lệ pixel và hướng của máy; lệch một
    // pixel là iOS bỏ qua và quay về nền đen, lặng lẽ, không báo gì. Vì vậy danh sách này
    // được một bài test canh: src/app/apple-startup-image.test.ts kiểm cả khai báo lẫn tệp
    // thật trên đĩa. Sinh lại ảnh bằng `node scripts/generate-splash.mjs`.
    //
    // Máy không có trong danh sách vẫn ra nền đen. Hiện chỉ phủ iPhone (manifest khoá
    // `portrait-primary`), chưa phủ iPad.
    startupImage: APPLE_STARTUP_IMAGES,
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#1F3D2B",
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={beVietnamPro.variable} suppressHydrationWarning>
      <body>
        <a className="skip-link" href="#main-content">Bỏ qua đến nội dung chính</a>
        <RegisterServiceWorker />
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
