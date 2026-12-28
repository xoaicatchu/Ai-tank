# Art direction: flat, clean 2D battle

## Rules for the battle (since 29 December; they win over everything below)
The player rejected 3D-looking tanks and ground in the battle: "Vẫn khó nhìn. Tao bảo game 2d cơ mà. Ai bảo mày thêm 3d vào màn chơi".
- **Nothing in the battle is rendered from a 3D model or lit like one.** No relief, no baked light, no photo texture. All of it is vector art drawn by `art/flat/*.mjs`.
- **Three tones per shape**: base, one darker plane, one light edge. The contour is the shape's own colour made dark. Props in front have it, scenery has none.
- **Easy to read first.** Scenery: pale, quiet, few big shapes, no contour. Ground: calm tile, a clear bright top edge (grass, snow, sand). Tanks: strongest colour and contrast on the screen, each with its own silhouette.
- Judge at 393x852 CSS px, `deviceScaleFactor: 3`: both tanks, the ground edge and the shell must be found at once.
- Sharp: at least one source pixel per device pixel. Quality 0.92 and up. Sharpness wins over file weight.
- Effects are whole shapes that grow and shrink (`fx.mjs`), no gradients or blur.
- The menu may keep its painted pictures; the small map pictures there are made from the battle art (`previews.mjs`).

# Older rules (menu and interface only; for the battle the rules above count)

## Rules since 28 December (they win over anything below)
The player plays upright on an iPhone (393x852 CSS px, **3 device pixels each**) and called the last version blurred ("mờ tịt"),
wants a **2D** battle without 3D effects, really **sharp**, drawn with great care, never childish.
- **Sharp first.** Judge only at `deviceScaleFactor: 3`, at 100 %, on a crop. A picture must have at least one source pixel per device
  pixel where it is shown: play layer 5 px per game px, scenery 3 px per CSS px of its height. Quality 88 and up, no visible webp blocks.
- **Drawn, not photographed.** Finished 2D game illustration, like the scenery of a top-grossing 2D artillery game: strictly side view
  for everything on the play layer, clear shapes, crisp edges, deliberate light and shade planes, hand-placed detail at three scales,
  a slightly darker contour in the object's own colour (never a black cartoon outline), saturated but controlled colour.
  Rendering with Blender as a base is fine; the finish (edge definition, painted planes, highlights, local contrast) is what counts.
- **No** depth of field, bloom, fog veil, lens flare, light shafts over the play layer, film grain or blurred foreground. Distance is
  shown with colour and contrast only; edges of far mountains stay clean.
- Tank, shells and ground edge must read at once at arm's length on the phone.
- **The ground stands out from the scenery** ("hình nền lẫn với địa hình", 28 December): the three ranges are drawn towards one quiet colour per map
  (`haze` in themes.ts), light behind dark ground and dark behind light ground; the ground has a dark contour. Check every new map for it.
- **Detail comes from relief, not from flat planes and lines** (28 December, evening): flat tanks with black outlines were what looked childish.
  Battle tanks are the detailed models in strict side view (`tanks.py battle`), soil, rock, ice and brick are lit height fields (`relief.py`). No drawn outlines on them.
- The start picture is the one place where the background may be out of focus (`keyart.py`).
- Weight comes second: sharpness and detail win.

One picture, one light, one lens. Every asset and every screen has to look like it came out of the same high-budget
mobile artillery game (think of the finish of Tank Stars, World of Tanks Blitz menus, Brawl/Clash loading art), with our own
original designs. Never copy or trace Gunny, DDTank or any other game's art, logos, names or characters.

## What the player rejected, and why
1. Hand-drawn canvas shapes: "like a child drew it". 2. Flat cel shading with ink outlines: "still childish, not
professional". 3. The maps feel cramped and dull: one huge wall of rock fills the screen, no vista, nothing to look at.
4. The start menu is dull: a tank on a hill and some buttons.
So: **no ink outlines, no flat fills, no visible primitive shapes, no cobblestone pattern, no clip-art clouds.**

## Look
- Pre-rendered with Cycles (path traced, PBR materials, real shadows, contact occlusion, bevels everywhere), then saved as light
  2D webp pictures. The game itself stays 2D: nothing 3D runs in the browser.
