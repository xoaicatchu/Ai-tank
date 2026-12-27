# Triển khai

## Mạng LAN

`docker compose up -d --build`, xem IP bằng `ipconfig` hoặc `ip a`, mở `http://<IP>:8080` trên máy khác. Mở cổng 8080 trong tường lửa nếu không vào được.

PWA và nút chép link cần HTTPS hoặc localhost. Trên LAN qua HTTP, game vẫn chơi được, link mời hiện ra để chép tay.

## Mở nhanh cho bạn bè qua Internet

```bash
TRUST_PROXY=2 docker compose --profile share up --build
docker compose logs tunnel | grep trycloudflare
```

Đổi lại: link đổi mỗi lần chạy, máy bạn phải bật, không có cam kết ổn định.

## VPS với tên miền và HTTPS

Tối thiểu 1 vCPU, 1 GB RAM để chạy, 2 GB để build. Trỏ bản ghi A của tên miền về VPS, mở cổng 80 và 443.

```bash
git clone https://github.com/xoaicatchu/ai-tank.git && cd ai-tank
cp .env.example .env
```

Sửa `.env`:

```
POSTGRES_PASSWORD=<openssl rand -hex 24>
JWT_SECRET=<openssl rand -hex 32>
DOMAIN=game.example.com
TRUST_PROXY=2
WEB_PORT=127.0.0.1:8080
```

```bash
docker compose --profile https up -d --build
```

Caddy tự xin và gia hạn chứng chỉ. WebSocket Secure không cần cấu hình thêm: client dùng `wss://` khi trang là `https://`, Caddy và Nginx chuyển tiếp nâng cấp kết nối.

`WEB_PORT=127.0.0.1:8080` để không ai đi vòng qua Caddy và giả địa chỉ IP.

Đổi `POSTGRES_PASSWORD` sau lần chạy đầu không có tác dụng, vì Postgres chỉ đọc khi tạo volume.

## Đã có Nginx trên VPS

```nginx
location / {
  proxy_pass http://127.0.0.1:8080;
  proxy_http_version 1.1;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection "upgrade";
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_read_timeout 120s;
}
```

Rồi chạy `certbot --nginx -d game.example.com`.

## Một tiến trình, không Docker

Server tự phục vụ luôn bản web, hợp với dịch vụ chỉ cho một cổng.

```bash
pnpm install && pnpm build
cd apps/server
export DATABASE_URL=postgresql://... REDIS_URL=redis://... JWT_SECRET=... NODE_ENV=production
npx prisma migrate deploy && node dist/main.js
```

Nền tảng phải hỗ trợ WebSocket và tiến trình chạy lâu. Vercel dạng serverless không hợp.

## Vận hành

| Việc | Lệnh |
|---|---|
| Trạng thái | `curl localhost:8080/health` |
| Số liệu Prometheus | `docker compose exec server node -e "fetch('http://127.0.0.1:3000/metrics').then(r=>r.text()).then(console.log)"` |
| Log JSON | `docker compose logs -f server` |
| Sao lưu | `docker compose exec postgres pg_dump -U tank tank > backup.sql` |
| Cập nhật | `git pull && docker compose up -d --build` (hủy trận đang chơi) |

Nginx chặn `/metrics` từ bên ngoài. Bảng `Match` giữ replay nên lớn dần, có thể xóa bớt: `UPDATE "Match" SET replay = NULL WHERE "endedAt" < now() - interval '30 days';`
