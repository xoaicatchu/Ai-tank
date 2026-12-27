/** npx tsx scripts/weapons-doc.ts > docs/WEAPONS.md */
import { WEAPON_IDS, WEAPONS } from '@tl/shared';
const rows = WEAPON_IDS.map((id, i) => { const w = WEAPONS[id], flat = w.impact.flatMap((x) => [x, ...('childImpact' in x ? x.childImpact : [])]), r = Math.max(0, ...flat.map((x) => ('radius' in x ? x.radius : 0))); return `| ${i + 1} | ${w.name.vi} (\`${id}\`) | ${w.damage} | ${r || ''} | ${w.ammo < 0 ? 'Không giới hạn' : w.ammo} | ${w.projectile.windFactor} | \`${w.behavior.type}\` | ${w.desc.vi} |`; });
console.log(`# Vũ khí

Bảng này sinh từ \`packages/shared/src/weapons.ts\` bằng \`npx tsx scripts/weapons-doc.ts > docs/WEAPONS.md\`.

| # | Tên | Sát thương gốc | Bán kính lớn nhất | Số lượng | Hệ số gió | Hành vi bay | Mô tả |
|---|---|---|---|---|---|---|---|
${rows.join('\n')}

Ảnh từng vũ khí khi nổ: \`docs/screenshots/weapons/\`.

## Cách tính sát thương

- Sát thương đầy đủ ở tâm nổ, giảm còn 20% ở mép.
- Trừ theo giáp của xe, rồi trừ vào lá chắn, rồi mới trừ máu.
- Tắt "Sát thương đồng đội" thì đồng đội không mất máu, nhưng người bắn vẫn có thể tự trúng.
- Client không gửi sát thương. Server tính toàn bộ.

## Thêm một loại đạn

1. \`packages/shared/src/weapons.ts\`: thêm id vào \`WeaponId\` và một mục trong \`WEAPONS\`. Ghép \`projectile\` (tốc độ, gió, cản), \`behavior\` (cách bay) và \`impact[]\` (việc xảy ra khi chạm). Đa số đạn mới chỉ cần bước này để chạy đúng luật.
2. \`art/props.py\` (nhóm shells) và \`packages/assets/src/audio.ts\`: hình viên đạn và âm thanh.
3. \`apps/web/src/game/fx.ts\`: màu và lớp hiệu ứng nổ riêng, nếu muốn khác mặc định.
4. Chỉ khi cần cách bay hoàn toàn mới: thêm một hàm trong \`packages/game-engine/src/behaviors.ts\` hoặc \`impacts.ts\`.
5. Chạy \`pnpm test\`. Bộ test tự bắn mọi vũ khí trong \`WEAPON_IDS\`.`);
