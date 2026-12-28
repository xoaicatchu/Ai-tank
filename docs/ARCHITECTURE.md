# Kiến trúc

```
apps/web            React (menu, HUD) + Phaser 3 (chiến trường)
apps/server         NestJS + Socket.IO, Prisma, Redis
packages/shared     dữ liệu: vũ khí, xe, vật phẩm, bản đồ, hằng số
packages/physics    đạn đạo, địa hình, di chuyển, số ngẫu nhiên có seed
packages/game-engine  lớp Match: toàn bộ luật chơi và AI
packages/protocol   kiểu sự kiện và schema Zod
packages/assets     màu bản đồ, biểu tượng, hạt hiệu ứng và âm thanh sinh bằng code
art                 code dựng hình (Blender Cycles, Python); ảnh webp nằm ở apps/web/src/art
infra/              Dockerfile, Nginx
```

## Một engine cho mọi chế độ

`Match` là nguồn sự thật duy nhất. Online thì NestJS chạy nó. Đấu máy, luyện tập và hai người một máy thì trình duyệt chạy đúng lớp đó. Vì vậy luật không thể lệch giữa hai nơi.

Khi có lệnh bắn, engine mô phỏng xong cả phát bắn ngay lập tức với bước thời gian cố định, rồi xuất ra một dãy sự kiện có mốc giờ server (`at`). Client chỉ phát lại dãy đó. FPS thấp hay cao không đổi kết quả.

## Địa hình

- Mỗi pixel là một byte vật liệu trong `Uint8Array`.
- Client và server dựng cùng bản đồ từ `map + seed`, sau đó chỉ trao đổi phép đào (`terrain:destroy`).
- Sau mỗi lượt server gửi checksum. Client lệch thì tự xin lại snapshot.
- Khi vẽ, địa hình chia thành ô, chỉ vẽ lại vùng vừa bị đào.
- `packages/physics/src/generate.ts` dựng bản đồ hai bước: đường cao độ trước, rồi thêm bằng pixel những thứ đường cao độ không tả được (vòm đá, hang, mỏm chìa, nhà, cầu).

## Hình ảnh ở client

| File trong `apps/web/src/game` | Việc |
|---|---|
| `art.ts` | Tải ảnh webp theo nhu cầu: xe và đạn trước, phông nền theo từng bản đồ; tô màu sơn |
| `backdrop.ts`, `air.ts` | Phông nền nhiều lớp, thời tiết |
| `terrainView.ts`, `textures.ts` | Vẽ đất đá, lớp cỏ, đồ vật, chất lỏng |
| `tankView.ts`, `fx.ts`, `particles.ts` | Xe, nổ, khói |
| `lens.ts` | Khung camera cho màn ngang và màn dọc |

HUD là React, xếp lại bằng CSS theo hướng màn hình (`hud.css`); Phaser chỉ đổi kích thước canvas nên xoay máy không dựng lại trận.

## Server

| Thành phần | Việc |
|---|---|
| `game.gateway.ts` | Xác thực JWT, giới hạn tần suất, kiểm tra schema |
| `hub.ts` | Phòng, ghép trận, trạng thái kết nối |
| `match-host.ts` | Chạy một trận, lọc thông tin theo từng người xem, tính Elo, ghi replay |
| PostgreSQL | Tài khoản, Elo, lịch sử, replay nén gzip |
| Redis | Giới hạn tần suất, cache bảng xếp hạng, giữ chỗ mã phòng |

## Giới hạn đã biết

- Phòng và trận đang chạy nằm trong RAM của một tiến trình. Khởi động lại server thì trận đang chơi bị hủy, còn tài khoản, Elo và lịch sử không mất.
- Chưa chạy được nhiều bản server song song. Muốn vậy phải định tuyến theo mã phòng.
