/** The part of zod the protocol uses, in one page instead of 330 KB. test/zod.test.ts holds it against the real one. */
type R = { ok: true; v: unknown } | { ok: false };
const NO: R = { ok: false }, yes = (v: unknown): R => ({ ok: true, v });
class T {
  shape?: Record<string, T>; only?: unknown;
  constructor(readonly run: (v: unknown) => R) {}
  safeParse(v: unknown) { const r = this.run(v); return r.ok ? { success: true as const, data: r.v } : { success: false as const }; }
  private then_(f: (v: never) => R) { return new T((v) => { const r = this.run(v); return r.ok ? f(r.v as never) : r; }); }
  refine(f: (v: never) => boolean) { return this.then_((v) => (f(v) ? yes(v) : NO)); }
  transform(f: (v: never) => unknown) { return this.then_((v) => yes(f(v))); }
  pipe(t: T) { return this.then_((v) => t.run(v)); }
  optional() { return new T((v) => (v === undefined ? yes(v) : this.run(v))); }
  nullish() { return new T((v) => (v == null ? yes(v) : this.run(v))); }
  default(d: unknown) { return new T((v) => (v === undefined ? yes(d) : this.run(v))); }
  private size(ok: (n: number) => boolean) { return this.refine((v: unknown) => ok(typeof v === 'number' ? v : (v as { length: number }).length)); }
  min(n: number) { return this.size((x) => x >= n); }
  max(n: number) { return this.size((x) => x <= n); }
  nonnegative() { return this.min(0); }
  int() { return this.refine((v: number) => Number.isSafeInteger(v)); }
  finite() { return this; }
  trim() { return this.transform((v: string) => v.trim()); }
  toUpperCase() { return this.transform((v: string) => v.toUpperCase()); }
  toLowerCase() { return this.transform((v: string) => v.toLowerCase()); }
  regex(r: RegExp) { return this.refine((v: string) => r.test(v)); }
  partial() { return object(Object.fromEntries(Object.entries(this.shape!).map(([k, t]) => [k, t.optional()]))); }
}
const plain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const is = (f: (v: unknown) => boolean) => new T((v) => (f(v) ? yes(v) : NO));
function object(shape: Record<string, T>) {
  const t = new T((v) => {
    if (!plain(v)) return NO; const out: Record<string, unknown> = {};
    for (const [k, s] of Object.entries(shape)) { const own = Object.hasOwn(v, k) ? v[k] : undefined, r = s.run(own); if (!r.ok) return NO; if (r.v !== undefined || k in v) out[k] = r.v; }
    return yes(out);
  });
  t.shape = shape; return t;
}
const literal = (x: unknown) => { const t = is((v) => v === x); t.only = x; return t; };
export const z = {
  object, literal,
  string: () => is((v) => typeof v === 'string'), number: () => is((v) => typeof v === 'number' && Number.isFinite(v)), boolean: () => is((v) => typeof v === 'boolean'), unknown: () => new T(yes),
  enum: (all: readonly string[]) => is((v) => typeof v === 'string' && all.includes(v)),
  array: (t: T) => new T((v) => { if (!Array.isArray(v)) return NO; const out: unknown[] = []; for (const x of v) { const r = t.run(x); if (!r.ok) return NO; out.push(r.v); } return yes(out); }),
  record: (_k: T, t: T) => new T((v) => { if (!plain(v)) return NO; const out: Record<string, unknown> = {}; for (const [k, x] of Object.entries(v)) { if (k === '__proto__') continue; const r = t.run(x); if (!r.ok) return NO; out[k] = r.v; } return yes(out); }),
  union: (all: T[]) => new T((v) => { for (const t of all) { const r = t.run(v); if (r.ok) return r; } return NO; }),
  discriminatedUnion: (key: string, all: T[]) => new T((v) => { const t = plain(v) && all.find((o) => o.shape![key].only === v[key]); return t ? t.run(v) : NO; }),
};
