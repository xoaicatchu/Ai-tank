import '@fontsource/be-vietnam-pro/vietnamese-500.css';
import '@fontsource/be-vietnam-pro/latin-500.css';
import '@fontsource/be-vietnam-pro/vietnamese-700.css';
import '@fontsource/be-vietnam-pro/latin-700.css';
import '@fontsource/saira-condensed/vietnamese-700.css';
import '@fontsource/saira-condensed/latin-700.css';
import '@fontsource/saira-condensed/vietnamese-800.css';
import '@fontsource/saira-condensed/latin-800.css';
import '../../styles.css';
import '../../hud.css';
import { Profiler } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { MatchConfig } from '@tl/protocol';
import { TANKS, WEAPONS, type TankTypeId } from '@tl/shared';
import { battle } from '../../game/BattleScene';
import { emptyHud, useHud, usePrefs, type Hud as State, type HudTank } from '../../store';
import { Hud } from '../Hud';

/** Test page of the console: /deck.html?state=ready&tank=RANGER&lang=vi. The real HUD with made-up numbers over a photograph of a battle. Never part of the game: no page of the build leads here. */
const q = new URLSearchParams(location.search), state = q.get('state') ?? 'ready', type = (q.get('tank') ?? 'RANGER') as TankTypeId, own = TANKS[type].shells;
const tank = (id: string, name: string, team: number, o: Partial<HudTank>): HudTank => ({ id, name, team, type, paint: TANKS[type].color, hp: 1000, maxHp: 1000, shield: 0, statuses: [], alive: true, connected: true, hasSkill: false, skillCd: 0, flyCd: 0, level: 1, ...o }) as HudTank;
const me = (o: Partial<HudTank> = {}) => [tank('me', 'Xoai', 0, o), tank('foe', 'Diều Hâu', 1, { type: 'FALCON', paint: TANKS.FALCON.color, maxHp: 1020, hp: 760, level: 4 })];
const status = (kind: string) => [{ kind, turns: 1 }] as unknown as HudTank['statuses'];
const config = { mode: '1v1', map: 'VOLCANO_ISLAND', turnSeconds: 30, items: true, stage: 4 } as unknown as MatchConfig;
const base: Partial<State> = { ready: true, config, mine: ['me'], self: 'me', current: 'me', tanks: me(), myTurn: true, round: 5, turnId: 5, wind: -0.3, left: 23, endsAt: 1, power: 60, angle: 45, last: { angle: 52, power: 71 }, weapon: own[0], ammo: Object.fromEntries(own.map((w) => [w, WEAPONS[w].ammo])), items: { REPAIR: 2, SHIELD: 2 } };
const states: Record<string, Partial<State>> = {
  ready: {}, away: { myTurn: false, current: 'foe' }, charging: { charging: true }, flying: { flying: true }, lowfuel: { fuel: 14 }, nofuel: { fuel: 0 }, locked: { round: 1, last: null },
  cooldown: { tanks: me({ hasSkill: true, skillCd: 2, flyCd: 2 }), items: { SHIELD: 2 } }, empty: { ammo: Object.fromEntries(own.map((w, i) => [w, i ? 0 : -1])), items: { REPAIR: 0, SHIELD: 0 } }, used: { itemUsed: true },
  frozen: { tanks: me({ statuses: status('frozen') }) }, emp: { tanks: me({ hasSkill: true, statuses: status('emp') }), items: { SHIELD: 2 } }, teleport: { items: { TELEPORT: 1, SHIELD: 2 }, teleporting: true },
  many: { config: { ...config, mode: 'practice', stage: undefined } as MatchConfig, tanks: me({ hasSkill: true }), items: { REPAIR: 99, SHIELD: 99, TELEPORT: 99, DOUBLE: 99, AMMO: 99 } }, guide: { guide: true }, teach: {},
};
usePrefs.setState({ lang: q.get('lang') === 'en' ? 'en' : 'vi', deskShots: state === 'teach' ? 0 : 2, stickSeen: state !== 'teach', muted: true });
if (state === 'charging') battle()!.chargeAt = performance.now() - 0.6 * 3600;
useHud.setState({ ...emptyHud, ...base, ...(states[state] ?? {}) });
if (!states[state]) console.warn(`unknown state ${state}; there are ${Object.keys(states).join(' ')}`);
Object.assign(window, { hud: useHud, commits: 0 });
// the photograph whose size is nearest to the window; the gradient stands in while there is none
const far = ([w, h]: number[]) => Math.abs(w - innerWidth) + Math.abs(h - innerHeight), near = [[1280, 720], [1366, 768], [1440, 900], [1920, 1080], [2560, 1440]].reduce((a, b) => (far(b) < far(a) ? b : a));
const box = document.getElementById('root')! as HTMLElement & { root?: Root }; box.root ??= createRoot(box);
box.root.render(<div className="battle absolute inset-0" style={{ background: `url(/@fs/tmp/s/dk/bg/${near.join('x')}.png) center / cover, linear-gradient(#7b4a86, #c56a86 60%, #3a2a33 60%)` }}><Profiler id="hud" onRender={() => { (window as unknown as { commits: number }).commits++; }}><Hud /></Profiler></div>);
