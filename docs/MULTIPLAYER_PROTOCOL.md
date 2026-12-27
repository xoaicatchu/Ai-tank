# Giao thức multiplayer

Socket.IO tại `/socket.io`. Client gửi token khi kết nối: `io({ auth: { token } })`. Token lấy từ `POST /api/auth/guest`. Kiểu dữ liệu đầy đủ ở `packages/protocol/src`.

## Client gửi

Mọi lệnh có ack `{ ok: true }` hoặc `{ ok: false, error }`.

| Sự kiện | Nội dung |
|---|---|
| `room:create`, `room:join`, `room:leave`, `room:update` | Phòng |
| `player:ready`, `match:start`, `chat:message` | Sảnh |
| `queue:join`, `queue:leave` | Ghép trận |
| `tank:move` | `direction, steps` |
| `tank:aim`, `weapon:select` | Cho người khác thấy nòng và loại đạn |
| `weapon:fire` | `angle, power, direction, weaponId` |
| `item:use`, `skill:use`, `turn:skip` | Hành động trong lượt |
| `match:reconnect` | Xin lại toàn bộ trạng thái |
| `net:ping` | Trả `{ t }` là giờ server |

Lệnh trong trận luôn kèm `matchId, turnId, actionId`. `actionId` trùng thì bị từ chối.

```json
{ "matchId": "…", "turnId": 15, "actionId": "a1", "angle": 48.5, "power": 76.2, "direction": 1, "weaponId": "CLUSTER_BOMB" }
```

## Server gửi

`room:update`, `room:closed`, `match:snapshot`, `match:rating`, `queue:update`, `chat:message` và các sự kiện trận:

`match:start`, `turn:start`, `turn:end`, `tank:move`, `tank:aim`, `tank:motion`, `weapon:select`, `weapon:fire`, `projectile:spawn`, `projectile:bounce`, `projectile:drill`, `projectile:impact`, `terrain:destroy`, `terrain:checksum`, `tank:damage`, `tank:destroyed`, `tank:heal`, `status:apply`, `status:clear`, `crate:*`, `fx:*`, `player:connection`, `match:end`.

Mỗi sự kiện trận có `seq` tăng dần và `at` (giờ server, ms). Client phát sự kiện khi đồng hồ server trừ 110 ms chạm `at`. `seq` có thể nhảy số vì server bỏ những gì người xem không được biết.

## Kết nối lại

1. Mất mạng: server gửi `player:connection` với `graceUntil` sau 60 giây. Hết hạn thì bị xử thua.
2. Kết nối lại: client gửi `match:reconnect`, server trả `match:snapshot` gồm seed và mọi phép đào.
3. Client bỏ sự kiện có `seq` không lớn hơn snapshot.

Mỗi tài khoản chỉ có một kết nối. Tab mới thay tab cũ.

## Chống gian lận

- Client chỉ gửi ý định. Trường lạ như `damage` hay `x` bị bỏ.
- Server kiểm tra người, lượt, giờ, đạn, nhiên liệu, giới hạn góc và lực.
- Không gửi kho đồ đối thủ, vị trí xe tàng hình, hay seed của gió và thùng tiếp tế.
