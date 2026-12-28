import { AIR_DRAG, type LText } from './constants';

export type WeaponId =
  | 'STANDARD' | 'HEAVY' | 'TRIPLE' | 'CLUSTER_BOMB' | 'NAPALM' | 'ICE' | 'EMP' | 'DRILL'
  | 'BOUNCE' | 'BLACK_HOLE' | 'NUKE' | 'AIR_STRIKE' | 'LIGHTNING' | 'POISON' | 'METEOR';

export type StatusKind = 'frozen' | 'emp' | 'cloak' | 'double' | 'vision' | 'boost';
export type ZoneKind = 'fire' | 'gas';

/** How a projectile behaves in flight and when it touches the ground. */
export type BehaviorSpec =
  | { type: 'ballistic' }
  | { type: 'cluster'; count: number; spread: number; child: ProjectileSpec; childImpact: ImpactSpec[] }
  | { type: 'drill'; depth: number; speed: number; tunnel: number }
  | { type: 'bounce'; max: number; restitution: number };

/** What happens at the point of impact. Several can be combined. */
export type ImpactSpec =
  | { type: 'explode'; damage: number; radius: number; crater: number; knockback: number; delay?: number }
  | { type: 'zone'; zone: ZoneKind; rounds: number; damage: number; size: number }
  | { type: 'status'; status: StatusKind; turns: number; radius: number }
  | { type: 'land' }
  | { type: 'arcs'; radius: number }
  | { type: 'blackhole'; radius: number; duration: number; force: number }
  | { type: 'airstrike'; bombs: number; spacing: number; child: ProjectileSpec; childImpact: ImpactSpec[] }
  | { type: 'storm'; strikes: number; width: number; damage: number; radius: number; crater: number }
  | { type: 'meteor'; count: number; spread: number; child: ProjectileSpec; childImpact: ImpactSpec[] };

export interface ProjectileSpec {
  /** key of the sprite + trail used by the renderer */
  visual: string;
  radius: number;
  /** 1 = reference shell. Heavy shells resist wind, light ones drift. */
  windFactor: number;
  drag: number;
  speed: number;
  gravity?: number;
}

export interface WeaponDefinition {
  id: WeaponId;
  name: LText;
  desc: LText;
  /** Headline damage shown in the UI. */
  damage: number;
  /** -1 = unlimited */
  ammo: number;
  unlockRound?: number;
  count?: number;
  spreadDeg?: number;
  tags: ('electric' | 'fire' | 'special')[];
  projectile: ProjectileSpec;
  behavior: BehaviorSpec;
  impact: ImpactSpec[];
  /** UI + effect palette */
  colors: [string, string];
}

const ballistic = { type: 'ballistic' } as const;
const shell = (visual: string, o: Partial<ProjectileSpec> = {}): ProjectileSpec => ({
  visual, radius: 4, windFactor: 1, drag: AIR_DRAG, speed: 1, ...o,
});
const boom = (damage: number, radius: number, crater: number, knockback = 160): ImpactSpec => ({
  type: 'explode', damage, radius, crater, knockback,
});

/** The glider carries the tank itself along the path of a standard shell. */
export const FLY_SPEC: ProjectileSpec = shell('fly', { radius: 5 });

