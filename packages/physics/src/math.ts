/**
 * Trigonometry built only from IEEE-754 exact operations (+ - * / sqrt).
 * Math.sin and friends may differ by an ulp between V8 and JavaScriptCore,
 * which is enough to desynchronise a pixel terrain. These never do.
 */
export const PI = 3.141592653589793;
const TAU = 2 * PI;

export function dsin(x: number): number {
  x = x - Math.floor(x / TAU) * TAU;
  let sign = 1;
  if (x > PI) { x -= PI; sign = -1; }
  if (x > PI / 2) x = PI - x;
  const x2 = x * x;
  let term = x;
  let sum = x;
  for (let n = 1; n <= 9; n++) {
    term *= -x2 / (2 * n * (2 * n + 1));
    sum += term;
  }
  return sign * sum;
}
export const dcos = (x: number) => dsin(x + PI / 2);

export function datan(v: number): number {
  if (v < 0) return -datan(-v);
  if (v > 1) return PI / 2 - datan(1 / v);
  // halve the argument twice so the series converges quickly
  const h1 = v / (1 + Math.sqrt(1 + v * v));
  const h2 = h1 / (1 + Math.sqrt(1 + h1 * h1));
  const s = h2 * h2;
  let sum = 0;
  let p = h2;
  for (let n = 0; n < 14; n++) {
    sum += (n % 2 ? -p : p) / (2 * n + 1);
    p *= s;
  }
  return 4 * sum;
}
export function datan2(y: number, x: number): number {
  if (x > 0) return datan(y / x);
  if (x < 0) return y >= 0 ? datan(y / x) + PI : datan(y / x) - PI;
  return y > 0 ? PI / 2 : y < 0 ? -PI / 2 : 0;
}
export const rad = (deg: number) => (deg * PI) / 180;
export const deg = (r: number) => (r * 180) / PI;
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const round1 = (v: number) => Math.round(v * 10) / 10;
export const smooth = (t: number) => t * t * (3 - 2 * t);
