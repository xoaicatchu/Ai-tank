export type GameMode = '1v1' | '2v2' | '3v3' | '4v4' | 'ffa' | 'practice';
export type BotLevel = 'easy' | 'normal' | 'hard' | 'expert' | 'dummy';
export const MODE_SLOTS: Record<GameMode, number> = { '1v1': 2, '2v2': 4, '3v3': 6, '4v4': 8, ffa: 8, practice: 4 };
export const MODES: Exclude<GameMode, 'practice'>[] = ['1v1', '2v2', '3v3', '4v4', 'ffa'];
export const TEAM_COLORS = ['#38bdf8', '#fb7185', '#facc15', '#4ade80', '#c084fc', '#fb923c', '#2dd4bf', '#f472b6'];

/** Elo change for one player against the average rating of the other side. */
export function eloDelta(own: number, foe: number, score: 0 | 0.5 | 1, games: number): number {
  const k = games < 20 ? 40 : own > 2000 ? 16 : 24;
  return Math.round(k * (score - 1 / (1 + 10 ** ((foe - own) / 400))));
}
export function rankName(elo: number): { vi: string; en: string } {
  if (elo >= 2000) return { vi: 'Đại tướng', en: 'General' };
  if (elo >= 1700) return { vi: 'Đại tá', en: 'Colonel' };
  if (elo >= 1450) return { vi: 'Đại úy', en: 'Captain' };
  if (elo >= 1200) return { vi: 'Trung sĩ', en: 'Sergeant' };
  return { vi: 'Binh nhì', en: 'Private' };
}

export const BOT_NAMES = [
  'Sắt Đen', 'Cú Đêm', 'Bão Cát', 'Lửa Rừng', 'Đại Bàng', 'Sóng Ngầm', 'Thép Lạnh', 'Hổ Xám', 'Mưa Đá', 'Sói Trắng', 'Gió Bấc', 'Núi Lửa',
  'Rắn Lục', 'Trâu Điên', 'Sấm Rền', 'Cá Mập', 'Diều Hâu', 'Bọ Cạp', 'Khói Lam', 'Vuốt Đồng', 'Gấu Nâu', 'Tia Chớp', 'Đá Tảng', 'Ong Vàng',
];
/** The same names in the same order for an English screen. */
export const BOT_NAMES_EN = [
  'Black Iron', 'Night Owl', 'Sandstorm', 'Wildfire', 'Eagle', 'Undertow', 'Cold Steel', 'Grey Tiger', 'Hailstorm', 'White Wolf', 'North Wind', 'Volcano',
  'Green Viper', 'Mad Buffalo', 'Thunder', 'Shark', 'Hawk', 'Scorpion', 'Blue Smoke', 'Bronze Claw', 'Brown Bear', 'Lightning', 'Boulder', 'Hornet',
];
