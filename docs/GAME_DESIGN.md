# Thiết kế game

## Một lượt

25 giây (phòng riêng chọn 15 đến 60). Di chuyển, ngắm, dùng skill đã mang, rồi bắn một lần. Hết giờ thì mất lượt. Sau khi bắn không di chuyển được nữa. Tới lượt người khác thì bảng điều khiển vẫn hiện: nâng hạ nòng, quay trái phải, chỉnh lực và chọn đạn được; lái xe, skill và bắn thì khóa. Trận dừng ở vòng 40, đội còn nhiều máu hơn thắng.

## Skill và bàn

- Mỗi trận mang đúng 2 skill, chọn ở đầu màn hình chính trong 8 skill chia 2 nhóm. Mỗi lượt dùng tối đa 1 skill. Server cũng chỉ nhận tối đa 2, máy cũng chỉ mang 2. Bay, lái xe và 6 loại đạn luôn có. Luyện tập có đủ mọi skill. Sửa xe, Lá chắn, Dịch xe có tác dụng ngay khi bấm và vẫn còn phát bắn của lượt. 5 skill còn lại nạp vào phát bắn: bấm để nạp, bấm lại để gỡ (không mất), chỉ khi viên đạn làm địch mất máu thì skill mới chạy, trên xe trúng nặng nhất, một lần mỗi phát. Trượt thì mất skill, không được gì. Bật Bay thì skill được gỡ ra.
  - Tấn công, bắn trúng mới có: Tên lửa ×2 (3 quả lao theo, 90 mỗi quả), Laser ×2 (tia từ trời xuống xe trúng đạn, 290, bán kính 80), Thiêu đốt ×2 (160 ngay, để lại lửa 110 mỗi lượt trong 3 vòng), Hút máu ×2 (lấy 200 máu; nếu riêng viên đạn đã hạ địch thì vẫn hồi 200).
  - Khống chế, bắn trúng mới có: Đóng băng ×1 (80 sát thương, địch mất lượt kế tiếp).
  - Phòng thủ, có ngay: Sửa xe ×2 (30% máu, ít nhất 300), Lá chắn ×2 (25% máu, ít nhất 250), Dịch xe ×3.
  - Cấp của đạn không làm skill mạnh thêm, cấp của xe thì có.
  - Giả lập 90 trận mỗi skill, hai máy ngang nhau, một bên mang 1 skill và bên kia không mang: 49 đến 57% thắng. Số liệu: `SKILL` trong `packages/shared/src/items.ts`.
- Mỗi xe có một nội tại luôn chạy, không tốn ô skill: Ranger Thiện xạ, Titan Lì đòn, Falcon Đà chạy, Phantom Khát máu, Thunder Giật điện, Inferno Bén lửa; 6 xe mua bằng xu xem bảng Xe. Số liệu: `trait` trong `packages/shared/src/tanks.ts`.
- Thắng thì sang bàn kế tiếp ở bản đồ khác, gặp đối thủ khác. Thua thì đánh trận khác ở cùng số bàn, cũng đổi bản đồ và đối thủ. Số bàn được lưu.
- Mỗi bàn máy ngắm chuẩn hơn một chút (tới bàn 20) và nhiều máu hơn 4,5%, bắn đau hơn 2%. Chỉ bàn 1 vẽ đường đạn và tâm ngắm. Từ bàn 2 phải tự căn theo khoảng cách, gió, lực và điểm rơi của phát trước; bật Bay cũng không vẽ. Chọn Dễ, Thường, Khó, Chuyên gia thì bắt đầu từ bàn 1, 5, 11, 20 và vẫn khó dần.

- Mỗi 5 bàn gặp một trùm, máu nhiều hơn 35%.

## Nâng cấp, xu, nhiệm vụ

