# Báo cáo test

## 2027-01-01, 0 giờ (giờ Việt Nam): nút BẮN trôi khỏi màn hình ở 5 giây cuối lượt
- Nguyên nhân: nút BẮN nhận class `hurry` khi còn từ 5 giây, trùng tên với khung nút Tua nhanh trong `hud.css` nên bị lấy luôn vị trí của khung đó. Lệch 158 px ở 1366x768, 124 px ở 844x390; cửa sổ hẹp 700x900 không bị. Lần bài đấu online trượt hôm 31/12 cũng là lỗi này, không phải do máy bận.
- Sửa: hai tên class riêng (`fast-box`, `dk-fire-last`).
- Bài mới `fire` (3 khổ màn hình): vị trí nút giữ nguyên từ đầu lượt, qua 5 giây cuối, lượt địch, tới lượt sau. Trước khi sửa trượt 2/3, sau khi sửa đạt 3/3. Chạy lại `desk` và `pvp`: đạt cả 4.
- Chưa thử trên iPhone thật.

## 2026-12-31, khuya (giờ Việt Nam): skill tấn công chỉ có tác dụng khi bắn trúng
- Bài mới: bấm skill không làm ai mất máu; 5 skill đi theo đạn đều chạy đúng một lần khi trúng; trượt thì mất skill và không được gì; nạp rồi gỡ ra không mất; bật Bay hoặc hết lượt không mất.
- Playwright 16 bài: 15 đạt lượt đầu, bài hai người đấu online hết giờ lượt khi máy đang bận, chạy lại riêng thì đạt.
- Giả lập 90 trận mỗi skill, một bên mang và bên kia không: Tên lửa 53%, Laser 54%, Thiêu đốt 53%, Hút máu 57%, Đóng băng 49%, Lá chắn 57%, Sửa xe 53% thắng.
- Bàn 5, 8, 10, 13, 15, 20 so với bản trước (41 đến 60 trận mỗi bàn): chênh từ thêm 4 đến bớt 11 điểm phần trăm, nằm trong sai số.
- Đã xem ảnh cả 5 skill trong trận ở 844x390, Hút máu ở 1366x768. Màn hình chính nằm ngang từ 660 đến 1000 điểm ảnh: hàng nút không còn đè khung chọn xe.

## 2026-12-31, tối (giờ Việt Nam): điện thoại mặc định màn hình ngang
- Playwright 16 bài: 15 đạt lượt đầu, bài `desk` lệch lực 3 đơn vị vì lúc đó máy đang chạy thêm hai trình duyệt khác, chạy lại riêng thì đạt. Bài mới `turn` thử ở 393x700 cầm dọc: khung ngang, gõ tên, đổi trong Cài đặt, kéo cần lái đúng hướng, xoay máy thật giữa trận.
- Vitest phần web 61/61. Máy chủ không đổi.
- Đã xem ảnh trang chính, các menu, trận đấu, kết quả ở khổ ngang 568x320 đến 740x393.
- Chưa thử trên iPhone thật, chưa thử trên Safari (máy test chỉ có Chromium).

## 2026-12-31, cuối chiều (giờ Việt Nam): giữ để bắn khi có chuột, tự căn từ bàn 2, bố cục gọn mới
- Vitest phần web 61/61. Luật chơi và máy chủ không đổi nên không chạy lại phần còn lại.
- Playwright: chạy đủ 15 bài, 14 đạt. Bài điện thoại đấu online với máy tính hỏng vì trận kết thúc ở phát thứ 3 (hai phát chí mạng đúng tâm, 500 mỗi phát) trước lúc test tải lại trang; đã cho test tải lại sau 2 phát, chạy lại cả 2 bài đấu online đều đạt. Có bài mới cho cửa sổ hẹp có chuột (700x900).
- Đã xem ảnh ở 393x740, 360x640, 844x390 (cảm ứng), 700x900, 1000x500, 1366x768 (chuột).
- Chưa đo việc bỏ đường đạn làm bàn 2 trở đi khó hơn bao nhiêu với người thật.

