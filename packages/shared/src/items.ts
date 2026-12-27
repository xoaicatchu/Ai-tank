import type { LText } from './constants';
export type ItemId = 'REPAIR' | 'SHIELD' | 'TELEPORT' | 'DOUBLE' | 'WIND_STOP' | 'VISION' | 'FUEL' | 'AMMO';
export interface ItemDefinition { id: ItemId; name: LText; desc: LText; color: string }

export const ITEMS: Record<ItemId, ItemDefinition> = {
  REPAIR: { id: 'REPAIR', color: '#4ade80', name: { vi: 'Bộ sửa chữa', en: 'Repair kit' }, desc: { vi: 'Hồi 200 HP.', en: 'Restores 200 HP.' } },
  SHIELD: { id: 'SHIELD', color: '#38bdf8', name: { vi: 'Lá chắn', en: 'Shield' }, desc: { vi: 'Hấp thụ 150 sát thương.', en: 'Absorbs 150 damage.' } },
  TELEPORT: { id: 'TELEPORT', color: '#c084fc', name: { vi: 'Dịch chuyển', en: 'Teleport' }, desc: { vi: 'Chạm bản đồ để dịch chuyển tới đó.', en: 'Tap the map to jump there.' } },
  DOUBLE: { id: 'DOUBLE', color: '#f87171', name: { vi: 'Nhân đôi', en: 'Double damage' }, desc: { vi: 'Phát bắn kế tiếp gây gấp đôi sát thương.', en: 'Your next shot deals double damage.' } },
  WIND_STOP: { id: 'WIND_STOP', color: '#e2e8f0', name: { vi: 'Lặng gió', en: 'Wind stop' }, desc: { vi: 'Tắt gió trong lượt này.', en: 'No wind this turn.' } },
  VISION: { id: 'VISION', color: '#22d3ee', name: { vi: 'Dự đoán điểm rơi', en: 'Trajectory vision' }, desc: { vi: 'Hiện toàn bộ đường đạn.', en: 'Shows the full trajectory.' } },
  FUEL: { id: 'FUEL', color: '#fbbf24', name: { vi: 'Thùng xăng', en: 'Fuel boost' }, desc: { vi: 'Thêm 80 nhiên liệu.', en: '+80 fuel.' } },
  AMMO: { id: 'AMMO', color: '#fb923c', name: { vi: 'Hộp đạn', en: 'Ammo box' }, desc: { vi: 'Bổ sung 1 viên cho 3 loại đạn đã dùng.', en: 'Refills one round for three used weapons.' } },
};
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
export const LOADOUT_SIZE = 4;
export const DEFAULT_LOADOUT: ItemId[] = ['REPAIR', 'SHIELD', 'TELEPORT', 'VISION'];
