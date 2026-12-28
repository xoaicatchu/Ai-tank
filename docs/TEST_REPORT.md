# Báo cáo test

Ngày chạy: 28/12/2026. Mọi con số dưới đây lấy từ lượt chạy thật trên máy cloud Linux, không GPU, Chromium dựng hình bằng phần mềm (SwiftShader).

## Kết quả trên bản cuối

| Nhóm | Lệnh | Kết quả |
|---|---|---|
| Vật lý, luật trận, đạn và tiếp tế, AI, server (lưu trong bộ nhớ) | `npx vitest run` | 121/121 đạt |
| Kiểu dữ liệu | `pnpm typecheck`, `npx tsc -p e2e --noEmit` | sạch |
| PvP online đủ một trận, 2 trình duyệt | `npx playwright test pvp` | đạt, 5 phát bắn, 3 vòng, 59 giây |
| Đủ 15 vũ khí bắn trên trình duyệt, mỗi loại từ một xe có mang nó | `npx playwright test weapons` | 3/3 phần đạt |
| Giao diện 1920x1080, 1366x768, 844x390, 932x430 | `npx playwright test screens` | 4/4 đạt, ảnh ở `docs/screenshots/` |
| Rò rỉ bộ nhớ khi chơi nhiều trận | `npx playwright test leak` | đạt, heap 9,4 → 9,9 → 10,3 MB; listener 190 → 193 → 196 |

## Độ nặng trước và sau khi bỏ hình dựng 3D

Đo trên bản một file, màn 844x390, mỗi số là khoảng của nhiều lần chạy. "Máy yếu" là CPU bị làm chậm 4 lần.

| | Trước | Sau |
|---|---|---|
| Ảnh trong game | 3,2 MB | 0,9 MB |
| Trang chơi thử | 6,33 MB | 3,24 MB |
| Mở tới màn chính | 1,1–1,6 giây | 0,5 giây |
| Mở tới màn chính, máy yếu | 2,7–2,9 giây | 1,3–1,7 giây |
| Bấm vào trận tới lúc chơi được, máy yếu | 3,0–3,2 giây | 2,1–2,6 giây |

FPS gần như không đổi trên máy test (dựng hình bằng CPU nên không đại diện cho máy có GPU).

Test PvP gồm: tạo phòng, vào bằng link, sẵn sàng, bắn luân phiên, tải lại trang giữa trận, kết quả, xem lại, đấu lại.

## Chạy trước lần chỉnh cân bằng cuối, chưa chạy lại

| Nhóm | Kết quả |
|---|---|
| Tải: 100 trận, 200 socket, 35 giây, Postgres + Redis, cùng một máy | 800 phát bắn, 0 lỗi; ping p50 1,0 / p95 2,6 / p99 7,8 ms; xác nhận bắn p99 8 ms; 0,47 KB/s mỗi người; RAM server 295 MB |
| Server tích hợp với Postgres 16 + Redis (`TEST_DATABASE_URL`, `TEST_REDIS_URL`) | 20/20 đạt |
| PvP qua Docker và Nginx | đạt, 15 phát bắn, 8 vòng, 2,4 phút |
| `pnpm audit --prod` | không có lỗ hổng đã biết |
| `prisma migrate deploy` | chạy được, schema khớp migration |

Từ đó tới nay đã đổi cân bằng sát thương, gió, đường đạn và toàn bộ hình ảnh; phần lưu trữ và cấu hình Docker không đổi.

## Lỗi do test phát hiện

Một trận PvP kết thúc sau đúng 1 phát. Pháo hạng nặng ném xe ngang gần 280 px, xe đứng gần bờ trượt xuống nước dù còn 834 máu. Đã sửa: giảm lực hất hai loại đạn (260 xuống 175, 200 xuống 165), dời điểm xuất phát vào trong. Test `fair openings` giữ lỗi này không quay lại: xe nhẹ nhất trúng Pháo hạng nặng ở điểm xuất phát phải sống, trên cả 6 bản đồ.

## Chưa kiểm chứng

- Chưa chơi trên điện thoại thật, Safari iOS hay máy có GPU. Màn hình điện thoại chỉ là giả lập kích thước trong Chromium.
- Chưa có số FPS đáng tin, vì máy test không có GPU.
- Chưa chạy hai profile Compose `https` (Caddy) và `share` (cloudflared).
- Image Docker được build với file override cho proxy của máy test (mạng host, chứng chỉ proxy). Chưa build trên mạng thường.
- Độ trễ đo trên cùng một máy, không phải qua Internet.
