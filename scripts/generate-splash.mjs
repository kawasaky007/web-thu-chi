#!/usr/bin/env node
// Sinh màn hình khởi động (apple-touch-startup-image) cho PWA trên iOS.
//
// Vì sao cần: iOS KHÔNG đọc `background_color` của manifest. Thiếu apple-touch-startup-image
// khớp đúng kích thước máy thì iOS lấy một tấm trống, và tấm trống đó hiện ra MÀU ĐEN —
// người dùng nhìn thấy mấy giây đen thui mỗi lần mở app.
//
// Vì sao viết tay thay vì dùng sharp/ffmpeg: repo không có thư viện ảnh nào, và bắt máy của
// người khác phải cài ffmpeg chỉ để sinh lại vài tấm nền phẳng là không đáng. Ở đây chỉ cần
// giải nén PNG, phóng/thu tuyến tính rồi nén lại — `zlib` của Node là đủ.
//
// Chạy: node scripts/generate-splash.mjs
// Thêm máy mới: thêm một dòng vào DEVICES (ở đây VÀ trong src/app/apple-startup-image.test.ts),
// thêm mục tương ứng vào `appleWebApp.startupImage` trong src/app/layout.tsx, và nạp sẵn
// đường dẫn mới trong public/sw.js.

import { deflateSync, inflateSync } from "node:zlib";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ICON = join(ROOT, "public", "icons", "icon-512.png");
const OUT_DIR = join(ROOT, "public", "splash");

// --paper trong src/app/globals.css, cùng màu với `background_color` của manifest.
const PAPER = [0xf5, 0xf1, 0xe8];

// Kích thước tính bằng ĐIỂM ẢNH LOGIC; iOS so khớp media query theo đơn vị này.
const DEVICES = [
  { width: 440, height: 956, ratio: 3 },
  { width: 430, height: 932, ratio: 3 },
  { width: 402, height: 874, ratio: 3 },
  { width: 393, height: 852, ratio: 3 },
  { width: 428, height: 926, ratio: 3 },
  { width: 390, height: 844, ratio: 3 },
  { width: 375, height: 812, ratio: 3 },
  { width: 414, height: 896, ratio: 3 },
  { width: 414, height: 896, ratio: 2 },
  { width: 414, height: 736, ratio: 3 },
  { width: 375, height: 667, ratio: 2 },
];

function decodePng(buffer) {
  if (buffer.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") throw new Error("không phải PNG");
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  const depth = buffer[24];
  const colorType = buffer[25];
  if (depth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`chỉ hỗ trợ PNG 8-bit RGB/RGBA, gặp depth=${depth} colorType=${colorType}`);
  }
  if (buffer[28] !== 0) throw new Error("không hỗ trợ PNG interlaced");

  const parts = [];
  let offset = 8;
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString("ascii");
    if (type === "IDAT") parts.push(buffer.subarray(offset + 8, offset + 8 + length));
    if (type === "IEND") break;
    offset += 12 + length;
  }

  const raw = inflateSync(Buffer.concat(parts));
  const channels = colorType === 6 ? 4 : 3;
  const stride = width * channels;
  const pixels = Buffer.alloc(width * height * 4);
  let previous = Buffer.alloc(stride);

  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride));

    // Bỏ bộ lọc từng dòng theo đúng thứ tự của đặc tả PNG; mỗi byte phụ thuộc byte đã giải
    // trước đó nên bắt buộc chạy tuần tự, không vector hóa được.
    for (let x = 0; x < stride; x += 1) {
      const left = x >= channels ? line[x - channels] : 0;
      const up = previous[x];
      const upLeft = x >= channels ? previous[x - channels] : 0;
      let value = line[x];
      if (filter === 1) value += left;
      else if (filter === 2) value += up;
      else if (filter === 3) value += (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const dl = Math.abs(p - left);
        const du = Math.abs(p - up);
        const dul = Math.abs(p - upLeft);
        value += dl <= du && dl <= dul ? left : du <= dul ? up : upLeft;
      }
      line[x] = value & 0xff;
    }

    for (let x = 0; x < width; x += 1) {
      const to = (y * width + x) * 4;
      const from = x * channels;
      pixels[to] = line[from];
      pixels[to + 1] = line[from + 1];
      pixels[to + 2] = line[from + 2];
      pixels[to + 3] = channels === 4 ? line[from + 3] : 255;
    }
    previous = line;
  }

  return { width, height, pixels };
}

