# Tank Legends

Game bắn xe tăng 2D đấu lượt trên trình duyệt, chơi online thật giữa máy tính và điện thoại. Địa hình phá được từng pixel, 15 loại đạn, 6 xe, 10 bản đồ.

![Trận đấu](docs/screenshots/battle-1366x768.png)

## Chạy bằng Docker

```bash
docker compose up --build
```

Mở http://localhost:8080. Không cần cấu hình gì thêm.

## Mời bạn bè chơi

| Tình huống | Làm gì |
|---|---|
| Cùng Wi-Fi | Bạn bè mở `http://<IP máy bạn>:8080` |
| Qua Internet, thử nhanh | `TRUST_PROXY=2 docker compose --profile share up --build`, rồi gửi link `https://....trycloudflare.com` hiện trong log |
| Qua Internet, lâu dài | VPS và tên miền, xem [DEPLOYMENT.md](docs/DEPLOYMENT.md) |

Trong game: **Tạo phòng**, **Chép link mời**, gửi cho bạn. Người nhận mở link là vào thẳng phòng.

Thử hai người trên một máy: dùng thêm một cửa sổ ẩn danh. Hai tab thường dùng chung một tài khoản nên tab mới sẽ thay tab cũ.

## Phát triển

Cần Node 22 và pnpm (`corepack enable`).

```bash
pnpm install
pnpm dev          # web http://localhost:5173, server :3000, lưu dữ liệu trong RAM
pnpm test         # unit và integration
pnpm build && pnpm test:e2e   # Playwright, hai trình duyệt thật
pnpm loadtest http://127.0.0.1:3000 50 45
```

Không có `DATABASE_URL` và `REDIS_URL` thì server vẫn chạy đủ tính năng, chỉ mất dữ liệu khi tắt.

## Điều khiển

Bấm hoặc kéo chuột trái trên màn chơi để ngắm, bấm vào thanh lực để chọn lực, rồi bấm BẮN. Thanh lực giữ nguyên mức đó cho lượt sau. Ai thích thì giữ nút BẮN cho lực chạy, thả ra là bắn; Esc hoặc kéo ra khỏi nút để hủy. Bấm H trong trận để xem mọi phím.

| Phím | Việc |
|---|---|
| A / D | Di chuyển |
| W / S, mũi tên lên / xuống | Góc bắn 1°, giữ Shift để chỉnh 0.1° |
| X | Đổi hướng |
| F | Bay: phát bắn kế tiếp đưa xe tới chỗ rơi |
| 1, 2 | Dùng 2 skill đã chọn |
| − + | Giảm, tăng lực (kèm Shift: 0,1) |
| SPACE | Bấm là bắn theo lực trên thanh; giữ thì lực chạy, thả là bắn |
| Q / E | Chọn đạn |
| R / C | Xem phát trước / Đưa camera về xe |
| Kéo chuột phải / cuộn | Camera / Zoom |
| ENTER / ESC | Chat / Menu |

Điện thoại: cầm ngang hay cầm dọc đều chơi được, xoay máy giữa trận cũng được. Kéo quanh xe để ngắm, chọn lực trên thanh rồi bấm BẮN (giữ BẮN thì lực chạy), hai ngón để zoom.

## Tài liệu

[Kiến trúc](docs/ARCHITECTURE.md) · [Thiết kế game](docs/GAME_DESIGN.md) · [Vũ khí](docs/WEAPONS.md) · [Giao thức](docs/MULTIPLAYER_PROTOCOL.md) · [Triển khai](docs/DEPLOYMENT.md) · [Kết quả kiểm thử](docs/TEST_REPORT.md) · [Tiến độ](PROGRESS.md)

## Bản quyền tài nguyên

- Hình ảnh: tự dựng bằng code trong `art/` (Blender Cycles và Python), xuất ra ảnh webp 2D. Không dùng hình có sẵn. Cách tạo lại: [art/README.md](art/README.md).
- Ánh sáng khi dựng hình: ảnh HDRI của [Poly Haven](https://polyhaven.com), giấy phép CC0. File HDRI không nằm trong game hay repo.
- Biểu tượng vẽ bằng code và âm thanh: tổng hợp trong `packages/assets`, không dùng âm thanh của bên thứ ba.
- Font: Saira Condensed (tiêu đề, số, nút) và Be Vietnam Pro (chữ thường), giấy phép SIL OFL 1.1.

## Chơi online trên Cloudflare

`apps/worker` chạy cùng mã máy chủ trên gói miễn phí của Cloudflare, xem [apps/worker/README.md](apps/worker/README.md).
