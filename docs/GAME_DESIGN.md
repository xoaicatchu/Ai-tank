# Thiết kế game

## Một lượt

25 giây (phòng riêng chọn 15 đến 60). Di chuyển, ngắm, dùng tối đa một vật phẩm và kỹ năng, rồi bắn một lần. Hết giờ thì mất lượt. Sau khi bắn không di chuyển được nữa. Trận dừng ở vòng 40, đội còn nhiều máu hơn thắng.

## Ngắm bắn

- Góc 0–90°, bước 1° hoặc 0.1°. Lực 0–100%.
- PvP chỉ hiện đoạn chấm ngắn trước nòng. Luyện tập, kỹ năng của Ranger và vật phẩm Dự đoán điểm rơi hiện toàn bộ đường đạn.
- Thanh lực giữ vạch của phát trước để căn lại.

## Xe

| Xe | Máu | Giáp | Kỹ năng |
|---|---|---|---|
| Titan | 1300 | 18% | Lá chắn |
| Falcon | 850 | 3% | Tăng tốc |
| Phantom | 900 | 5% | Tàng hình một lượt đối phương |
| Thunder | 1000 | 7% | Xung điện, đạn điện mạnh hơn 25% |
| Inferno | 1050 | 8% | Vùng lửa, kháng cháy |
| Ranger | 1000 | 8% | Hiện toàn bộ quỹ đạo |

Không có mua bán. Mọi xe và màu sơn mở sẵn.

## Vật phẩm

Mang 4 trong 8 loại: Bộ sửa chữa, Lá chắn, Dịch chuyển, Nhân đôi, Lặng gió, Dự đoán điểm rơi, Thùng xăng, Hộp đạn. Máy bay đôi khi thả thùng tiếp tế, thùng trôi theo gió và có thể bị bắn vỡ.

## Bản đồ

Sinh theo seed. Vị trí xuất hiện đối xứng, có test kiểm tra nhiều seed để không xe nào đứng trong đất, trên vực hay dốc đứng.

## AI

Bot dò góc và lực bằng chính bộ mô phỏng đạn, cộng sai số theo độ khó, và chỉnh lại theo phát trước. Bot chịu cùng giới hạn đạn, nhiên liệu và kỹ năng. Tỷ lệ trúng đo trong test: Dễ 21%, Chuyên gia 66%.

## Elo

Bắt đầu 1200. K = 40 trong 20 trận đầu, 24 sau đó, 16 khi trên 2000. Thoát giữa trận xếp hạng tính là thua.

## Thêm xe tăng

1. `packages/shared/src/tanks.ts`: thêm id và chỉ số.
2. `packages/assets/src/tankArt.ts`: thêm hình thân, tháp, nòng.
3. Kỹ năng mới: thêm vào `SkillId`, xử lý trong `Match.useSkill`, thêm biểu tượng trong `iconArt.ts`.

## Thêm bản đồ

1. `packages/shared/src/maps.ts`: trọng lực, gió, độ trơn, loại hiểm họa.
2. `packages/physics/src/generate.ts`: dạng địa hình.
3. `packages/assets/src/sceneryArt.ts`: màu và các lớp nền.
4. `pnpm test` tự kiểm tra vị trí xuất hiện của bản đồ mới.

## Nhịp trận và gió

- Một xe chịu 4 đến 6 phát đạn thường trúng thẳng. Nổ gần vẫn gây ít nhất 35% sát thương. Trừ bom nguyên tử (mở từ vòng 4), test chặn mọi loại đạn gây quá 80% máu trong một phát.
- Thanh máu có vạch mỗi 250 HP, xấp xỉ một phát đạn thường. Phần vừa mất hiện màu trắng rồi mới rút.
- Gió giữ nguyên cả vòng cho mọi người chơi, sang vòng mới chỉ đổi tối đa 1,2.

## Màn chơi

- Khi ngắm, camera lùi ra để thấy cả xe đang bắn và đối thủ gần nhất. Quá xa thì nghiêng về phía đối thủ.
- Bản đồ nhỏ hiện địa hình, xe, điểm nổ gần nhất (dấu X) và khung nhìn. Bấm vào để xem chỗ khác. Xe đang ngụy trang không hiện.
- Phím: A/D di chuyển, W/S góc, Cách bắn, Q/E đổi đạn, 1 đến 9 chọn đạn, X quay đầu, F kỹ năng, C về xe, R xem điểm rơi cũ, Enter nhắn tin.
