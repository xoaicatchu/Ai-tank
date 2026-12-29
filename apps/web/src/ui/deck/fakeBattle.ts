import type { WeaponId } from '@tl/shared';
import type { BattleScene } from '../../game/BattleScene';
import { useHud, type HudTank } from '../../store';

/** Stands in for game/BattleScene on the test page (vite.deck.config.ts swaps the import), so Phaser is not loaded. Same speeds for angle, force and charge; no shell flies: after the shot the turn comes back in 1.6 s. */
export const CHARGE_SECONDS = 3.6;
const HOLD_MS = 260, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), get = useHud.getState, set = useHud.setState, one = (v: number) => Math.round(v * 10) / 10;
let move = 0, turn = 0, held = 0, acc = 0, was = 0, pressAt = 0, pressTimer = 0, powerTimer = 0;
const at = (now: number) => { const c = (Math.max(0, now - fake.chargeAt) / 1000 / CHARGE_SECONDS) % 2; return one(100 * (c > 1 ? 2 - c : c)); };
const change = (f: (t: HudTank) => HudTank) => set({ tanks: get().tanks.map((t) => (t.id === get().self ? f(t) : t)) });
const fake = {
  chargeAt: 0,
  get power(): number { return get().charging ? at(performance.now()) : get().power; },
  setMove(d: number) { move = d; }, setDir(dir: 1 | -1) { set({ dir }); }, flip() { set({ dir: get().dir === 1 ? -1 : 1 }); }, nudge(d: number) { fake.setAngle(get().angle + d); },
  setAngle(a: number) { const v = one(clamp(a, 0, 90)); if (get().myTurn && v !== get().angle) set({ angle: v }); },
  holdAngle(d: number) { turn = d; held = acc = 0; if (d) fake.setAngle(get().angle + d); },
  setPower(p: number) { if (get().myTurn && !get().charging) set({ power: one(clamp(p, 0, 100)) }); },
  holdPower(d: number) { clearTimeout(powerTimer); if (!d) return; let first = true; const go = () => { fake.setPower(get().power + d); powerTimer = window.setTimeout(go, first ? 380 : 45); first = false; }; go(); },
  press() { const h = get(); if (!h.myTurn || pressAt) return; pressAt = performance.now(); fake.chargeAt = pressAt + HOLD_MS - (h.power / 100) * CHARGE_SECONDS * 1000; pressTimer = window.setTimeout(() => set({ charging: true }), HOLD_MS); },
  release() { if (!pressAt) return; const p = performance.now() - pressAt < HOLD_MS ? get().power : at(performance.now()); fake.stopCharge(); set({ myTurn: false, power: p, flying: false, last: { angle: get().angle, power: p } }); setTimeout(() => set({ myTurn: true }), 1600); },
  stopCharge() { clearTimeout(pressTimer); pressAt = 0; if (get().charging) set({ charging: false }); },
  select(weapon: WeaponId) { set({ weapon }); }, fly() { if (get().myTurn) set({ flying: !get().flying }); }, skill() { change((t) => ({ ...t, skillCd: 3 })); },
  item(id: string) { if (id === 'TELEPORT') { set({ teleporting: !get().teleporting }); return; } const items = { ...get().items } as Record<string, number>; items[id]--; set({ items, itemUsed: true }); },
  showReach() {}, guide(on: boolean) { set({ guide: on }); }, recenter() { set({ free: false }); }, skip() {}, practice() {}, lookAt() {}, edge: () => null, overview: () => null,
};
const loop = (now: number) => {
  const dt = Math.min(0.1, (now - was) / 1000); was = now;
  if (get().myTurn && turn) { held += dt; if (held > 0.32) { acc += dt * (held > 1.1 ? 42 : 17) * Math.abs(turn); const s = Math.abs(turn), n = Math.floor(acc / s); if (n) { acc -= n * s; fake.setAngle(get().angle + Math.sign(turn) * n * s); } } }
  if (get().myTurn && move && !get().charging && get().fuel > 0) set({ fuel: Math.max(0, get().fuel - dt * 22), dir: move as 1 | -1 });
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
export const battle = () => fake as unknown as BattleScene;
export const along = new Set<() => void>();

const keys = new Set<string>();
/** Q and E: the next shell that can be fired */
const cycle = (d: number) => { const all = [...document.querySelectorAll<HTMLButtonElement>('.shell-btn')], n = all.length, i = all.findIndex((b) => b.getAttribute('aria-pressed') === 'true'); for (let k = 1; k <= n; k++) { const b = all[(i + d * k + n * n) % n]; if (!b.disabled) { b.click(); return; } } };
/** 1, 2, ...: skill first, then the items, as in the battle */
const perk = (n: number) => { const h = get(), self = h.tanks.find((t) => t.id === h.self); if (!h.myTurn || !self) return; const own = [...(self.hasSkill ? ['SKILL'] : []), ...Object.keys(h.items)], id = own[n]; if (id === 'SKILL') { if (!self.skillCd) fake.skill(); } else if (id && !h.itemUsed && h.items[id as keyof typeof h.items]) fake.item(id); };
addEventListener('keydown', (e) => {
  if (e.repeat || keys.has(e.code)) return; keys.add(e.code); const s = e.shiftKey ? 0.1 : 1;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  switch (e.code) {
    case 'KeyA': case 'ArrowLeft': fake.setMove(-1); break; case 'KeyD': case 'ArrowRight': fake.setMove(1); break;
    case 'KeyW': case 'ArrowUp': fake.holdAngle(s); break; case 'KeyS': case 'ArrowDown': fake.holdAngle(-s); break;
    case 'Minus': fake.holdPower(-s); break; case 'Equal': fake.holdPower(s); break; case 'KeyQ': cycle(-1); break; case 'KeyE': cycle(1); break;
    case 'Space': fake.press(); break; case 'KeyF': fake.fly(); break; case 'KeyH': fake.guide(!get().guide); break; case 'Escape': fake.stopCharge(); fake.guide(false); break;
    default: { const n = /^Digit([1-9])$/.exec(e.code); if (n) perk(+n[1] - 1); }
  }
});
addEventListener('keyup', (e) => {
  keys.delete(e.code); if (e.code === 'Space') fake.release();
  if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) fake.setMove(0); if (['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'].includes(e.code)) fake.holdAngle(0); if (['Minus', 'Equal'].includes(e.code)) fake.holdPower(0);
});
