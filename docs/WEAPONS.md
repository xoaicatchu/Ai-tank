# Vũ khí

Bảng này sinh từ `packages/shared/src/weapons.ts` bằng `npx tsx scripts/weapons-doc.ts > docs/WEAPONS.md`.

| # | Tên | Sát thương gốc | Bán kính lớn nhất | Số lượng | Hệ số gió | Hành vi bay | Mô tả |
|---|---|---|---|---|---|---|---|
| 1 | Đạn thường (`STANDARD`) | 275 | 70 | Không giới hạn | 1 | `ballistic` | Ổn định, không giới hạn số lượng. |
| 2 | Pháo hạng nặng (`HEAVY`) | 420 | 96 | 4 | 0.35 | `ballistic` | Đạn nặng, ít lệch gió, đào hố sâu. |
| 3 | Đạn ba tia (`TRIPLE`) | 150 | 54 | 3 | 1.15 | `ballistic` | Ba viên lệch 4 độ, nổ độc lập. |
| 4 | Bom chùm (`CLUSTER_BOMB`) | 100 | 52 | 3 | 0.8 | `cluster` | Tách thành 7 bom nhỏ ở đỉnh quỹ đạo. |
| 5 | Đạn lửa (`NAPALM`) | 200 | 72 | 3 | 0.9 | `ballistic` | Mặt đất cháy 3 vòng, 90 sát thương mỗi vòng. |
| 6 | Đạn băng (`ICE`) | 230 | 88 | 2 | 1.1 | `ballistic` | Đóng băng: mục tiêu không di chuyển trong 1 lượt. |
| 7 | Đạn điện từ (`EMP`) | 200 | 170 | 2 | 1.2 | `ballistic` | Khóa kỹ năng đặc biệt trong 2 lượt. |
| 8 | Đạn khoan (`DRILL`) | 400 | 84 | 3 | 0.5 | `drill` | Khoan xuyên đất rồi mới nổ, đánh mục tiêu sau núi. |
| 9 | Đạn nảy (`BOUNCE`) | 380 | 80 | 3 | 0.8 | `bounce` | Nảy tối đa 3 lần theo bề mặt địa hình. |
| 10 | Hố đen (`BLACK_HOLE`) | 420 | 330 | 1 | 0.2 | `ballistic` | Hút xe tăng về tâm 2 giây rồi hất văng. |
| 11 | Bom nguyên tử (`NUKE`) | 1100 | 270 | 1 | 0.25 | `ballistic` | Mở khóa từ vòng 4. Bán kính cực lớn, coi chừng trúng mình. |
| 12 | Không kích (`AIR_STRIKE`) | 130 | 60 | 1 | 1 | `ballistic` | Đánh dấu vị trí, máy bay thả 8 quả bom. |
| 13 | Bão sét (`LIGHTNING`) | 500 | 74 | 2 | 1.3 | `ballistic` | Gọi mây đen, 5 tia sét đánh liên tiếp. |
| 14 | Khí độc (`POISON`) | 120 | 66 | 2 | 1.4 | `ballistic` | Đám khí trôi theo gió, 110 sát thương mỗi vòng. |
| 15 | Mưa thiên thạch (`METEOR`) | 160 | 76 | 1 | 0.9 | `ballistic` | Mở cổng trời, 6 thiên thạch rơi xuống mục tiêu. |

Ảnh từng vũ khí khi nổ: `docs/screenshots/weapons/`.

## Cách tính sát thương

- Sát thương đầy đủ ở tâm nổ, giảm còn 20% ở mép.
- Trừ theo giáp của xe, rồi trừ vào lá chắn, rồi mới trừ máu.
- Tắt "Sát thương đồng đội" thì đồng đội không mất máu, nhưng người bắn vẫn có thể tự trúng.
- Client không gửi sát thương. Server tính toàn bộ.

## Thêm một loại đạn

1. `packages/shared/src/weapons.ts`: thêm id vào `WeaponId` và một mục trong `WEAPONS`. Ghép `projectile` (tốc độ, gió, cản), `behavior` (cách bay) và `impact[]` (việc xảy ra khi chạm). Đa số đạn mới chỉ cần bước này để chạy đúng luật.
2. `art/props.py` (nhóm shells) và `packages/assets/src/audio.ts`: hình viên đạn và âm thanh.
3. `apps/web/src/game/fx.ts`: màu và lớp hiệu ứng nổ riêng, nếu muốn khác mặc định.
4. Chỉ khi cần cách bay hoàn toàn mới: thêm một hàm trong `packages/game-engine/src/behaviors.ts` hoặc `impacts.ts`.
5. Chạy `pnpm test`. Bộ test tự bắn mọi vũ khí trong `WEAPON_IDS`.