function encodePng(width, height, pixels) {
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filter None: nền phẳng nên lọc thêm không giúp gì
    for (let x = 0; x < width; x += 1) {
      const from = (y * width + x) * 4;
      const to = y * (stride + 1) + 1 + x * 3;
      raw[to] = pixels[from];
      raw[to + 1] = pixels[from + 1];
      raw[to + 2] = pixels[from + 2];
    }
  }

  const chunk = (type, data) => {
    const out = Buffer.alloc(data.length + 12);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, "ascii");
    data.copy(out, 8);
    out.writeInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2; // RGB: màn hình khởi động luôn đục nên không cần kênh alpha
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) | 0;
}

// Song tuyến tính: icon nguồn 512px phải co/giãn về nhiều cỡ khác nhau, lấy mẫu gần nhất
// sẽ thấy rõ răng cưa ở viền bo tròn của logo.
function sampleBilinear(image, fx, fy) {
  const x0 = Math.min(image.width - 1, Math.max(0, Math.floor(fx)));
  const y0 = Math.min(image.height - 1, Math.max(0, Math.floor(fy)));
  const x1 = Math.min(image.width - 1, x0 + 1);
  const y1 = Math.min(image.height - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const out = [0, 0, 0];
  for (let c = 0; c < 3; c += 1) {
    const p00 = image.pixels[(y0 * image.width + x0) * 4 + c];
    const p10 = image.pixels[(y0 * image.width + x1) * 4 + c];
    const p01 = image.pixels[(y1 * image.width + x0) * 4 + c];
    const p11 = image.pixels[(y1 * image.width + x1) * 4 + c];
    out[c] = Math.round(p00 * (1 - tx) * (1 - ty) + p10 * tx * (1 - ty) + p01 * (1 - tx) * ty + p11 * tx * ty);
  }
  return out;
}

function renderSplash(icon, pxWidth, pxHeight) {
  const canvas = Buffer.alloc(pxWidth * pxHeight * 4);
  for (let i = 0; i < pxWidth * pxHeight; i += 1) {
    canvas[i * 4] = PAPER[0];
    canvas[i * 4 + 1] = PAPER[1];
    canvas[i * 4 + 2] = PAPER[2];
    canvas[i * 4 + 3] = 255;
  }

  // Thẻ chiếm 40% cạnh ngắn: đủ lớn để nhận ra logo, đủ nhỏ để không chạm mép ở máy hẹp.
  const card = Math.round(Math.min(pxWidth, pxHeight) * 0.32);
  const radius = Math.round(card * 0.22); // xấp xỉ độ bo của icon ứng dụng iOS
  const left = Math.round((pxWidth - card) / 2);
  const top = Math.round((pxHeight - card) / 2);
  const scale = icon.width / card;

  for (let y = 0; y < card; y += 1) {
    for (let x = 0; x < card; x += 1) {
      // Bo bốn góc: ngoài bán kính thì để nguyên nền kem. Nền của icon vốn đã trắng nên
      // phần còn lại ghép vào trông liền một thẻ trắng, không thấy mối nối.
      const dx = x < radius ? radius - x : x >= card - radius ? x - (card - radius - 1) : 0;
      const dy = y < radius ? radius - y : y >= card - radius ? y - (card - radius - 1) : 0;
      if (dx > 0 && dy > 0 && dx * dx + dy * dy > radius * radius) continue;

      const [r, g, b] = sampleBilinear(icon, x * scale, y * scale);
      const to = ((top + y) * pxWidth + left + x) * 4;
      canvas[to] = r;
      canvas[to + 1] = g;
      canvas[to + 2] = b;
    }
  }

  return encodePng(pxWidth, pxHeight, canvas);
}

const icon = decodePng(readFileSync(ICON));
mkdirSync(OUT_DIR, { recursive: true });

let total = 0;
for (const { width, height, ratio } of DEVICES) {
  const file = join(OUT_DIR, `${width}x${height}@${ratio}x.png`);
  const png = renderSplash(icon, width * ratio, height * ratio);
  writeFileSync(file, png);
  total += png.length;
  console.log(`${width}x${height}@${ratio}x -> ${width * ratio}x${height * ratio}px, ${(png.length / 1024).toFixed(1)} KB`);
}
console.log(`\n${DEVICES.length} tệp, tổng ${(total / 1024).toFixed(1)} KB`);
