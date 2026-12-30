# Vũ khí

Bảng này sinh từ `packages/shared/src/weapons.ts` bằng `npx tsx scripts/weapons-doc.ts > docs/WEAPONS.md`.

| # | Tên | Sát thương gốc | Bán kính lớn nhất | Số lượng | Hệ số gió | Hành vi bay | Xe mang | Mô tả |
|---|---|---|---|---|---|---|---|---|
| 1 | Đạn thường (`STANDARD`) | 275 | 70 | Không giới hạn | 1 | `ballistic` | Ranger, Titan, Falcon, Phantom, Thunder, Inferno, Viper, Mammoth, Glacier, Saber, Phoenix, Overlord | Ổn định, không giới hạn số lượng. |
| 2 | Pháo hạng nặng (`HEAVY`) | 435 | 100 | 3 | 1 | `ballistic` | Ranger, Titan, Thunder, Inferno, Mammoth, Glacier, Saber, Phoenix, Overlord | Sát thương lớn, đào hố sâu. |
| 3 | Đạn ba phát (`TRIPLE`) | 155 | 60 | 3 | 1 | `ballistic` | Ranger, Falcon, Phantom, Viper, Saber | Ba viên nối đuôi nhau, cùng một đường. |
| 4 | Bom chùm (`CLUSTER_BOMB`) | 260 | 76 | 2 | 1 | `ballistic` | Titan, Falcon, Inferno, Viper, Overlord | Chạm đất thì văng ra 7 bom nhỏ. |
| 5 | Đạn lửa (`NAPALM`) | 280 | 78 | 2 | 1 | `ballistic` | Inferno, Mammoth, Phoenix | Mặt đất cháy 3 vòng, 120 sát thương mỗi vòng. |
| 6 | Đạn băng (`ICE`) | 340 | 88 | 2 | 1 | `ballistic` | Falcon, Phantom, Glacier | Đóng băng: mục tiêu không di chuyển trong 1 lượt. |
| 7 | Đạn điện từ (`EMP`) | 310 | 170 | 2 | 1 | `ballistic` | Thunder, Mammoth, Glacier | Nổ rộng, khóa skill của địch 2 lượt. |
| 8 | Đạn khoan (`DRILL`) | 480 | 90 | 2 | 1 | `drill` | Titan, Phantom, Viper, Glacier, Saber | Khoan xuyên đất rồi mới nổ, đánh mục tiêu sau núi. |
| 9 | Đạn nảy (`BOUNCE`) | 430 | 88 | 2 | 1 | `bounce` | Ranger, Falcon, Thunder, Mammoth, Phoenix | Nảy tối đa 3 lần theo bề mặt địa hình. |
| 10 | Hố đen (`BLACK_HOLE`) | 480 | 330 | 1 | 1 | `ballistic` | Titan, Phantom, Glacier, Overlord | Hút xe tăng về tâm 2 giây rồi hất văng. |
| 11 | Bom nguyên tử (`NUKE`) | 620 | 200 | 1 | 1 | `ballistic` | Ranger, Titan, Mammoth, Saber, Overlord | Mở ở vòng 4. Nổ rộng nhất, coi chừng trúng mình. Không cộng với skill. |
| 12 | Không kích (`AIR_STRIKE`) | 160 | 64 | 1 | 1 | `ballistic` | Ranger, Falcon, Saber, Phoenix | Đánh dấu vị trí, máy bay thả 8 quả bom. |
| 13 | Bão sét (`LIGHTNING`) | 525 | 74 | 2 | 1 | `ballistic` | Thunder | Gọi mây đen, 5 tia sét đánh liên tiếp. |
| 14 | Khí độc (`POISON`) | 220 | 72 | 2 | 1 | `ballistic` | Phantom, Inferno, Viper | Đám khí trôi theo gió, 130 sát thương mỗi vòng. |
| 15 | Mưa thiên thạch (`METEOR`) | 210 | 80 | 1 | 1 | `ballistic` | Thunder, Inferno, Viper, Phoenix, Overlord | Mở cổng trời, 6 thiên thạch rơi xuống mục tiêu. |

Mỗi xe mang đúng 6 loại (`shells` trong `packages/shared/src/tanks.ts`). Cột Số lượng là số viên mỗi trận; nhặt thùng tiếp tế được thêm.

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
5. Đưa id vào `shells` của ít nhất một xe trong `tanks.ts`, tối đa 6 loại mỗi xe.
6. Chạy `pnpm test`. Bộ test tự bắn mọi vũ khí trong `WEAPON_IDS`.