- Trận với máy trả xu, thua cũng có; thắng liền nhiều trận và hạ trùm được thêm. Khách thì xu lưu trong trình duyệt; đăng ký rồi thì xu, xe và cấp đi theo tài khoản.
- Mỗi xe có một đường cấp 1 đến 10. Mỗi cấp +6% máu và +5% sát thương. Cấp 3 chọn Bình xăng lớn hoặc Khiên mở màn, cấp 6 chọn Kho đạn hoặc Bộ đồ nghề, đổi lúc nào cũng được. Cấp 10 nội tại mạnh gấp bội. Mỗi loại đạn nâng riêng: +6% sát thương và +2,5% bán kính nổ mỗi cấp, thêm 1 viên ở cấp 4 và 8. Số liệu: `packages/shared/src/progress.ts`.
- Nâng cấp chỉ tính khi đánh với máy và luyện tập. Online và hai người một máy dùng chỉ số gốc.
- Mỗi ngày có 1 phần quà (lớn dần tới ngày thứ 7) và 3 nhiệm vụ.

## Săn xu

- 4 xe chở xu đứng yên, 8 phát, không ai bắn lại. Máu xe chở xu tăng theo bàn cao nhất đã tới.
- Trả xu cho mỗi xe phá được, cho sát thương, và thưởng thêm khi phá hết (còn dư phát nào cộng phát đó). 5 lượt đầu mỗi ngày trả gấp đôi. Không ảnh hưởng số bàn và chuỗi thắng. Số liệu: `huntPay` trong `packages/shared/src/progress.ts`.

## Tài khoản

- Đăng ký cần tên đăng nhập, mật khẩu và email. Server gửi mã 6 số tới email, nhập đúng mới tạo tài khoản. Mã sống 10 phút, sai 5 lần thì bỏ.
- Chống spam: mỗi hộp thư một tài khoản (dấu chấm và phần sau dấu + của Gmail không tính là khác), mỗi hộp thư 5 mã một ngày, mỗi mạng 10 mã và 3 tài khoản một ngày, cả server 400 thư một ngày. Chưa cấu hình hộp thư gửi thì đăng ký đóng.
- Tên hiển thị là tên tài khoản, trừ khi người chơi đã tự đặt tên khác. Tài khoản tạo trước khi có email vẫn dùng bình thường.
- Chưa có chức năng lấy lại mật khẩu. Đăng ký giữ nguyên xu, xe và cấp đang có.
- Đăng nhập ở máy khác thì gộp: xu kiếm thêm ở máy đó được cộng vào, xe và đạn lấy cấp cao hơn, số bàn lấy số lớn hơn.
- Xu do trình duyệt tính rồi gửi lên, server chỉ giữ hộ. Vì vậy xu, xe và cấp không ảnh hưởng gì khi đấu online.

## Đường đạn

Cùng góc, cùng lực, cùng gió thì mọi loại đạn của mọi xe bay cùng một đường, nâng cấp cũng không đổi. Khác nhau chỉ ở sát thương và việc xảy ra từ lúc chạm đất: đạn ba phát bắn liền 3 viên trên một đường, bom chùm tách khi chạm, đạn khoan chui xuống, đạn nảy bật lên.

## Ngắm bắn

- Máy có chuột (cả khi cửa sổ hẹp): giữ phím Cách hoặc nút GIỮ BẮN cho lực chạy từ 0, thả là bắn; không chọn lực trước được. Điện thoại: bấm BẮN là bắn theo lực đang đặt, giữ nút thì lực chạy từ mức đang đặt, thả là bắn. Lực giữ nguyên cho lượt sau.

- Góc 0–90°, bước 1° hoặc 0.1°. Lực 0–100%.
- PvP chỉ hiện đoạn chấm ngắn trước nòng. Luyện tập, Săn xu và hai người một máy hiện toàn bộ đường đạn. Đấu với máy từ bàn 2 không vẽ gì.
- Thanh lực giữ vạch của phát trước để căn lại.

## Xe