export const WEAPONS: Record<WeaponId, WeaponDefinition> = {
  STANDARD: {
    id: 'STANDARD', damage: 275, ammo: -1, tags: [], colors: ['#ffb347', '#ff6a1a'],
    name: { vi: 'Đạn thường', en: 'Standard shell' },
    desc: { vi: 'Ổn định, không giới hạn số lượng.', en: 'Reliable and unlimited.' },
    projectile: shell('shell'), behavior: ballistic, impact: [boom(275, 70, 40)],
  },
  HEAVY: {
    id: 'HEAVY', damage: 420, ammo: 3, tags: [], colors: ['#ff8a3c', '#b32d0e'],
    name: { vi: 'Pháo hạng nặng', en: 'Heavy shell' },
    desc: { vi: 'Đạn nặng, ít lệch gió, đào hố sâu.', en: 'Shrugs off wind and digs deep.' },
    projectile: shell('heavy', { radius: 7, windFactor: 0.35, speed: 0.95 }), behavior: ballistic, impact: [boom(420, 96, 62, 175)],
  },
  TRIPLE: {
    id: 'TRIPLE', damage: 150, ammo: 3, count: 3, spreadDeg: 4, tags: [], colors: ['#ffe066', '#ff9f1c'],
    name: { vi: 'Đạn ba tia', en: 'Triple shot' },
    desc: { vi: 'Ba viên lệch 4 độ, nổ độc lập.', en: 'Three shells, four degrees apart.' },
    projectile: shell('dart', { radius: 3, windFactor: 1.15 }), behavior: ballistic, impact: [boom(150, 54, 27, 110)],
  },
  CLUSTER_BOMB: {
    id: 'CLUSTER_BOMB', damage: 100, ammo: 2, tags: [], colors: ['#ffd166', '#e85d04'],
    name: { vi: 'Bom chùm', en: 'Cluster bomb' },
    desc: { vi: 'Tách thành 7 bom nhỏ ở đỉnh quỹ đạo.', en: 'Splits into 7 bomblets at its apex.' },
    projectile: shell('canister', { radius: 6, windFactor: 0.8 }),
    behavior: { type: 'cluster', count: 7, spread: 34, child: shell('bomblet', { radius: 3, windFactor: 0.9 }), childImpact: [boom(100, 52, 24, 80)] },
    impact: [boom(100, 52, 24, 80)],
  },
  NAPALM: {
    id: 'NAPALM', damage: 200, ammo: 2, tags: ['fire'], colors: ['#ff7b00', '#d00000'],
    name: { vi: 'Đạn lửa', en: 'Napalm' },
    desc: { vi: 'Mặt đất cháy 3 vòng, 90 sát thương mỗi vòng.', en: 'Burns the ground for 3 rounds, 90 damage each.' },
    projectile: shell('napalm', { radius: 5, windFactor: 0.9 }), behavior: ballistic,
    impact: [boom(200, 72, 20, 90), { type: 'zone', zone: 'fire', rounds: 3, damage: 90, size: 105 }],
  },
  ICE: {
    id: 'ICE', damage: 230, ammo: 2, tags: ['special'], colors: ['#a5f3fc', '#38bdf8'],
    name: { vi: 'Đạn băng', en: 'Ice bomb' },
    desc: { vi: 'Đóng băng: mục tiêu không di chuyển trong 1 lượt.', en: 'Freezes tracks for one turn.' },
    projectile: shell('ice', { radius: 5, windFactor: 1.1 }), behavior: ballistic,
    impact: [boom(230, 80, 24, 60), { type: 'status', status: 'frozen', turns: 1, radius: 88 }],
  },
  EMP: {
    id: 'EMP', damage: 200, ammo: 2, tags: ['electric', 'special'], colors: ['#7dd3fc', '#4361ee'],
    name: { vi: 'Đạn điện từ', en: 'EMP bomb' },
    desc: { vi: 'Khóa kỹ năng đặc biệt trong 2 lượt.', en: 'Disables skills for two turns.' },
    projectile: shell('emp', { radius: 5, windFactor: 1.2 }), behavior: ballistic,
    impact: [boom(200, 120, 14, 40), { type: 'arcs', radius: 170 }, { type: 'status', status: 'emp', turns: 2, radius: 170 }],
  },
  DRILL: {
    id: 'DRILL', damage: 400, ammo: 2, tags: [], colors: ['#d6a56a', '#8d5524'],
    name: { vi: 'Đạn khoan', en: 'Drill bomb' },
    desc: { vi: 'Khoan xuyên đất rồi mới nổ, đánh mục tiêu sau núi.', en: 'Bores through rock, then detonates.' },
    projectile: shell('drill', { radius: 5, windFactor: 0.5 }),
    behavior: { type: 'drill', depth: 190, speed: 300, tunnel: 11 }, impact: [boom(400, 84, 50, 200)],
  },
  BOUNCE: {
    id: 'BOUNCE', damage: 380, ammo: 2, tags: [], colors: ['#c1fba4', '#2ec4b6'],
    name: { vi: 'Đạn nảy', en: 'Bouncing bomb' },
    desc: { vi: 'Nảy tối đa 3 lần theo bề mặt địa hình.', en: 'Ricochets up to three times.' },
    projectile: shell('bounce', { radius: 6, windFactor: 0.8 }),
    behavior: { type: 'bounce', max: 3, restitution: 0.72 }, impact: [boom(380, 80, 42, 165)],
  },
  BLACK_HOLE: {
    id: 'BLACK_HOLE', damage: 420, ammo: 1, tags: ['special'], colors: ['#c77dff', '#5a189a'],
    name: { vi: 'Hố đen', en: 'Black hole' },
    desc: { vi: 'Hút xe tăng về tâm 2 giây rồi hất văng.', en: 'Drags tanks in for 2 seconds, then erupts.' },
    projectile: shell('void', { radius: 6, windFactor: 0.2 }), behavior: ballistic,
    impact: [{ type: 'blackhole', radius: 330, duration: 2, force: 520 }, { type: 'explode', damage: 420, radius: 130, crater: 58, knockback: 250, delay: 2 }],
  },
  NUKE: {
    id: 'NUKE', damage: 1100, ammo: 1, unlockRound: 4, tags: [], colors: ['#fff3b0', '#ff5400'],
    name: { vi: 'Bom nguyên tử', en: 'Nuclear bomb' },
    desc: { vi: 'Mở khóa từ vòng 4. Bán kính cực lớn, coi chừng trúng mình.', en: 'Unlocks in round 4. Huge blast, mind yourself.' },
    projectile: shell('nuke', { radius: 9, windFactor: 0.25, speed: 0.92 }), behavior: ballistic, impact: [boom(1100, 270, 170, 560)],
  },
  AIR_STRIKE: {
    id: 'AIR_STRIKE', damage: 130, ammo: 1, tags: ['special'], colors: ['#ef476f', '#ffd166'],
    name: { vi: 'Không kích', en: 'Air strike' },
    desc: { vi: 'Đánh dấu vị trí, máy bay thả 8 quả bom.', en: 'Marks a spot for a run of 8 bombs.' },
    projectile: shell('flare', { radius: 4, windFactor: 1 }), behavior: ballistic,
    impact: [{ type: 'airstrike', bombs: 8, spacing: 38, child: shell('bomb', { radius: 5, windFactor: 0.25 }), childImpact: [boom(130, 60, 32, 120)] }],
  },
  LIGHTNING: {
    id: 'LIGHTNING', damage: 500, ammo: 2, tags: ['electric'], colors: ['#e0f2ff', '#60a5fa'],
    name: { vi: 'Bão sét', en: 'Lightning storm' },
    desc: { vi: 'Gọi mây đen, 5 tia sét đánh liên tiếp.', en: 'Summons a cloud that strikes five times.' },
    projectile: shell('spark', { radius: 4, windFactor: 1.3 }), behavior: ballistic,
    impact: [{ type: 'storm', strikes: 5, width: 85, damage: 100, radius: 74, crater: 16 }],
  },
  POISON: {
    id: 'POISON', damage: 120, ammo: 2, tags: ['special'], colors: ['#a7f432', '#3a7d0a'],
    name: { vi: 'Khí độc', en: 'Poison gas' },
    desc: { vi: 'Đám khí trôi theo gió, 110 sát thương mỗi vòng.', en: 'A drifting cloud, 110 damage per round.' },
    projectile: shell('gas', { radius: 5, windFactor: 1.4, drag: 0.45 }), behavior: ballistic,
    impact: [boom(120, 66, 10, 30), { type: 'zone', zone: 'gas', rounds: 3, damage: 110, size: 115 }],
  },
  METEOR: {
    id: 'METEOR', damage: 160, ammo: 1, tags: ['fire', 'special'], colors: ['#ff9e00', '#9d0208'],
    name: { vi: 'Mưa thiên thạch', en: 'Meteor shower' },
    desc: { vi: 'Mở cổng trời, 6 thiên thạch rơi xuống mục tiêu.', en: 'Opens a sky gate for 6 meteors.' },
    projectile: shell('beacon', { radius: 4, windFactor: 0.9 }), behavior: ballistic,
    impact: [{ type: 'meteor', count: 6, spread: 125, child: shell('meteor', { radius: 9, windFactor: 0, gravity: 0.3 }), childImpact: [boom(160, 76, 40, 170)] }],
  },
};

export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];
