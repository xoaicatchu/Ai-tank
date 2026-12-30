/** Skill icons in the style of the others: ink outline, two flat tones, a light on the left. `node art/flat/icons.mjs` writes them to apps/web/src/art. */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const K = '#1c1626', S = `stroke="${K}" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"`;
const burst = (x, y, R, r, n) => Array.from({ length: n * 2 }, (_, i) => { const a = (Math.PI * i) / n - Math.PI / 2, q = i % 2 ? r : R; return `${(x + q * Math.cos(a)).toFixed(1)} ${(y + q * Math.sin(a)).toFixed(1)}`; }).join('L');
/** a shell standing up, 62 wide */
const shell = (tip, tip2) => `<path d="M94 226V118Q94 58 128 26Q162 58 162 118V226Z" fill="#f2b63a" ${S}/><path d="M136 32Q158 62 158 118V222H128V40Z" fill="#cf8b1e"/><path d="M98 116Q98 62 128 32Q158 62 158 116Z" fill="${tip}"/><path d="M128 32Q158 62 158 116H134Q140 70 128 32Z" fill="${tip2}"/><path d="M94 116H162V132H94Z" fill="#fff1c9"/><path d="M94 196H162V208H94Z" fill="#8f5a12"/><path d="M108 140V188" stroke="#ffe08a" stroke-width="9" stroke-linecap="round"/><path d="M94 226V118Q94 58 128 26Q162 58 162 118V226Z" fill="none" ${S}/>`;
const shield = (a, b) => `<path d="M118 20L206 50V128Q206 196 118 238Q30 196 30 128V50Z" fill="#e8eef4" ${S}/><path d="M118 42L186 65V128Q186 180 118 214Z" fill="${b}"/><path d="M118 42L50 65V128Q50 180 118 214Z" fill="${a}"/>`;
const ICONS = {
  'icon-i-POWER': `<path d="M${burst(128, 128, 122, 76, 9)}Z" fill="#ff7a2e" ${S}/><path d="M${burst(128, 128, 92, 60, 9)}Z" fill="#ffc53d"/>${shell('#e8432e', '#b82a1f')}`,
  'icon-i-IGNITE': `<path d="M130 246C66 246 36 206 38 164C40 128 62 112 66 74C84 84 92 98 94 112C104 78 118 40 160 12C158 46 176 66 190 88C196 80 198 72 198 60C220 92 226 128 222 164C216 214 184 246 130 246Z" fill="#ff7a1f" ${S}/><path d="M130 240C90 240 66 212 68 176C70 156 80 146 86 130C94 138 98 146 100 156C108 128 122 108 146 92C146 116 160 128 172 144C178 140 180 132 180 124C192 148 196 164 192 182C186 218 166 240 130 240Z" fill="#ffc53d"/><g transform="translate(46 74) scale(.66)">${shell('#e8432e', '#b82a1f')}</g>`,
  'icon-i-THORNS': `${shield('#26b8a5', '#138475')}<path d="M238 70H120V44L64 88L120 132V106H238Z" transform="translate(0 46)" fill="#ffd23f" ${S}/><path d="M238 88H100L120 106H238Z" transform="translate(0 46)" fill="#e0a21c"/><path d="M238 70H120V44L64 88L120 132V106H238Z" transform="translate(0 46)" fill="none" ${S}/>`,
  'icon-t-PHANTOM': `<path d="M128 14C170 74 208 116 208 160A80 80 0 0 1 48 160C48 116 86 74 128 14Z" fill="#e5344a" ${S}/><path d="M128 26C166 82 202 120 202 160A74 74 0 0 1 128 234Q176 200 170 150Q164 100 128 26Z" fill="#a91c38"/><path d="M76 158Q78 132 96 108" fill="none" stroke="#ff9aa6" stroke-width="13" stroke-linecap="round"/><path d="M112 126H144V152H170V184H144V210H112V184H86V152H112Z" fill="#fff" ${S}/>`,
  'icon-n-KIT': `<path d="M92 66V44Q92 30 106 30H150Q164 30 164 44V66" fill="none" stroke="${K}" stroke-width="28"/><path d="M92 70V44Q92 30 106 30H150Q164 30 164 44V70" fill="none" stroke="#c3ccd6" stroke-width="12"/><rect x="24" y="64" width="208" height="164" rx="16" fill="#7c5cff" ${S}/><path d="M28 146H228V212Q228 224 216 224H40Q28 224 28 212Z" fill="#5b3fd6"/><path d="M46 86H128" stroke="#b9a8ff" stroke-width="11" stroke-linecap="round"/><path d="M74 126H98V102H122V126H146V150H122V174H98V150H74Z" transform="translate(-22 14)" fill="#fff" ${S}/><path d="M158 128L186 106H200V194H172V140L158 148Z" fill="#ffd23f" ${S}/>`,
};
const b = await chromium.launch(), p = await b.newPage();
for (const [name, body] of Object.entries(ICONS)) {
  const url = await p.evaluate(async (svg) => { const i = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent(svg); await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 256; c.getContext('2d').drawImage(i, 0, 0, 256, 256); return c.toDataURL('image/webp', 0.92); }, `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 256 256">${body}</svg>`);
  writeFileSync(new URL(`../../apps/web/src/art/${name}.webp`, import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
}
await b.close();
