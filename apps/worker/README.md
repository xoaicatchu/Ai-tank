# Máy chủ online trên Cloudflare (gói miễn phí)

Chạy đúng mã phòng, ghép trận, trận đấu và tài khoản của `apps/server`; chỉ thay phần khung:

- `src/index.ts`: Worker và một Durable Object `Game` giữ mọi phòng, hàng chờ và trận. Không ai kết nối thì nó ngủ; phòng đang chờ chủ phòng quay lại được giữ 5 phút.
- `src/socket.ts`: giao thức Socket.IO qua WebSocket, nên trình duyệt dùng client cũ.
- `src/sqlite.store.ts`: tài khoản, Elo, 300 trận gần nhất, trong SQLite của Durable Object.
- `src/shim.ts`, `src/zod.ts`: bản thay thế nhỏ cho NestJS và zod (gói còn 103 KB). `test/zod.test.ts` so với zod thật.

```
node build.mjs                                   # dist/worker.js
npx wrangler dev --local --port 8787 --var GUESTS:100000 --var SOCKETS:1000
TEST_URL=http://localhost:8787 npx vitest run apps/server/test   # cùng bộ test với máy chủ Nest
VITE_SERVER=http://localhost:8787 node ../../scripts/offline.mjs # bản web nối vào đó
```

Địa chỉ máy chủ của bản web nằm ở `SERVER` trong `scripts/offline.mjs`. Trang được phép gọi: `ORIGINS` trong `wrangler.jsonc`.

Mã đăng ký gửi qua Gmail (SMTP, cổng 465) bằng hai secret `GMAIL_USER` và `GMAIL_PASS` (mật khẩu ứng dụng). Thiếu một trong hai thì không ai đăng ký được. `/health` cho biết `mail`: `off` chưa có secret, `set` chưa gửi lần nào, `ok`, `login` Gmail từ chối mật khẩu, `fail` lỗi khác. Đưa mã lên qua API phải gửi `keep_bindings: ["secret_text"]`, nếu không hai secret bị xóa.

Chạy test đăng ký với worker cục bộ: thêm `--var MAILS:10000 --var GMAIL_USER:game@test.vn --var GMAIL_PASS:app-pass --var MAIL_HOST:127.0.0.1 --var MAIL_PORT:2525 --var MAIL_TLS:off`; test tự mở máy chủ thư giả.

Giới hạn: một Durable Object, 100.000 yêu cầu mỗi ngày (20 tin WebSocket tính là 1), làm mới lúc 7 giờ sáng giờ Việt Nam. Cập nhật máy chủ thì các trận đang chạy bị ngắt.

## Đang chạy

`https://tank-legends-server.spiderpark120.workers.dev` (từ 29/12/2026), kiểm tra nhanh tại `/health`. Cập nhật: `node build.mjs && npx wrangler deploy` khi đã đăng nhập Cloudflare; hoặc gửi `dist/worker.js` qua API Workers với cùng cấu hình trong `wrangler.jsonc`. Bảng `v1` đã tạo, lần sau không gửi lại migration đó.