- Stylised realism: believable materials and light, slightly chunky proportions, strong readable silhouettes, detail at three
  scales (big form, panels/rocks, scratches/pebbles). Rich but controlled colour; never plastic grey, never neon everywhere.
- Light: warm key from the **upper left, about 40 degrees high, slightly in front**; cool sky fill; crisp cool rim from the back
  right. The same for tanks, props, ground and scenery so they sit together. HDRIs (Poly Haven, CC0) are in `/root/bl/hdri/*.exr`.
- Depth: five planes. Sky and farthest range (baked together), far, middle, near landmark layer, play layer, and a dark, out of focus
  foreground at the edges. Each plane further away is lighter, bluer/hazier and lower in contrast. The play layer has the
  strongest contrast and saturation. Tanks must be readable at once against any background.
- Every map has one hero landmark and one light event you remember:
  - GREEN_VALLEY: morning sun rays over a misty river valley, waterfalls, a ruined stone fortress on a cliff, snow peaks.
  - DESERT_WAR: low golden sun, huge rock arches and mesas, buried temple columns, dust plume.
  - FROZEN_MOUNTAIN: blue hour, aurora, glacier walls with inner glow, a frozen shipwreck or old cable station with warm lamps.
  - VOLCANO_ISLAND: erupting volcano at dusk, lava falls, ash lightning, basalt columns.
  - DESTROYED_CITY: overcast sunset breaking through, broken skyscrapers, a collapsed highway/bridge, fires and smoke columns.
  - MOON_BASE: earthrise, hard sunlight, base with domes, landing pad and lit windows, ridge lines, deep black sky with real stars.
- Colour grade: filmic contrast, warm lights, cool shadows. Hazard colour stays readable (lava orange, toxic green, water blue).

## Interface
- Fonts: `--font-stencil` Saira Condensed 700/800 for titles, numbers and buttons; `--font-sans` Be Vietnam Pro for text. Vietnamese first.
- Material: dark gunmetal plates with a fine bevel, a thin light top edge, small angled cuts softened by a radius (the player hates
  ugly square corners), subtle brushed texture. Gold/orange only for the one main action. Team colours: blue #38a7ff, red #ff4d55.
- No default web look: no identical rounded cards in a grid, no plain grey buttons, no emoji. Hierarchy like a shipped game: one huge
  call to action, art as the hero, secondary actions small.
- Works at 1920x1080, 1366x768, 932x430 and 844x390 (phones held sideways, touch targets at least 44 px), nothing overlaps.

## Budgets (the player also complained about weight)
See the rules on top.
Battle frame rate must not fall: no full-screen filters every frame, no big new per-pixel work in JS.

## File contract (webp files in `apps/web/src/art/`)
| name | size | owner |
|---|---|---|
| `tank-<TYPE>-hull/turret/barrel-a/b`, `tank-<TYPE>-track-0..3` | as in `art/pack_tanks.py`, 5 px per game px; a = black paint, b = mid grey paint | 01 |
| `hero-<TYPE>-a/b` | 3/4 view, transparent, 900 px wide, for menus | 01 |
| `shell-*`, `gear-crate/chute/plane`, `icon-*` | shells 200x130 (`shell-fly` 320x208), icons 256x256 transparent, the drawing fills the round button | 02 |
| `boom*`, `smoke*`, `fx-*` sheets | owner decides | 03 |
| `sky-<MAP>` | 1920x1080 opaque: sky + farthest range | 04 05 06 |
| `land-<MAP>-1/2/3` | 2048 wide, transparent top, tiles seamlessly left-right; 1 far, 2 middle, 3 near with landmarks | 04 05 06 |
| `fore-<MAP>` | 2048x420, transparent, seamless left-right, dark and out of focus | 04 05 06 |
| `tile-<GROUND>_soil/rock`, `tile-brick`, `tile-ice`, `cap-<MAP>` | tiles 512x512 seamless; caps 1024x96 | 07 |
| `prop-<name>-<0..2>`, `cloud-0..2` | 4 px per game px, transparent | 08 |
| `key-home` | 1920x1080 menu key art | 09 |

`GROUND` is GREEN, DESERT, FROZEN, VOLCANO, CITY, MOON. Raw PNG renders stay outside the repo.
