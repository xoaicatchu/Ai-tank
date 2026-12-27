# Báo cáo test

Ngày chạy: 27/12/2026. Mọi con số dưới đây lấy từ lượt chạy thật trên máy cloud Linux, không GPU, Chromium dựng hình bằng phần mềm (SwiftShader).

## Kết quả trên bản cuối

| Nhóm | Lệnh | Kết quả |
|---|---|---|
| Vật lý, địa hình | `npx vitest run packages/physics` | 20/20 đạt |
| Luật trận, vũ khí, AI, cân bằng | `npx vitest run packages/game-engine` | 67/67 đạt |
| Server tích hợp, lưu trong bộ nhớ | `npx vitest run apps/server` | 20/20 đạt |
| Kiểu dữ liệu | `pnpm typecheck`, `npx tsc -p e2e --noEmit` | sạch |
| PvP online đủ một trận, 2 trình duyệt | `npx playwright test pvp` | đạt, 5 phát bắn, 3 vòng, 56 giây (sau khi thay đồ họa 3D) |
| Đủ 15 vũ khí bắn trên trình duyệt | `npx playwright test weapons` | 3/3 phần đạt |
| Giao diện 1920x1080, 1366x768, 844x390, 932x430 | `npx playwright test screens` | 4/4 đạt, ảnh ở `docs/screenshots/` |
| Rò rỉ bộ nhớ khi chơi nhiều trận | `npx playwright test leak` | đạt, heap 9,6 → 10,1 → 10,5 MB; listener 189 → 192 → 195 |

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
