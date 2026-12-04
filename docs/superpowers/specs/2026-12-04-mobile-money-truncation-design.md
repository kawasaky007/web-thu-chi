# Số tiền bị cắt trên điện thoại — design

## Ý định

Trên màn hình 375px, số tiền trong app hiện ra dạng `1.020.00...` và
`3.042.00...`. Người dùng mở app để đọc con số; cắt mất đuôi là cắt mất
đúng cái họ cần. Chủ dự án nói đây là thứ khó chịu nhất trong các vấn đề
mobile hiện có, nên sửa trước.

## Mục tiêu

- Không chỗ nào trong app cắt số tiền bằng dấu ba chấm nữa.
- Số dư lớn ở Tổng quan không tràn ra ngoài thẻ.
- Trên desktop, giao diện giữ nguyên kích cỡ chữ như hiện tại.

## Không làm (non-goals)

- Không đổi cách định dạng tiền: vẫn là `1.020.000 đ` đầy đủ, không rút
  gọn thành `1tr`. Đây là lựa chọn của chủ dự án giữa ba phương án.
- Không đổi bố cục (số cột, thứ tự thẻ) của bất kỳ trang nào.
- Không sửa `truncate` đang đặt trên *tên* danh mục / tên thành viên —
  chỗ đó `truncate` là đúng việc của nó.

## Anti-goal

Làm cho số tiền vừa ô bằng cách làm tròn hoặc ẩn bớt chữ số. Một app chi
tiêu hiển thị số sai còn tệ hơn hiển thị số bị cắt, vì người dùng không
nhìn ra là nó sai.

## Ràng buộc

- Tailwind CSS 4, không thêm thư viện.
- jsdom không có layout engine: không test được "chữ có vừa ô không".
  Test chỉ chốt được bất biến về class, phần vừa-ô phải kiểm bằng mắt
  trên preview ở 375px.

## Các phương án đã cân

Ba phương án, dựng mockup cho chủ dự án xem ở bề rộng thật:

1. **Rút gọn** — dùng `formatCompactMoney` đã có sẵn trong
   `src/lib/transactions/format.ts`: `1tr`, `3tr`, `1 tỷ`. Luôn vừa ô,
   chữ vẫn to. Đổi lại là làm tròn: `1.020.000 đ` thành `1tr` mất 20
   nghìn.
2. **Chữ co lại** — giữ số đầy đủ, cỡ chữ co theo bề rộng viewport bằng
   `clamp()`. Không mất chữ số nào; chữ nhỏ hơn hiện tại trên máy hẹp,
   về desktop thì to lại như cũ.
3. **Xếp dọc** — trên mobile mỗi ô một dòng, nhãn trái số phải. Đủ số,
   chữ to, nhưng trang Tổng quan dài hơn và phải cuộn nhiều hơn.

**Chủ dự án chọn phương án 2.** Lý do: đây là app tiền, mất 20 nghìn
trong con số là mất đúng thứ người ta mở app ra để xem, còn chữ nhỏ hơn
5px thì vẫn đọc được.

## Nguyên tắc rút ra (áp cho cả codebase từ nay)

`truncate` chỉ đặt lên văn bản mà mất đuôi vẫn còn nghĩa — tên danh mục,
tên thành viên, tiêu đề giao dịch. **Không bao giờ đặt lên số tiền.**
Số tiền hoặc vừa ô (và co chữ để vừa), hoặc được rút gọn có chủ đích,
chứ không bị cắt.

Khuôn mà codebase này đã dùng đúng ở `transaction-list.tsx` và
`budgets-manager.tsx`: `min-w-0` trên tên để nó nhường chỗ, `shrink-0`
trên tiền để nó không bị bóp.

## Phần đã quyết

Ba chỗ sửa, đều trong class của Tailwind, không đổi logic:

1. `MetricChip` trong `src/components/dashboard/dashboard-view.tsx` —
   bỏ `truncate`, đổi `text-xl` cố định sang `clamp()` có mức trên đúng
   bằng `text-xl` (1.25rem) để desktop không đổi.
2. `MoneyCell` trong
   `src/components/transactions/transaction-summary-strip.tsx` — bỏ
   `truncate` ở dòng số tiền, đổi `text-sm` sang `clamp()` có mức trên
   đúng bằng `text-sm` (0.875rem). Sàn không thấp hơn 0.75rem (12px).
3. Số dư lớn ở Tổng quan (`dashboard-view.tsx`, đoạn "Số dư tháng này")
   — bỏ `max-w-[18rem]`, và hạ hệ số `vw` trong `clamp()` hiện có để
   con số 12 ký tự vừa bề rộng còn lại sau khi trừ icon ví.

Con số cụ thể trong mỗi `clamp()` phải đo trên preview ở 375px rồi mới
chốt, không suy ra bằng số học — bề rộng chữ phụ thuộc font và
`tracking`, tính nhẩm sẽ sai.

## Để lại cho người làm

- Dòng delta trong `MoneyCell` ("không đổi so tháng trước") vẫn
  `truncate`. Đó là văn bản chứ không phải số tiền, và `aria-label` của
  cả ô đã mang nguyên câu nên người dùng screen reader không mất gì.
  Không sửa trong lần này; nếu muốn sửa thì là việc riêng.
- Test: jsdom không đo được layout, nên test chốt bất biến "dòng số tiền
  không mang class `truncate`" — nó đỏ nếu ai đó thêm lại `truncate`.
  Phần "vừa ô" kiểm bằng preview ở 375px và chụp ảnh lại.