## 2026-12-31, chiều (giờ Việt Nam): 8 skill mới, lửa và băng mới, xe một hàng, nút thêm vào màn hình chính
- Vitest 227/227; sau khi chỉnh máu 2 trùm đầu chỉ chạy lại các bài liên quan (60 và 20 bài, đều đạt). Playwright 14/14, có 2 bài hai người đấu online. Sau đó chỉ sửa CSS màn hình chính cho điện thoại nằm ngang và máy tính bảng.
- Bắn đúp cũ: 240 phát giả lập, trúng giữa xe được khoảng 1,9 lần, trúng lệch chỉ 1,5 đến 1,8 lần, 31 đến 47 trong 228 phát không được thêm gì.
- 8 skill, mỗi skill 90 trận, một bên mang và bên kia không: 54 đến 68%, Dịch xe 43%. Lá chắn đo ở mức 30%, sau đó giảm còn 25%.
- Độ khó bàn 2, 8, 13, 15, 16, 20 gần bằng bản trước (48 trận mỗi bàn, sai số lớn, khoảng 10 điểm phần trăm). Trùm bàn 5 và 10 khó lên, đã giảm máu và chỉ còn 1 skill tấn công.
- Chưa thử trên iPhone thật, chưa bấm thử việc thêm vào màn hình chính trên máy thật.

## 2026-12-29, tối (giờ Việt Nam): cách bắn mới, một đường đạn, nâng cấp, 4 bản đồ mới
- Vitest 171/171: có bài kiểm tra mọi loại đạn, mọi xe, mọi cấp nâng cấp bay cùng một đường; từng skill đều có tác dụng đo được; xu chỉ cộng một lần mỗi trận; hai người một máy không dùng nâng cấp.
- Bản offline: chơi trọn bàn 1 ở 393x720, 844x390 và 1440x810 rồi sang bàn 2.
- Playwright 14 bài: lượt đầu 10 đạt. 2 bài màn hình dọc hỏng vì ô xu đè nút Lịch sử ở bản online (đã sửa trong game), 1 bài vì test cũ (`desk`), 1 bài hai người online hết 12 giây chờ nút BẮN lúc máy đang chạy nhiều việc, chạy lại đạt mà không sửa gì. Chạy lại cả 4 đều đạt.
- Chưa thử trên iPhone thật.

## 2026-12-29, chiều (giờ Việt Nam): 2 skill, bàn khó dần, chuột và bàn phím, độ nét tối đa
- Vitest: 128/128 bài đạt (thêm 7 bài cho 2 skill và bàn).
- Máy đấu máy, 60 trận mỗi mức với cùng một đối thủ: máy ở bàn 1 thắng 25%, bàn 3 28%, bàn 5 52%, bàn 9 70%, bàn 14 80%, bàn 20 85%, bàn 30 87%.
- Playwright 14 bài: lượt đầu 10 đạt. 3 bài hỏng vì test còn tìm bố cục cũ, 1 bài (`desk`) cho thấy góc ngắm bị lệch khi chuột đi chậm xuống bảng nút, đã sửa trong game. Chạy lại 4 bài đó đều đạt.
- Chơi thật bằng chuột trên bản offline: thắng bàn 1, bấm Enter sang bàn 2.
- Lỗi hình tìm thấy: Phaser đặt `image-rendering: pixelated`, nên cạnh bị răng cưa khi canvas không khớp 1:1 với màn hình (Windows phóng 125%). Đã tắt.
- Chưa đo tốc độ khung hình trên máy có GPU; màn hình thường giờ vẽ gấp 4 số điểm ảnh.

## 2026-12-28, 20:20 (giờ Việt Nam): làm lại phần ngắm bắn
- Vitest 121/121 sau khi đổi khoảng cách xuất phát 1v1 và bán kính trúng xe (25 px); 81/81 bài engine chạy lại sau khi chỉnh máy mức Thường.
- Playwright 12/12 trên bản build mới (pvp 2, leak 1, screens 6, weapons 3). Lần chạy trước đó hỏng 2 bài pvp vì `dist` của server và web còn là bản cũ: phải build trước khi chạy.
- Sau đó chỉ đổi màu mặt đất và bóng xe: typecheck, build offline và xem lại 6 bản đồ; không chạy lại Playwright.
- Chưa đo trên iPhone thật.

Ngày chạy: 28/12/2026. Mọi con số dưới đây lấy từ lượt chạy thật trên máy cloud Linux 4 nhân, không GPU, Chromium dựng hình bằng phần mềm (SwiftShader). Lúc chạy, máy còn làm nhiều việc khác (tải trung bình 15 đến 25) nên thời gian dài hơn bình thường.

## Bản 2D nét, nút kiểu Liên Quân (28/12, 19h30 giờ Việt Nam)