| Xe | Giá (xu) | Sức | Cấp khi mua | Máu | Giáp | Nội tại (cấp 10) |
|---|---|---|---|---|---|---|
| Ranger | Có sẵn | ×1 | 1 | 1000 | 8% | Thiện xạ: Trúng thẳng vào xe địch mạnh thêm 10 (25)%. |
| Titan | Có sẵn | ×1 | 1 | 1120 | 13% | Lì đòn: Dưới nửa máu thì chịu ít hơn 20 (35)% sát thương. |
| Falcon | Có sẵn | ×1 | 1 | 1060 | 6% | Đà chạy: Chạy một đoạn trước khi bắn thì phát đó mạnh thêm 20 (40)%. |
| Phantom | Có sẵn | ×1 | 1 | 980 | 5% | Khát máu: Hồi máu bằng 20 (35)% sát thương gây ra. |
| Thunder | Có sẵn | ×1 | 1 | 1000 | 7% | Giật điện: Mỗi phát trúng giật thêm 60 (110) sát thương. |
| Inferno | Có sẵn | ×1 | 1 | 1050 | 8% | Bén lửa: Trúng thẳng thì đất dưới xe địch cháy 2 vòng, 60 (110) mỗi vòng. |
| Viper | 1.000 | ×1,1 | 2 | 1040 | 6% | Nọc độc: Trúng thẳng thì khói độc bám quanh xe địch 2 vòng, 60 (105) mỗi vòng. |
| Mammoth | 2.200 | ×1,15 | 3 | 1120 | 10% | Giáp phản lực: Mỗi lần trúng đạn bớt 24 (45) sát thương. |
| Glacier | 4.000 | ×1,2 | 4 | 1080 | 9% | Đóng băng: Trúng thẳng thì địch bị đóng băng 1 lượt. Bắn xe đang đóng băng mạnh thêm 15 (30)%. |
| Saber | 6.500 | ×1,3 | 5 | 1050 | 8% | Nhát chém: Địch dưới nửa máu thì trúng đạn đau thêm 20 (35)%. |
| Phoenix | 10.000 | ×1,4 | 6 | 860 | 6% | Tái sinh: Hết máu lần đầu thì sống lại với 30 (50)% máu, mỗi trận 1 lần. |
| Overlord | 15.000 | ×1,5 | 7 | 980 | 8% | Song pháo: Cứ 4 (3) phát thì phát cuối bắn 2 lần liền (trừ bom nguyên tử). |

- Sáu xe đầu có sẵn. Sáu xe sau mua bằng xu kiếm trong game, không có mua bán bằng tiền thật.
- "Sức" nhân thẳng vào máu và sát thương, cộng dồn với cấp nâng. Sức và cấp chỉ tính khi đánh với máy. Đấu online xe mua vẫn dùng được nhưng ngang sức mọi xe khác.
- Máu, giáp gốc được chỉnh bằng giả lập máy đấu máy, để không xe nào quá mạnh hoặc quá yếu khi ngang cấp.

## Đạn và tiếp tế

- Mỗi xe mang cố định 6 loại đạn. Đạn thường không giới hạn để không ai hết đạn bắn; các loại khác có 1 đến 3 viên mỗi trận ([bảng đầy đủ](WEAPONS.md)). Luyện tập cũng chỉ có 6 loại của xe, nhưng không hết đạn.
- Cứ 2 vòng, máy bay thả ít nhất 2 thùng, chia đều hai đội, rơi cách xe 60 đến 170 px. Mỗi thùng cộng 1 viên cho 2 loại đạn đang vơi nhất của người nhặt, không bao giờ cộng bom nguyên tử.
- Thùng trôi theo gió và có thể bị bắn vỡ. Xe đang tàng hình thì thùng rơi ở chỗ ngẫu nhiên để không lộ vị trí.

## Bản đồ

Sinh theo seed: nền đất thoải, một địa hình lớn ở giữa, các địa hình vừa ở khoảng trống giữa những xe. Hai bên cùng loại và cùng độ cao để công bằng. Mọi thứ đều bắn vỡ được.

