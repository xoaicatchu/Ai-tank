# Tiến độ

- [x] Core: vật lý tất định, địa hình phá hủy được, 15 vũ khí, 6 xe, 8 vật phẩm, 6 bản đồ, AI 4 mức
- [x] Client Phaser + React: HUD, gara, luyện tập, đấu máy, chơi chung máy, xem lại
- [x] Server online: phòng riêng, ghép trận, Ranked, 1v1 đến 4v4, FFA, khán giả, kết nối lại trong 60 giây
- [x] Postgres, Redis, migration, Docker Compose, Nginx
- [x] Test đơn vị, tích hợp, trình duyệt, tải: xem [TEST_REPORT](docs/TEST_REPORT.md)
- [x] Tài liệu

## Giới hạn đã biết

- Phòng và trận nằm trong RAM của một tiến trình server. Khởi động lại server sẽ hủy trận đang chơi, và chưa chạy được nhiều server song song.
- Mỗi tài khoản chỉ có một kết nối. Thử 2 người trên một máy cần cửa sổ ẩn danh.
- Chưa thử trên điện thoại thật, Safari iOS và máy có GPU.
- Profile `https` và `share` chưa được chạy thử.
