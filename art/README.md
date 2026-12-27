# Render lại hình

Cần Python 3.13, không cần cài Blender riêng.

```bash
python -m venv .venv && .venv/bin/pip install bpy numpy pillow
P=.venv/bin/python
$P art/tanks.py out/tanks                      # từng lớp của 6 xe
$P art/tanks.py out/tanks RANGER,TITAN hero    # ảnh lớn cho màn chính (liệt kê đủ xe cần render)
for g in props shells gear tiles caps clouds boom; do $P art/props.py out/props $g; done
$P art/land.py out/land GREEN_VALLEY,DESERT_WAR,FROZEN_MOUNTAIN,VOLCANO_ISLAND,DESTROYED_CITY,MOON_BASE
$P art/hangar.py out/props
$P art/pack.py out/tanks out/props out/land apps/web/src/art
```

Trên CPU 4 nhân hết khoảng 45 phút, lâu nhất là `land.py`. Thêm tham số thứ tư `0.5` cho `land.py` để xem thử bản nửa kích thước.