| Bản đồ | Ở giữa | Giữa các xe |
|---|---|---|
| Thung lũng xanh | Khe sông có cầu đá | Mỏm đá chìa, lòng chảo, gò, vòm đá, hang |
| Sa mạc chiến tranh | Vòm đá khổng lồ | Núi mặt bàn, cột đền, trụ đá, bậc thềm |
| Núi băng | Sống núi | Thềm băng, lòng chảo, mỏm nhọn, hang |
| Đảo núi lửa | Núi lửa | Mỏm đá chìa, trụ đá, kênh dung nham, bậc thềm |
| Thành phố đổ nát | Cầu cao tốc | Nhà nguyên, nhà sập, bậc thềm |
| Đền rừng nhiệt đới, Vịnh san hô, Đồi hoa đào, Thành phố neon | xem `packages/shared/src/maps.ts` | |
| Căn cứ Mặt Trăng | Lòng chảo lớn | Hố thiên thạch, tường, khe nứt, vòm đá |

Có test kiểm tra nhiều seed để không xe nào đứng trong đất, trên vực hay dốc đứng.

## AI

Bot dò góc và lực bằng chính bộ mô phỏng đạn, cộng sai số theo độ khó, và chỉnh lại theo phát trước. Bot chịu cùng giới hạn đạn, nhiên liệu và kỹ năng. Tỷ lệ trúng đo trong test: Dễ 22%, Chuyên gia 77%.

## Elo

Bắt đầu 1200. K = 40 trong 20 trận đầu, 24 sau đó, 16 khi trên 2000. Thoát giữa trận xếp hạng tính là thua.

## Thêm xe tăng

1. `packages/shared/src/tanks.ts`: thêm id và chỉ số.
2. `art/tanks.py`: thêm mô hình thân, tháp, nòng, xích rồi render (xem `art/README.md`).
3. Nội tại: thêm `trait` cho xe, xử lý trong `resolver.ts`. Skill mới: thêm vào `ITEMS` (`items.ts`); loại đi theo đạn (`rides`) xử lý ở `unleash` trong `resolver.ts`, loại có ngay ở `useItem` trong `match.ts`, thêm hình trong `art/flat/icons.mjs`.

## Thêm bản đồ

1. `packages/shared/src/maps.ts`: trọng lực, gió, độ trơn, loại hiểm họa.
2. `packages/physics/src/generate.ts`: dạng địa hình.
3. `packages/assets/src/themes.ts`: màu trời, mây, thời tiết. Trong `art/`: một `scene_*.py` cho phông nền, `ground.py` cho đất đá, `props.py` cho cây và đồ vật (xem `art/README.md`).
4. `pnpm test` tự kiểm tra vị trí xuất hiện của bản đồ mới.

## Nhịp trận và gió

- Một xe chịu 4 đến 6 phát đạn thường trúng thẳng. Nổ gần vẫn gây ít nhất 35% sát thương. Test chặn mọi loại đạn gây quá 80% máu trong một phát.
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
- Cách bắn trên điện thoại: chọn lực trên thanh rồi bấm BẮN. Bấm dưới 0,26 giây là bắn theo mức trên thanh. Giữ lâu hơn thì lực chạy tiếp từ mức đó lên 100 rồi quay xuống, thả là bắn, trượt khỏi nút hoặc Esc là hủy. Thanh lực đứng yên ở mức vừa dùng cho lượt sau, mỗi người chơi một mức riêng.
- Trên máy tính, bấm hoặc kéo chuột trái trên màn chơi để ngắm; di chuột không làm đổi góc. Bảng nút xếp theo thứ tự một lượt: chạy xe, góc, đạn và lực, skill, bắn.
- Độ nét luôn ở mức cao nhất của màn hình, không có mức chọn và không tự hạ. Máy chậm chỉ bớt hạt khói, tia lửa.
- Bản đồ nhỏ hiện địa hình, xe, điểm nổ gần nhất (dấu X) và khung nhìn. Bấm vào để xem chỗ khác. Xe đang ngụy trang không hiện.
- Bố cục gọn (điện thoại, cửa sổ hẹp): trái là đồng hồ tròn vừa là cần lái, số góc và kim nằm trong mặt đồng hồ, trên nó là Bay rồi 2 skill; phải là nút bắn và ô chọn đạn; thanh lực dài sát đáy, số lực đi cùng vạch. Không còn bảng Góc và Lực riêng.
- Phím: A/D di chuyển, W/S góc, giữ Cách cho lực chạy từ 0 và nhả để bắn đúng lực đó (giữ dưới 0,24 giây thì không bắn, game nhắc giữ lâu hơn), Q/E đổi đạn, X quay đầu, F bay, 1 và 2 dùng skill, H xem mọi phím, C về xe, R xem điểm rơi cũ, Enter nhắn tin. Giữ chuột trên nút GIỮ BẮN giống hệt phím Cách. Lúc chờ, thanh lực trống và chỉ có vạch ▽ của phát trước.

