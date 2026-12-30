# Tạo lại hình

## Màn chơi: 2D phẳng, vẽ bằng SVG

Không dựng từ 3D. Cần Node và Playwright (Chromium) để đổi SVG thành webp, mỗi lệnh vài giây. Mở terminal ở thư mục gốc của repo:

```bash
D=apps/web/src/art
for s in tanks ground land props fx; do node art/flat/$s.mjs $D; done
node art/flat/previews.mjs $D $D     # ảnh nhỏ của bản đồ trong menu, chạy sau cùng
```

`tanks` 12 xe, `ground` đất đá và dải cỏ/tuyết/cát (ô lặp chỉ có màu nền; đá, vết nứt, dung nham, vỏ sò... do `apps/web/src/game/terrainMarks.ts` rải theo từng trận), `land` trời và ba lớp nền, `props` cây, đồ vật, chất lỏng, đạn, tiếp tế và hình trên nút, `fx` nổ, bụi, khói, mảnh vỡ.

## Menu và phần cũ (Blender)

Chỉ còn dùng cho tranh menu, ảnh lớn của xe, thẻ chế độ, logo, và `vfx.py flame,muzzle,stills`. Các lệnh dựng xe `battle`, đất, đồ vật, đạn, nền bên dưới đã bị phần 2D phẳng thay thế; chạy lại sẽ ghi đè hình mới.

Blender Cycles dựng hình trước, Python chỉnh màu rồi đóng gói thành webp. Trong game chỉ có ảnh 2D. Quy định về phong cách: [ART_DIRECTION.md](../docs/ART_DIRECTION.md).

Cần Python 3.13 và gcc, không cần cài Blender riêng. Các file HDRI (Poly Haven, CC0) `park`, `studio`, `sunset`, `warehouse`, `workshop` ở dạng `.exr`, đặt trong `/root/bl/hdri`. Biến `HDRI` đổi được thư mục này, trừ `tanks.py` (đường dẫn ghi trong hàm `hdri`).

Chạy ở thư mục gốc của repo, sau khi `pnpm install` (logo dùng font trong `node_modules`):

```bash
python -m venv .venv && .venv/bin/pip install bpy numpy pillow
P=.venv/bin/python; R=/tmp/raw; D=apps/web/src/art; mkdir -p $R

# xe: từng lớp cho trận đấu và ảnh lớn cho menu
$P art/tanks.py $R/tanks hero && $P art/tanks.py $R/tanks battle && $P art/pack_tanks.py $R/tanks $D     # tank_paint.py (xe phẳng cũ) không dùng nữa

# đạn, thùng tiếp tế, biểu tượng (shell_icons.py và shell_fx.py là phần của shells.py)
for g in shells gear icons; do $P art/shells.py $R/shells $g; done; $P art/pack_shells.py $R/shells $D

# nổ, khói, lửa (vfx_sim.c được biên dịch khi chạy)
$P art/vfx.py $R/vfx boom,smoke,dirt,flame,mush,muzzle,stills,bits && $P art/pack_vfx.py $R/vfx $D

# đất, đá, tường và dải phủ bề mặt
$P art/relief.py $R/ground     # đất, đá, băng, gạch cầu có gồ ghề (khoảng 40 giây mỗi hình)
$P art/ground.py $R/ground walls house,span
$P art/ground.py $R/ground caps GREEN_VALLEY,DESERT_WAR,FROZEN_MOUNTAIN,VOLCANO_ISLAND,DESTROYED_CITY,MOON_BASE
$P art/pack_07.py $R/ground $D
# tranh menu không có xe chính (trang tự vẽ xe đang chọn lên trên): BACK chứa wide.webp và tall.webp, là key-home*.webp của commit 102178b; cần thêm opencv-python-headless
$P art/keyart.py $BACK $R/ground $D

# cây, đồ vật, chất lỏng, mây
$P art/props.py $R/props all && $P art/props.py $R/props liquid && $P art/clouds.py $R/props && $P art/pack_08.py $R/props $D

# phông nền
$P art/scene_valley.py $R/a range,1,2,3,fore,grade && $P art/scene_ice.py $R/a range,1,2,3,fore,grade && $P art/pack_04.py $R/a $D
$P art/scene_desert.py $R/b 0,1,2,3,fore && $P art/scene_city.py $R/b 0,1,2,3,fore
for m in DESERT_WAR DESTROYED_CITY; do $P art/pack_05.py sky $R/b $m; $P art/pack_05.py finish $R/b $m 1,2,3,fore; done; $P art/pack_05.py pack $R/b $D
$P art/scene_volcano.py $R/c plume,sky,1,2,3,fore && $P art/scene_moon.py $R/c back,sky,1,2,3,fore && $P art/pack_06.py $R/c $D

# hình menu: ảnh chính ngang và dọc, sáu thẻ chế độ, logo, nhà xe
$P art/heroes.py $R/hero && $P art/cards.py $R/hero $R/menu && $P art/menu.py $R/menu && $P art/hangar_paint.py $R/menu $R/menu && $P art/logo.py $R/menu && $P art/pack_09.py $R/menu $R/hero $D

# luôn chạy cuối, đúng thứ tự: thu nhỏ ảnh lớn, rồi ghép ảnh nhỏ của từng bản đồ
$P art/pack_08.py maps $D   # not shrink.py: it cuts pixels, and the player wants them sharp
```

Đa số script nhận thêm `[tỷ lệ] [số mẫu]` ở cuối để xem thử nhanh, ví dụ `scene_ice.py $R/a 1 0.3 8`; thứ tự từng script ghi ở đầu file. `kit.py` là phần dùng chung. `land.py` là bản phông nền cũ, không còn dùng.