| Nhóm | Kết quả |
|---|---|
| `npx vitest run` | 121/121 đạt |
| `pnpm -r typecheck` | web và các gói sạch; `apps/server` cần `prisma generate` trước khi kiểm |
| `playwright test pvp` | 2/2 đạt: cầm ngang 4 phát bắn, cầm dọc 5 phát bắn |
| `playwright test weapons` | 3/3 đạt |
| `playwright test screens` | 5/6 ở lượt đầu; máy 640x360 xoay ngang có hàng vật phẩm chạm cụm đồng hồ, đã hạ hàng xuống 12 px, chạy lại riêng cỡ đó đạt |
| `playwright test leak` | đạt, heap 9,9 → 10,4 → 10,8 MB |

Ảnh soi ở 1179x2556 và 2556x1179 (3 điểm ảnh cho mỗi px CSS), dựng bằng phần mềm. Chưa đo tốc độ khung hình trên iPhone thật; vẽ lại một hố nổ mất 11 đến 26 ms khi CPU bị làm chậm 4 lần, chậm hơn bản trước.

## Bản "Steel & Storm"

| Nhóm | Lệnh | Kết quả |
|---|---|---|
| Vật lý, luật trận, đạn và tiếp tế, AI, server (lưu trong bộ nhớ) | `npx vitest run` | 121/121 đạt |
| Kiểu dữ liệu | `pnpm -r typecheck`, `npx tsc -p e2e --noEmit` | sạch |
| PvP online đủ một trận, máy tính và điện thoại cầm ngang | `npx playwright test pvp` | đạt, 6 phát bắn, 3 vòng, 2,6 phút |
| PvP online đủ một trận, máy tính và điện thoại cầm dọc 390x844 | cùng lệnh | đạt, 5 phát bắn, 3 vòng, 1,9 phút |
| Đủ 15 vũ khí bắn trên trình duyệt | `npx playwright test weapons` | 3/3 phần đạt |
| Giao diện 1920x1080, 1366x768, 844x390, 932x430, 390x844, 360x640 | `npx playwright test screens` | 6/6 đạt, ảnh ở `docs/screenshots/` |
| Rò rỉ bộ nhớ, 9 trận liên tiếp | `npx playwright test leak` | đạt, heap 10,3 → 10,7 → 11,1 MB; listener 204 → 207 → 210 |

Test PvP gồm: tạo phòng, vào bằng link, sẵn sàng, bắn luân phiên, tải lại trang giữa trận, kết quả, xem lại, đấu lại. Bản cầm dọc bấm bằng cảm ứng, xoay ngang sau phát thứ hai, tải lại trang khi đang ngang, rồi xoay về dọc; địa hình hai máy vẫn khớp server.

Những lần trượt trong ngày và nguyên nhân, đều nằm ở test, không phải ở game:

- `screens` trượt 2/6 ở lượt đầu. Trận của test trước không được đóng nên vẫn vẽ và chiếm CPU, trận sau tải quá 25 giây. Một lần khác cụm nút bị đo khi còn đang trượt vào. Đã đóng trình duyệt sau mỗi test và đợi nút dừng hẳn rồi mới đo.
- `leak` còn chờ một canvas ở màn chính. Màn chính nay là ảnh tĩnh, nên test đòi không còn canvas nào.
- `pvp` trượt cả hai khi chạy song song: bốn trận vẽ cùng lúc trên CPU đang bận nên không kịp bắn trong 25 giây mỗi lượt. Nay hai trận chạy lần lượt.
- `vitest` đạt đủ 121 nhưng báo lỗi treo tiến trình hai lần, vì mô phỏng chạy liền hơn một phút không nghỉ. Đã cho nghỉ một nhịp giữa các test (`scripts/vitest-setup.ts`).
- Test cầm dọc mới viết đo nút BẮN lúc đối thủ đang chơi, khi nút đang ẩn.

## Đo ở bản trước (hình phẳng), chưa đo lại

Đo trên bản một file, màn 844x390, mỗi số là khoảng của nhiều lần chạy. "Máy yếu" là CPU bị làm chậm 4 lần.

| | Trước | Sau |
|---|---|---|
| Ảnh trong game | 3,2 MB | 0,9 MB |
| Trang chơi thử | 6,33 MB | 3,24 MB |
| Mở tới màn chính | 1,1–1,6 giây | 0,5 giây |
| Mở tới màn chính, máy yếu | 2,7–2,9 giây | 1,3–1,7 giây |
| Bấm vào trận tới lúc chơi được, máy yếu | 3,0–3,2 giây | 2,1–2,6 giây |