## Phong cách hình ảnh

Tên phong cách: **"Steel & Storm"**, quy định đầy đủ ở [ART_DIRECTION.md](ART_DIRECTION.md).

- Hình dựng trước bằng Blender Cycles với vật liệu và bóng đổ thật, rồi lưu thành ảnh 2D. Không viền mực, không tô phẳng. Lúc chơi không có 3D.
- Một nguồn sáng chung: nắng ấm từ trên bên trái, bóng mát màu xanh, viền sáng lạnh phía sau. Xe, đất và phông nền vì vậy khớp nhau.
- Phông nền nhiều lớp trôi lệch nhau: trời, ba dãy núi, lớp mờ sát ống kính. Càng xa càng nhạt.
- Giao diện: tấm thép tối vát cạnh, màu vàng cam chỉ dành cho nút chính. Đội xanh `#38a7ff`, đội đỏ `#ff4d55`. Font Saira Condensed và Be Vietnam Pro.
- Tổng ảnh khoảng 4,3 MB. Phông nền chỉ tải cho bản đồ đang chơi, 0,2 đến 0,4 MB mỗi bản đồ.
- Thiết kế gốc, không lấy hình của Gunny hay game khác.

Mỗi phần sơn của xe được render hai lần, sơn đen và sơn xám. Phần chênh lệch là ánh sáng nhân với màu người chơi chọn, nên đổi sơn không cần render lại (`apps/web/src/game/art.ts`).

## Thanh máu và thanh lực

- Hai thanh máu đối xứng ở hai góc trên, có chân dung xe, tên, số máu. Đồng đội hiện thành thanh nhỏ bên dưới. Đồng hồ, vòng và gió ở giữa.
- Thanh lực nằm ngang dưới đáy, có thước 0 đến 100, số lực và cờ đánh dấu lực phát trước.

## Cầm dọc

- Điện thoại mặc định hiện ngang, cả khi đang cầm dọc: apps/web/turn.js đặt game vào một khung xoay 90 độ, vì iPhone không cho web khóa hướng màn hình. Lúc gõ chữ khung tạm đứng dọc theo bàn phím. Cài đặt có lựa chọn "Theo tay cầm". Chỉ có ở bản build bằng scripts/offline.mjs (Vercel, trang chơi offline).
- Menu và trận đấu chạy cả khi cầm ngang lẫn cầm dọc. Xoay máy giữa trận thì trận tiếp tục, giao diện xếp lại.
- Khi cầm dọc, cụm điều khiển nằm ở đáy trong tầm ngón cái, bản đồ nhỏ và nút cài đặt ở trên. Đối thủ ngoài khung hình có mũi tên ở mép màn hình chỉ hướng và khoảng cách; bấm vào để xem.
- Chưa tới lượt mình thì cụm điều khiển trượt xuống để thấy rõ trận địa.
