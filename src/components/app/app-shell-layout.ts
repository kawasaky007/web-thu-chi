/** Hai chuỗi class này phải ở cạnh nhau vì chúng ràng buộc lẫn nhau.
 *
 * Trên mobile có hai nút nổi `fixed` ở đáy ("Thêm giao dịch", "Mở trợ lý").
 * Nội dung chính phải có đệm đáy lớn hơn mép trên của nút, nếu không phần
 * cuối trang VĨNH VIỄN nằm dưới nút — cuộn hết cỡ cũng không lôi ra được.
 * Đo ngày 2026-12-04 ở 375px: đệm 128px, mép trên nút ở 162px, bị che 34px;
 * đúng chỗ số tiền 1.020.000 đ bị nút che mất một phần.
 *
 * Ràng buộc: pb(mobile) >= bottom(nút) + size(nút). app-shell-layout.test.ts
 * đọc thẳng hai chuỗi dưới đây và chốt bất đẳng thức đó.
 */
export const MOBILE_FAB_POSITION_CLASS =
  "fixed bottom-[calc(6.6rem+env(safe-area-inset-bottom))] z-30 size-14 rounded-full p-0 sm:hidden";

export const MAIN_CONTENT_CLASS =
  "mx-auto w-full max-w-6xl px-4 pb-[calc(11rem+env(safe-area-inset-bottom))] pt-6 sm:px-6 sm:pb-32 sm:pt-8 lg:px-8 lg:pb-12";
