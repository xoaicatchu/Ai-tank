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

Mang 4 trong 8 loại: Bộ sửa chữa, Lá chắn, Dịch chuyển, Nhân đôi, Lặng gió, Dự đoán điểm rơi, Thùng xăng, Hộp đạn.

## Đạn và tiếp tế

- Mỗi xe mang cố định 6 loại đạn. Đạn thường không giới hạn để không ai hết đạn bắn; các loại khác có 1 đến 3 viên mỗi trận ([bảng đầy đủ](WEAPONS.md)). Luyện tập cũng chỉ có 6 loại của xe, nhưng không hết đạn.
- Cứ 2 vòng, máy bay thả ít nhất 2 thùng, chia đều hai đội, rơi cách xe 60 đến 170 px. Mỗi thùng cộng 1 viên cho 2 loại đạn đang vơi nhất của người nhặt, không bao giờ cộng bom nguyên tử.
- Thùng trôi theo gió và có thể bị bắn vỡ. Xe đang tàng hình thì thùng rơi ở chỗ ngẫu nhiên để không lộ vị trí.

## Bản đồ

Sinh theo seed. Vị trí xuất hiện đối xứng, có test kiểm tra nhiều seed để không xe nào đứng trong đất, trên vực hay dốc đứng.

## AI

Bot dò góc và lực bằng chính bộ mô phỏng đạn, cộng sai số theo độ khó, và chỉnh lại theo phát trước. Bot chịu cùng giới hạn đạn, nhiên liệu và kỹ năng. Tỷ lệ trúng đo trong test: Dễ 22%, Chuyên gia 77%.

## Elo

Bắt đầu 1200. K = 40 trong 20 trận đầu, 24 sau đó, 16 khi trên 2000. Thoát giữa trận xếp hạng tính là thua.

## Thêm xe tăng

1. `packages/shared/src/tanks.ts`: thêm id và chỉ số.
2. `art/tanks.py`: thêm mô hình thân, tháp, nòng, xích rồi render (xem `art/README.md`).
3. Kỹ năng mới: thêm vào `SkillId`, xử lý trong `Match.useSkill`, thêm biểu tượng trong `iconArt.ts`.

## Thêm bản đồ

1. `packages/shared/src/maps.ts`: trọng lực, gió, độ trơn, loại hiểm họa.
2. `packages/physics/src/generate.ts`: dạng địa hình.
3. `packages/assets/src/themes.ts`: màu trời, mây, thời tiết. `art/land.py` và `art/props.py`: núi, mặt đất, lớp cỏ.
4. `pnpm test` tự kiểm tra vị trí xuất hiện của bản đồ mới.

## Nhịp trận và gió

- Một xe chịu 4 đến 6 phát đạn thường trúng thẳng. Nổ gần vẫn gây ít nhất 35% sát thương. Trừ bom nguyên tử (mở từ vòng 4), test chặn mọi loại đạn gây quá 80% máu trong một phát.
- Thanh máu có vạch mỗi 250 HP, xấp xỉ một phát đạn thường. Phần vừa mất hiện màu trắng rồi mới rút.
- Gió giữ nguyên cả vòng cho mọi người chơi, sang vòng mới chỉ đổi tối đa 0,6. Gió mạnh nhất tùy bản đồ: 2,5 đến 5, Mặt Trăng không có gió.

## Cảm giác lực bắn

Lấy theo cách chơi bắn góc của Gunny/DDTank ([bảng lực góc 30°](https://ddtankfacts.blogspot.com/2012/11)), test vật lý khóa các quy tắc này:

- Một màn hình cổ điển chia 10 khoảng, mỗi khoảng 67 px (`DISTANCE_UNIT`). Bản đồ nhỏ ghi khoảng cách tới đối thủ gần nhất.
- Góc 30°, không gió, đất phẳng: 1 khoảng cần lực 14, 5 cần 32, 10 cần 47,5, 15 cần 60, 20 cần 72.
- Gió 1,0 bù khoảng 1° góc bắn.
- Đạn có lực cản nên đi ra nhanh, rơi xuống dốc hơn. Lực nạp đều, 3,6 giây tới 100% rồi chạy ngược lại.

## Bay (F)

Bấm Bay rồi ngắm và bắn như đạn thường: xe bay theo đúng đường đạn và đáp ở chỗ rơi. Tốn lượt bắn, không gây sát thương, hồi 2 lượt của mình. Bay ra nước hoặc ngoài bản đồ thì xe đứng yên tại chỗ cũ. Đang đóng băng thì không bay được. Vật phẩm dùng phím 1 đến 8, kỹ năng xe phím G.

## Màn chơi

- Khi ngắm, camera lùi ra để thấy cả xe đang bắn và đối thủ gần nhất. Quá xa thì nghiêng về phía đối thủ.
- Bản đồ nhỏ hiện địa hình, xe, điểm nổ gần nhất (dấu X) và khung nhìn. Bấm vào để xem chỗ khác. Xe đang ngụy trang không hiện.
- Phím: A/D di chuyển, W/S góc, Cách bắn, Q/E đổi đạn, X quay đầu, F bay, G kỹ năng, 1 đến 8 vật phẩm, C về xe, R xem điểm rơi cũ, Enter nhắn tin.

## Phong cách hình ảnh

Game chỉ vẽ hình 2D phẳng: tô 3 tông màu, viền mực, không có 3D lúc chơi. Tổng ảnh khoảng 0,9 MB, và mỗi bản đồ chỉ nạp ảnh của nó khi vào trận. Hình xe, cây, đạn được tạo trước bằng Blender (chế độ tô phẳng); mặt đất, mây, vụ nổ vẽ bằng Python. Giao diện kính tối, viền sáng mảnh, màu vàng dành cho nút cần bấm, góc bo tròn. Font Exo 2. Mọi mô hình tự dựng bằng code trong `art/`, không lấy hình của Gunny.

Mỗi phần sơn của xe được render hai lần, sơn đen và sơn xám. Phần chênh lệch là ánh sáng nhân với màu người chơi chọn, nên đổi sơn không cần render lại (`apps/web/src/game/art.ts`).

## Thanh máu và thanh lực

- Hai thanh máu đối xứng ở hai góc trên, có chân dung xe, tên, số máu. Đồng đội hiện thành thanh nhỏ bên dưới. Đồng hồ, vòng và gió ở giữa.
- Thanh lực nằm ngang dưới đáy, có thước 0 đến 100, số lực và cờ đánh dấu lực phát trước.
