# Tạo lại hình

Game chỉ dùng hình 2D phẳng: 3 tông màu và viền mực (`flat.py`). Blender chỉ là công cụ vẽ trước, không chạy trong game. Cần Python 3.13, không cần cài Blender riêng.

```bash
python -m venv .venv && .venv/bin/pip install bpy numpy pillow
P=.venv/bin/python
$P art/tanks.py out/tanks all                                   # 6 xe: từng lớp cho trận đấu và ảnh lớn cho menu
$P art/pack_tanks.py out/tanks apps/web/src/art
for g in props shells gear; do $P art/props.py out/props $g; done
$P art/ground.py out/ground                                     # mặt đất, lớp cỏ và tuyết, mây, vụ nổ
$P art/land.py out/land GREEN_VALLEY,DESERT_WAR,FROZEN_MOUNTAIN,VOLCANO_ISLAND,DESTROYED_CITY,MOON_BASE
$P art/pack.py out/tanks out/props out/ground out/land apps/web/src/art
```

`land.py` lâu nhất (khoảng 40 phút trên CPU 4 nhân); `pack.py` chuyển ảnh của nó thành nét vẽ bằng `paint.py`. Thêm tham số thứ tư `0.5` cho `land.py` để xem thử bản nửa kích thước.
