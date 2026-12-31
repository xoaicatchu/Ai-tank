import Phaser from 'phaser';

/** Fire as one moving body, computed for every pixel: tongues that rise, bend and tear off, cut into five flat colours with sharp edges. No picture is repeated and no size makes it blurred. */
const FRAG = `
precision highp float;
varying vec2 fragCoord;
uniform float clock; uniform vec2 area; uniform float ground[10]; uniform float tall; uniform float span; uniform float amount; uniform float seed; uniform float wind; uniform float px;
float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p) { return noise(p) * .56 + noise(p * 2.03 + 7.1) * .29 + noise(p * 4.1 + 3.7) * .15; }
void main() {
  float x = fragCoord.x, s = clamp(x / area.x, 0., .9999) * 9., g = 0.;
  for (int i = 0; i < 9; i++) { float k = s - float(i); if (k >= 0. && k < 1.) g = mix(ground[i], ground[i + 1], k); }
  float h = (fragCoord.y - g) / tall;                 // 0 on the ground, 1 at the usual tip
  if (h < -.12 || amount <= 0.) discard;
  float edge = min(x, area.x - x) / span, t = clock + seed;
  float lean = wind * h * h * .5;
  vec2 q = vec2((x / tall + seed * 3.7 - lean) * 2.1, h * 1.15);
  // hot air rises faster the higher it is and pulls the flame to and fro
  vec2 w = vec2(fbm(q * 1.5 + vec2(0., -t * 1.9)) - .5, fbm(q * 1.5 + vec2(31.7, -t * 2.3)) - .5);
  float up = max(h, 0.), a = q.x + w.x * (.35 + up * 1.5);
  // tongues: each place burns high or low, and changes its mind
  float tongue = smoothstep(.12, .9, noise(vec2(a * 1.5, t * 1.05)) * .62 + noise(vec2(a * 3.4 + 9., t * 1.9)) * .42);
  float n = fbm(vec2(a * 1.9, h * 1.5 - t * 2.5) + w * .8);
  float reach = (.2 + .98 * tongue) * smoothstep(0., 1., edge) * amount;
  float v = reach - up * (.78 + .1 * up) + (n - .5) * (.3 + 1.25 * up) * smoothstep(0., .3, reach);
  float aa = 1.6 * px / tall;
  #define CUT(a) smoothstep(a - aa, a + aa, v)
  float body = CUT(.05) * smoothstep(-.1, -.1 + aa, h);
  vec3 c = mix(vec3(.74, .13, .05), vec3(.97, .32, .06), CUT(.13));
  c = mix(c, vec3(1., .58, .10), CUT(.3)); c = mix(c, vec3(1., .82, .27), CUT(.52)); c = mix(c, vec3(1., .96, .72), CUT(.84));
  if (body < .004) discard;
  gl_FragColor = vec4(c * body, body);
}
`;
const N = 10, MAX = 14;
interface Fire { img: Phaser.GameObjects.Shader; key: string; on: boolean; amount: number; want: number; fresh: boolean }
export interface FireAt { /** left end and width */ x: number; w: number; tall: number; /** height of the ground at a place */ y: (x: number) => number; amount?: number; z?: number; seed?: number; wind?: number; /** how wide the ends are where it burns lower */ span?: number }

/** Whoever burns says so in every picture; a fire nobody asks for any more goes out by itself. */
export class Flames {
  private all: Fire[] = []; private clock = Math.random() * 50; readonly ok: boolean;
  constructor(private scene: Phaser.Scene) {
    this.ok = scene.renderer.type === Phaser.WEBGL;
    // a few are made ready while the battle loads: compiling one in the middle of a blast costs a picture
    if (this.ok) for (let i = 0; i < 4; i++) this.make();
  }
  private make(): Fire {
    const num = (value: number) => ({ type: '1f', value }), shader = new Phaser.Display.BaseShader('flame', FRAG, undefined, { clock: num(0), area: { type: '2f', value: { x: 100, y: 100 } }, ground: { type: '1fv', value: Array(N).fill(0) }, tall: num(60), span: num(30), amount: num(0), seed: num(0), wind: num(0), px: num(1) });
    const f: Fire = { img: this.scene.add.shader(shader, 0, 0, 100, 100).setVisible(false), key: '', on: false, amount: 0, want: 0, fresh: false }; this.all.push(f); return f;
  }
  put(key: string, a: FireAt) {
    if (!this.ok) return;
    let f = this.all.find((q) => q.on && q.key === key);
    if (!f) { f = this.all.find((q) => !q.on) ?? (this.all.length < MAX ? this.make() : undefined); if (!f) return; f.key = key; f.on = true; f.amount = 0; }
    f.fresh = true; f.want = a.amount ?? 1;
    const ys = Array.from({ length: N }, (_, i) => a.y(a.x + (a.w * i) / (N - 1))), foot = Math.max(...ys) + a.tall * 0.1, h = foot - Math.min(...ys) + a.tall * 1.75, u = f.img.uniforms;
    f.img.setSize(a.w, h).setOrigin(0, 1).setPosition(a.x, foot); if (f.img.depth !== (a.z ?? 11)) f.img.setDepth(a.z ?? 11);
    u.area.value.x = a.w; u.area.value.y = h; u.ground.value = ys.map((y) => foot - y); u.tall.value = a.tall; u.span.value = a.span ?? Math.min(a.w / 2, a.tall * 0.55); u.seed.value = a.seed ?? 0; u.wind.value = a.wind ?? 0;
  }
  update(dt: number) {
    this.clock += dt;
    for (const f of this.all) if (f.on) {
      const to = f.fresh ? f.want : 0; f.amount += Phaser.Math.Clamp(to - f.amount, -dt * 1.9, dt * 3.4); f.fresh = false;
      if (to === 0 && f.amount <= 0.02) { f.on = false; f.img.setVisible(false); continue; }
      f.img.setVisible(true); f.img.uniforms.clock.value = this.clock; f.img.uniforms.amount.value = f.amount; f.img.uniforms.px.value = 1 / this.scene.cameras.main.zoom;
    }
  }
}