FPS gần như không đổi trên máy test (dựng hình bằng CPU nên không đại diện cho máy có GPU).

Bản hiện tại có ảnh nặng hơn: khoảng 4,3 MB tổng cộng, tải dần theo màn hình và bản đồ.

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

## Lần chạy sau khi thay xe, mặt đất và tranh menu (2026-12-28)

vitest 121/121, Playwright 12/12 trên bản vừa build. Xem bằng mắt 6 bản đồ ở 393x852, độ nét 3, và hai trận với máy (dọc, ngang). Chưa thử trên iPhone thật.

## Lần chạy sau khi vẽ lại màn chơi 2D phẳng (2026-12-29)

vitest 121/121, Playwright 12/12 trên bản vừa build; sau đó chỉ xuất lại bản offline từ cùng mã nguồn. Test bom nguyên tử được sửa: hai xe đứng gần hơn nên phát bắn mẫu trúng thẳng và kết thúc trận, test giờ cho mục tiêu nhiều máu hơn. Xem bằng mắt 6 bản đồ ở 393x852, độ nét 3, và hai trận với máy (dọc, ngang). Chưa thử trên iPhone thật.

## Rà soát sau lỗi chọn xe THUNDER (2026-12-29)

- Nguyên nhân: Vite chỉ ghi một bản cho các file giống hệt nhau, nên 4 hình xích của THUNDER (trùng RANGER) không vào `pack-tank.json`. Giờ gói hình lấy tên từ `src/art`. Playwright trước đây chỉ chạy bản có server nên không thấy; đã thêm `e2e/tanks.spec.ts` chạy trên bản offline với cả 6 xe.
- vitest 121/121. Playwright: chạy cả bộ 13 test được 12, `leak` hỏng vì còn giả định màn hình chính không có canvas; sửa giả định rồi chạy lại `leak` và `tanks` đều đạt. Các test khác không chạy lại sau lần sửa CSS nút vàng cuối cùng.
- Bằng tay trên bản offline: 6 xe bắn đủ 6 loại đạn, phép và bay; 8 vật phẩm; 4v4; hai người một máy tới kết quả và xem lại.

## 12 xe, tài khoản, Săn xu (2026-12-30)

- vitest: engine, web, server, worker 183/183 trên bản cuối (vật lý 37/37 chạy trước khi chỉnh máu xe, mã vật lý không đổi). Bộ test server chạy lại với worker cục bộ: 20 đạt, 1 bỏ qua.
- Playwright: 13/14 ở lượt đầu; `tanks` hỏng vì chọn xe chưa mua, cấp xe cho test rồi chạy lại thì đạt với cả 12 xe.
- Hai trình duyệt với worker cục bộ: khách mua Viper, đăng ký, máy thứ hai đăng nhập thấy đúng xe và số xu gộp; đăng xuất thì về trạng thái khách.
- Lượt đối thủ, máy tính và điện thoại: nòng đổi góc, xe quay mặt, không di chuyển.
- Giả lập máy đấu máy, xe ngang sức: tỉ lệ thắng từng xe 32% đến 65% (trước khi chỉnh 28% đến 85%), mỗi xe khoảng 130 trận.

## Đăng ký bằng mã email (2026-12-30)

- Bộ test server: bản Nest và worker cục bộ đều đạt (worker 24 đạt, 2 bỏ qua), với máy chủ thư giả. Worker gửi thư qua TLS tới máy chủ thư có chứng chỉ tự ký: đạt.
- Dữ liệu tạo bằng bản đang chạy trước đó, mở bằng bản mới: đăng nhập được, giữ nguyên phần lưu, tên khách đổi thành tên tài khoản.
- Màn hình đăng ký thử ở điện thoại dọc, ngang và máy tính. Chưa thử gửi qua Gmail thật từ đây.

## Chưa kiểm chứng

- Chưa chơi trên điện thoại thật, Safari iOS hay máy có GPU. Màn hình điện thoại chỉ là giả lập kích thước trong Chromium.
- Chưa có số FPS đáng tin, vì máy test không có GPU.
- Chưa chạy hai profile Compose `https` (Caddy) và `share` (cloudflared).
- Image Docker được build với file override cho proxy của máy test (mạng host, chứng chỉ proxy). Chưa build trên mạng thường.
- Độ trễ đo trên cùng một máy, không phải qua Internet.
