"""Painter of the valley and the ice map: crisp 2D scenery at final size. Land forms come from pack_04.mountains, but they are
drawn, not rendered: light falls in a few flat planes with clean edges, trees and clouds are single painted shapes.
Everything is drawn at twice the final size and scaled down once. Used by scene_valley.py and scene_ice.py (part `paint`)."""
import ctypes, hashlib, math, os, subprocess, tempfile
import numpy as np
from PIL import Image, ImageDraw
from pack_04 import W, F, p, fbm, worley, ss, wrapx, mountains, blur, slope_of, resize

SRC = r'''
#include <math.h>
#include <string.h>
typedef float f;
static int wr(int a,int n){a%=n;return a<0?a+n:a;}
static f cub(f a,f b,f c,f d,f t){return b+.5f*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));}
static f smp(const f*h,int nx,int ny,f x,f y){if(y<0)y=0;if(y>ny-1.001f)y=ny-1.001f;int X=floorf(x),Y=y;f u=x-X,q[4];for(int j=0;j<4;j++){int r=Y+j-1;if(r<0)r=0;if(r>ny-1)r=ny-1;const f*R=h+r*nx;q[j]=cub(R[wr(X-1,nx)],R[wr(X,nx)],R[wr(X+1,nx)],R[wr(X+2,nx)],u);}return cub(q[0],q[1],q[2],q[3],y-Y);}
/* what the camera sees of a height field: for every pixel the row of the field (float), -1 where there is none */
void look(const f*h,int nx,int ny,f y0,f dy,f cp,f sp,int w,int H,f foot,f pxu,f*out){
 #pragma omp parallel for schedule(dynamic,16)
 for(int i=0;i<w;i++){int row=H-1;f pv=-1e9,x=(i+.5f)/w*nx-.5f;for(int j=0;j<H;j++)out[j*w+i]=-1;
  for(int s=0;s<(ny-1)*3&&row>=0;s++){f y=s/3.f,v=smp(h,nx,ny,x,y)*cp+(y0+y*dy)*sp;f need=foot+(H-row-.5f)/pxu;while(row>=0&&v>=need){f t=pv<-1e8?0:(need-pv)/(v-pv+1e-9f);if(t<0)t=0;out[row*w+i]=y-(1-t)/3.f>0?y-(1-t)/3.f:0;row--;need=foot+(H-row-.5f)/pxu;}pv=v;}}}
void take(const f*h,int nx,int ny,int w,int H,const f*yy,f*out){
 #pragma omp parallel for
 for(int j=0;j<H;j++)for(int i=0;i<w;i++){f y=yy[j*w+i];out[j*w+i]=y<0?0:smp(h,nx,ny,(i+.5f)/w*nx-.5f,y);}}
/* cast shadow: how far above the surface the sun ray is blocked */
void shade(const f*h,int nx,int ny,f dx,f dy,f sx,f sy,f sz,f*out){
 #pragma omp parallel for
 for(int j=0;j<ny;j++)for(int i=0;i<nx;i++){f b=-9;for(int s=1;s<140;s++){f q=s*.16f*(1+s*.012f),X=i+sx*q/dx,Y=j+sy*q/dy;if(Y<0||Y>ny-1.01f)break;int a=floorf(X),c=Y;f u=X-a,v=Y-c;const f*A=h+c*nx,*B=A+nx;int a0=wr(a,nx),a1=wr(a+1,nx);f z=(A[a0]*(1-u)+A[a1]*u)*(1-v)+(B[a0]*(1-u)+B[a1]*u)*v;f e=(z-h[j*nx+i]-sz*q)/(1+q*.12f);if(e>b)b=e;}out[j*nx+i]=b;}}
/* balls in front of each other; N makes their rims lumpy */
void balls(const f*s,int n,const f*N,int w,int h,f*zb,f*nx,f*ny,f*id){
 for(int k=0;k<n;k++){f x=s[4*k],y=s[4*k+1],z=s[4*k+2],r=s[4*k+3];int a=fmaxf(0,x-r*1.3f),b=fminf(w-1,x+r*1.3f),c=fmaxf(0,y-r*1.3f),d=fminf(h-1,y+r*1.3f);
  for(int J=c;J<=d;J++)for(int I=a;I<=b;I++){int q=J*w+I;f R=r*(1+.16f*N[q]),u=(I-x)/R,v=(J-y)/R,e=1-u*u-v*v;if(e<=0)continue;f Z=z+R*sqrtf(e);if(Z>zb[q]){zb[q]=Z;nx[q]=u;ny[q]=v;id[q]=k;}}}}
/* one sprite over the picture, wraps in x. pal: 4 colours by tone, snow colours lit and shaded */
void stamp(f*im,int w,int h,const f*sp,int sw,int sh,int x0,int y0,const f*pal,f mirror){
 for(int j=0;j<sh;j++){int Y=y0+j;if(Y<0||Y>=h)continue;for(int i=0;i<sw;i++){const f*s=sp+(j*sw+(mirror>0?sw-1-i:i))*3;f a=s[2];if(a<=.003f)continue;f*d=im+(Y*w+wr(x0+i,w))*4;f t=s[0]*3;int k=t;if(k>2)k=2;f u=t-k;f na=a+d[3]*(1-a);
  for(int c=0;c<3;c++){f q=pal[k*3+c]*(1-u)+pal[k*3+3+c]*u;f sn=pal[12+c]*(.35f+.65f*s[0])+pal[15+c]*(.65f-.65f*s[0]);q=q*(1-s[1])+sn*s[1];d[c]=(q*a+d[c]*d[3]*(1-a))/na;}d[3]=na;}}}
'''
def core():
    so = os.path.join(tempfile.gettempdir(), 'pnt-' + hashlib.md5(SRC.encode()).hexdigest()[:10] + '.so')
    if not os.path.exists(so): open(so[:-3] + '.c', 'w').write(SRC); subprocess.check_call(['cc', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-shared', '-fPIC', '-o', so, so[:-3] + '.c', '-lm'])
    return ctypes.CDLL(so)
C = core()
f32 = lambda a: np.ascontiguousarray(a, np.float32)
hexc = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
pal = lambda *c: f32([hexc(q) for q in c])
def mix(a, b, k): return a + (b - a) * k
def aa(v, t, soft=1.):
    """1 where v > t, with an edge exactly one pixel wide wherever v runs smoothly: the clean edge of a painted plane."""
    gy, gx = np.gradient(v); return np.clip((v - t) / (np.hypot(gx, gy) * 1.4 * soft + 1e-4) + .5, 0, 1)
def lay(c, col, k): return c + (col - c) * k[..., None]
def down(a, n=2): h, w = a.shape[0] // n * n, a.shape[1] // n * n; return a[:h, :w].reshape(h // n, n, w // n, n, -1).mean((1, 3))
def box(a, r, wrap=True):
    """Fast box blur, twice."""
    for _ in range(2):
        q = np.cumsum(np.pad(a, ((0, 0), (r + 1, r)), 'wrap' if wrap else 'edge'), 1, dtype=np.float64); a = (q[:, 2 * r + 1:] - q[:, :-2 * r - 1]) / (2 * r + 1)
        q = np.cumsum(np.pad(a, ((r + 1, r), (0, 0)), 'edge'), 0); a = (q[2 * r + 1:] - q[:-2 * r - 1]) / (2 * r + 1)
    return a.astype(np.float32)


class View:
    """A height field as the camera sees it, with everything a painter asks for at each pixel."""
    def __init__(s, x, y, h, frame, w, hpx, sun=(-.70, -.34, .60), form=7):
        s.w, s.h = w, hpx; H, foot, a = frame; s.pxu = w / W; h = f32(h); s.field = (x, y, h); ny, nx = h.shape; cp, sp = math.cos(math.radians(a)), math.sin(math.radians(a)); s.Yi = np.empty((hpx, w), np.float32); dy = y[1] - y[0]
        C.look(p(h), nx, ny, F(y[0]), F(dy), F(cp), F(sp), w, hpx, F(foot), F(s.pxu), p(s.Yi)); s.mask = s.Yi >= 0; s.Y = y[0] + s.Yi * dy; s.X = np.broadcast_to((np.arange(w, dtype=np.float32) + .5) / w * W - W / 2, s.Y.shape); s.Z = s.take(h)
        n = np.array(sun) / np.linalg.norm(sun)
        def lit(q): sl, gx, gy = slope_of(q, x, y); return (-gx * n[0] - gy * n[1] + n[2]) / np.sqrt(1 + sl * sl), sl
        a, sl = lit(h); b, _ = lit(blur(h, form)); sh = np.empty_like(h); C.shade(p(h), nx, ny, F(x[1] - x[0]), F(dy), F(n[0]), F(n[1]), F(n[2]), p(sh)); s.fine = s.take(a); s.form = s.take(b); s.cast = s.take(blur(sh, 1)); s.slope = s.take(blur(sl, 1)); s.hollow = s.take(blur(h, 9) - h)
        d = np.where(s.mask, s.Yi, 1e4)[:, :] ; up = np.roll(d, 1, 0); up[0] = d[0]; s.step = np.clip((up - d) * dy, 0, 99)  # depth jump to what lies behind: ridge lines
    def take(s, q): o = np.empty((s.h, s.w), np.float32); q = f32(q); C.take(p(q), q.shape[1], q.shape[0], s.w, s.h, p(s.Yi), p(o)); return o
    def noise(s, cells, octv=4, gain=.5, mode=0, seed=1, kz=1., ky=1.): return fbm(s.X, s.Y * ky, s.Z * kz, cells, octv, gain, mode, seed)
    def ridge(s, jump, px):
        """Lines of px pixels just below every ridge that stands clear of what is behind it."""
        m = np.where((s.step > jump) & s.mask, 1., 0).astype(np.float32); o = m.copy()
        for i in range(1, px): o[i:] = np.maximum(o[i:], m[:-i] * (1 - i / px))
        return o * s.mask


def mountain(v, rock, snow=None, line=0., band=.16, detail=1., seed=3, green=None, tree=0.):
    """Rock in three planes (light, half light, shade) with strata and cracks; snow lies on it as clean fields with a blue shade side."""
    n1 = v.noise(26, 4, .55, seed=seed); n2 = v.noise(110, 3, .5, seed=seed + 1, kz=.5); st = v.noise(20, 5, .6, seed=seed + 2, kz=5.) 
    L = v.form * .50 + v.fine * .62 + n2 * .09 * detail + n1 * .10 - np.clip(v.cast * 2.2, 0, .55)
    lit = aa(L, .50); half = aa(L, .27); deep = aa(-L, .02); hi = aa(L, .80)
    c = np.broadcast_to(rock[1], v.mask.shape + (3,)).copy(); c = lay(c, rock[0], deep); c = lay(c, rock[2], half); c = lay(c, rock[3], lit); c = lay(c, rock[4], hi * .8)
    c *= (1 + band * (aa(st, .10) - .5 * aa(-st, .12)) * .7)[..., None]; cr = v.noise(60, 4, .6, 1, seed + 5, kz=.45); c *= (1 - .20 * aa(cr, .62) * detail)[..., None]  # strata, then cracks that run down
    if green is not None:
        g = aa(-(v.Z - tree) * .16 - (v.slope - 1.0) * .9 + n1 * .8, 0.); G = np.broadcast_to(green[1], c.shape).copy(); G = lay(G, green[0], 1 - half); G = lay(G, green[2], lit); G *= (1 + .035 * aa(n2, .12) - .035 * aa(-n2, .14))[..., None]; c = lay(c, G, g)
    v.snow = np.zeros_like(L)
    if snow is not None:
        s = (v.Z - line) * .16 + n1 * .9 + v.hollow * .9 - np.clip(v.slope - 1.25, 0, 3) * .75 + n2 * .35; q = aa(s, 0.); v.snow = q; S = np.broadcast_to(snow[1], c.shape).copy(); S = lay(S, snow[0], 1 - half); S = lay(S, snow[2], lit); S = lay(S, snow[3], hi); S *= (1 - .018 * aa(n2, .14))[..., None]; c = lay(c, S, q)
        e = np.clip(aa(s, -.05) - q, 0, 1); c *= (1 - .16 * e)[..., None]
    v.L = L; v.lit = lit; return c


# ---------------------------------------------------------------- trees. A sprite holds tone, snow and cover
def _pack(tone, snow, alpha, size, k):
    q = np.stack([np.asarray(i, np.float32) / 255 for i in (tone, snow, alpha)], -1); h, w = q.shape[0] // k, q.shape[1] // k; a = q[..., 2:]; r = down(np.concatenate([q[..., :2] * a, a], -1), k); r[..., :2] /= np.maximum(r[..., 2:], 1e-3); return f32(r)


def spruce(size, seed, snow=0., slim=1.):
    """A spruce `size` px high: layered boughs with hanging tips, lit from the upper left."""
    k = 3; r = np.random.default_rng(seed); H = int(size * k); w = int(H * .54); T, S, A = (Image.new('L', (w, H)) for _ in range(3)); t, s, a = map(ImageDraw.Draw, (T, S, A)); cx = w / 2; n = int(np.clip(size / 11, 6, 15)); bend = r.uniform(-.01, .01) * H
    def poly(pt, tone, sn=0): t.polygon(pt, fill=int(tone * 255)); s.polygon(pt, fill=int(sn * 255)); a.polygon(pt, fill=255)
    poly([(cx - H * .013, H), (cx + H * .013, H), (cx, H * .3)], .16)
    for i in range(n):
        u = i / (n - 1); y = H * (.93 - .84 * u ** .92); half = H * .235 * slim * (1 - u) ** .80 * r.uniform(.86, 1.1) + H * .012; tall = H * (.17 - .09 * u); c = cx + bend * u; m = max(4, int(5 + half / (H * .022)))
        def fringe(l, rr, dy, amp):  # lower edge: tips hang down between notches, outer ends droop
            q = []
            for j in range(m * 2 + 1):
                e = j / (m * 2); X = c + mix(-half * l, half * rr, e); d = abs(X - c) / half; q.append((X, y + dy + d ** 1.5 * half * .34 + (amp if j % 2 else -amp * .9) * r.uniform(.5, 1.25)))
            return q
        amp = H * .013; top = (c, y - tall); poly([top] + fringe(1, 1, 0, amp), .10 + .05 * u); poly([top] + fringe(.95, .93, -H * .016, amp), .36 + .04 * u); f = fringe(.92, .30, -H * .024, amp); poly([top] + f, .64 + .08 * u)
        if snow:  # snow lies in separate cushions along the upper side of the boughs, dark needles stay in between
            for _ in range(int(2.6 * m * snow)):
                e = r.uniform(-1, 1) * r.uniform(.3, 1) - .08; X, Y = c + half * .92 * e, y - H * .022 + abs(e) ** 1.5 * half * .34 - r.random() ** 1.6 * tall * .62 * (1 - abs(e)); q = H * r.uniform(.014, .034) * (1.25 - .6 * u); g = q * (.55 if e < 0 else -.55); lo = [(X - q, Y + abs(g) * (.9 if e < 0 else -.1)), (X - q * .45, Y - q * .42), (X + q * .4, Y - q * .40), (X + q, Y + abs(g) * (.9 if e > 0 else -.1)), (X + q * .35, Y + q * .42), (X - q * .3, Y + q * .34)]; tone = 1. if e < .12 else .35; poly([(a_, b_ + q * .22) for a_, b_ in lo], .12, 1); poly(lo, tone, 1)
        else:
            for j in range(int(m * 1.2)): e = r.random() ** .8; X = c - half * .88 * e; Y = y - H * .03 + e ** 1.5 * half * .34 - r.random() * tall * .35 * (1 - e); q = H * .020 * r.uniform(.6, 1.2); poly([(X, Y), (X + q * .8, Y - q * .55), (X - q * .55, Y + q * .75)], .95)
    poly([(cx + bend - H * .006, H * .10), (cx + bend, H * .012), (cx + bend + H * .006, H * .10)], .5); return _pack(T, S, A, size, k)


def leafy(size, seed, wide=1.):
    """A broad tree: crowns built from leaf dabs, dark below, bright towards the light."""
    k = 3; r = np.random.default_rng(seed); H = int(size * k); w = int(H * 1.1 * wide); T, S, A = (Image.new('L', (w, H)) for _ in range(3)); t, a = ImageDraw.Draw(T), ImageDraw.Draw(A); cx = w / 2
    def poly(pt, tone): t.polygon(pt, fill=int(np.clip(tone, 0, 1) * 255)); a.polygon(pt, fill=255)
    poly([(cx - H * .035, H), (cx + H * .035, H), (cx + H * .015, H * .45), (cx - H * .015, H * .45)], .10); cs = [(cx, H * .30, H * .24)] + [(cx + math.cos(q) * w * .27 * r.uniform(.7, 1.1), H * .46 + math.sin(q) * H * .17, H * r.uniform(.15, .21)) for q in np.linspace(0, 6.28, 8)[:-1]]; cs.sort(key=lambda c: c[1] * .6 - c[0] * .25, reverse=False)
    for X, Y, R in cs:
        q = [(X + math.cos(e) * R * r.uniform(.86, 1.02), Y + math.sin(e) * R * .88 * r.uniform(.86, 1.02)) for e in np.linspace(0, 6.28, 26)]; poly(q, .12); d = R * .17
        for lev, (sh, tone, cnt) in enumerate(((0., .14, 46), (.10, .36, 60), (.26, .62, 46), (.40, .92, 22))):
            for _ in range(cnt):
                e = r.uniform(0, 6.28); g = math.sqrt(r.random()) * R * (1.02 - sh * 1.15); x, y = X - sh * R * .62 + math.cos(e) * g, Y - sh * R * .8 + math.sin(e) * g * .86; o = r.uniform(0, 6.28); z = d * r.uniform(.6, 1.15) * (1 - .3 * (lev == 3)); poly([(x + math.cos(o + b) * z * m, y + math.sin(o + b) * z * m) for b, m in ((0, 1), (1.1, .55), (2.4, .62), (3.4, .9), (4.5, .5))], tone + r.uniform(-.05, .05))
    return _pack(T, S, A, size, k)


def forest(im, v, dens, n, size, sprites, pals, rng, far=.0, sink=.06, jitter=.45):
    """Plants n trees on the visible ground by a density map, far ones first. im is RGBA at final size, v is drawn twice as large."""
    d = np.clip(dens, 0, None) * v.mask; d = d[1::2, 1::2]; c = np.cumsum(d.ravel().astype(np.float64)); i = np.unique(np.searchsorted(c, rng.uniform(0, c[-1], n))); j, i = np.unravel_index(np.minimum(i, d.size - 1), d.shape); dep = v.Y[1::2, 1::2][j, i]; o = np.argsort(-dep); sizes = np.array(sorted(sprites)); 
    for a in o:
        z = size * rng.uniform(1 - jitter, 1 + jitter * .6) * (1 - far * (dep[a] + 20) / 100); q = sizes[np.argmin(np.abs(sizes - z))]; sp = sprites[q][rng.integers(len(sprites[q]))]; h, w = sp.shape[:2]; C.stamp(p(im), im.shape[1], im.shape[0], p(sp), w, h, int(i[a] - w // 2), int(j[a] - h * (1 - sink)), p(pals[rng.integers(len(pals))]), F(0))
def row(im, sprites, x0, x1, y, step, pals, rng, dip=0.):
    """A loose row of trees along the foot of something, between two shares of the width."""
    n = max(2, int((x1 - x0) * im.shape[1] / step)); at = [(x0 + (i + rng.uniform(.1, .9)) / n * (x1 - x0), rng.uniform(-.5, .5)) for i in range(n)]
    for x, j in sorted(at, key=lambda q: q[1]): k = sorted(sprites)[rng.integers(len(sprites))]; stamp(im, sprites[k][rng.integers(len(sprites[k]))], x * im.shape[1], y + j * step * .8 + dip * (2 * (x - x0) / (x1 - x0) - 1) ** 2, pals[rng.integers(len(pals))])
def stamp(im, sp, x, y, pl): h, w = sp.shape[:2]; C.stamp(p(im), im.shape[1], im.shape[0], p(sp), w, h, int(x - w // 2), int(y - h), p(pl), F(0))
def stand(fn, sizes, n, seed, **k): return {z: [fn(z, seed + i * 7 + z, **k) for i in range(n)] for z in sizes}


# ---------------------------------------------------------------- clouds and sky
def cloud(c, cx, cy, w, h, cols, seed, lobes=7, peak=.5, flat=.16, sun=(-.62, -.62)):
    """A heaped cloud on a level base, w x h px: balls on balls, painted in four tones with a clean lit rim. cols: shade, half, light, rim."""
    r = np.random.default_rng(seed); m = int(h * .25); X0, Y0 = int(cx - w / 2 - m), int(cy - h - m); B, A = int(h + 2 * m), int(w + 2 * m); base = B - m; S = []
    for i in range(lobes):
        u = (i + .5 + r.uniform(-.25, .25)) / lobes; e = math.exp(-((u - peak) / .23) ** 2); top = h * (.20 + .74 * e) * r.uniform(.86, 1.05); R = h * (.13 + .13 * e) * r.uniform(.85, 1.15); x = m + w * (.07 + .86 * u); y = base - R * .55; S.append((x, y, 0, R, 0))
        while y - R > base - top: q = R * r.uniform(.78, .95); y -= R * .62; x += r.uniform(-.55, .55) * R; R = q; S.append((x, y, r.uniform(-.2, .3) * R, R, 0))
    big = list(S); lev = S
    for lv, (q, n) in enumerate(((.62, 7), (.40, 9))):
        N = []
        for x, y, z, R, _ in lev:
            for _ in range(n):
                e = r.uniform(math.pi * .92, math.pi * 2.08) if r.random() < .8 else r.uniform(0, 6.28); g = r.uniform(.35, 1.0); N.append((x + math.cos(e) * R * g, y + math.sin(e) * R * g, z + R * math.sqrt(max(0, 1 - g * g)) * .9, R * q * r.uniform(.6, 1.2), lv + 1))
        S = S + N; lev = [a for a in N if a[3] > h * .05]
    X, Y = np.meshgrid(np.arange(A), np.arange(B)); nz = f32(fbm(X * 40. / h, Y * 40. / h, seed * 3., 26, 4, .5, 0, seed)) * 1.5; s4 = f32([a[:4] for a in S]); zb = np.full((B, A), -1e9, np.float32); nx, ny, idm = (np.zeros((B, A), np.float32) for _ in range(3)); C.balls(p(s4), len(S), p(nz), A, B, p(zb), p(nx), p(ny), p(idm))
    # the smallest balls only shape the rim; light is painted on the larger ones, so each billow keeps one clear lit side
    m_ = zb > -1e8; z2 = np.full((B, A), -1e9, np.float32); s2 = f32([(x, y, z, R * 1.04) for x, y, z, R, l in S if l < 2]); C.balls(p(s2), len(s2), p(nz * .6), A, B, p(z2), p(nx), p(ny), p(idm)); zb = np.where(z2 > -1e8, z2, zb)
    zf = np.where(m_, zb, 0); wt = box(m_.astype(np.float32), int(h * .075) + 1, False); sm = box(zf, int(h * .075) + 1, False) / np.maximum(wt, .05); gy, gx = np.gradient(sm); fx, fy = -gx, -gy; k = 1 / np.sqrt(1 + fx * fx + fy * fy); fx *= k; fy *= k
    L = (nx * sun[0] + ny * sun[1] + .75 * np.sqrt(np.clip(1 - nx * nx - ny * ny, 0, 1))) * .62 + (fx * sun[0] + fy * sun[1]) * .46 - .16 + nz * .08; up = (base - Y) / h; L = L + (up - .30) * .62; L = box(L, max(1, int(h * .009)), False)
    q = np.broadcast_to(cols[1], (B, A, 3)).copy(); q = lay(q, cols[0], aa(-L, .10)); q = lay(q, mix(cols[1], cols[2], .55), aa(L, .16)); q = lay(q, cols[2], aa(L, .38)); q = lay(q, cols[3], aa(L, .66))
    q = lay(q, cols[0], np.clip(1 - up / .16, 0, 1) * .55); fl = nz * h * .010 + 0 * X; cover = m_ * np.clip(base - h * .02 + (fl * 2.2 + h * .03 * fbm(X * 7. / h, 0 * Y, seed * 5., 20, 3, .5, 0, seed)) - Y + .5, 0, 1); i0, j0, i1, j1 = max(0, X0), max(0, Y0), min(c.shape[1], X0 + A), min(c.shape[0], Y0 + B)
    if i1 > i0 and j1 > j0: c[j0:j1, i0:i1] = lay(c[j0:j1, i0:i1], q[j0 - Y0:j1 - Y0, i0 - X0:i1 - X0], cover[j0 - Y0:j1 - Y0, i0 - X0:i1 - X0])


def streaks(c, y0, y1, col, amount, seed, tilt=-.12, thr=.18):
    """High feather clouds: a few long brush strokes with a clean upper edge."""
    h, w = c.shape[:2]; x, y = np.meshgrid(np.arange(w) / h, np.arange(h) / h); n = fbm(x * 26 + y * 20, (y - tilt * x) * 170, seed, 10, 6, .55, 0, seed); g = fbm(x * 26, y * 60, 9., 7, 4, .5, 0, seed + 4); k = np.clip((n + g * .9 - thr) * 3.2, 0, 1) * ss(y0, y0 + .08, y) * ss(y1, y1 - .12, y); c[:] = lay(c, col, k * amount)
def ramp(h, w, stops):
    y = np.linspace(0, 1, h, dtype=np.float32); c = np.stack([np.interp(y, [s[0] for s in stops], [hexc(s[1])[i] for s in stops]) for i in range(3)], -1); return np.repeat(c[:, None], w, 1).astype(np.float32)


# ---------------------------------------------------------------- finish
def crisp(a, amount=.5):
    """Local contrast at one pixel, only on colour that is covered."""
    c = a[..., :3]; al = a[..., 3:] if a.shape[-1] == 4 else np.ones_like(c[..., :1]); w = np.maximum(box(al[..., 0], 1), 1e-3); b = np.stack([box(c[..., i] * al[..., 0], 1) / w for i in range(3)], -1); q = np.clip(c + np.clip(c - b, -.10, .10) * amount * (al > .98), 0, 1); return np.concatenate([q, al], -1) if a.shape[-1] == 4 else q
def landmark(path, exposure, tint=(1, 1, 1), keep=None, planes=7, part=None, air=None, foot=0.):
    """A rendered building as a drawn one: tones gathered into planes, edges and joints made firm, a contour in its own dark colour. Returns RGBA at final size."""
    from pack_04 import film, sat, passes
    if not os.path.exists(path):  # no close render: take that part of the full layer render, twice as large
        z = np.load(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(path))), '..', os.path.basename(path))); h, w = z['p'].shape[:2]; a, b, t, u = part; q = np.s_[int(t * h):int(u * h), int(a * w):int(b * w)]; path = os.path.join(tempfile.gettempdir(), 'part-04.npz'); np.savez(path, c=z['c'][q], p=z['p'][q]); wd = 2 * z['c'][q].shape[1]
    else: wd = np.load(path)['c'].shape[1]
    r, a, P = passes(path, wd); q = film(sat(r * np.array(tint), 1.25), exposure).astype(np.float32); m = a[..., 0]
    if keep is not None: m = m * keep(P[..., 0], P[..., 1], P[..., 2])
    if foot: h, w = m.shape; x = np.arange(w) / h; e = h * (1 - foot * (.35 + .30 * np.sin(x * 7) + .16 * np.sin(x * 17 + 2) + .06 * np.sin(x * 41)) - .5 * foot * (2 * np.arange(w) / w - 1) ** 4); m = m * np.clip(e - np.arange(h)[:, None] + .5, 0, 1)  # an uneven lower edge that sits in the ground
    g = q.mean(-1); b = box(g, 2, False); t = np.round(b * planes) / planes; g2 = b * .45 + t * .55 + (g - b) * 1.5; q = q * np.clip(g2 / np.maximum(g, .02), .4, 1.9)[..., None]
    e = np.clip(m - np.minimum.reduce([np.roll(m, i, x) for i in (2, -2) for x in (0, 1)]), 0, 1); q = q * (1 - .55 * e[..., None]); q = q if air is None else lay(q, hexc(air[0]), np.full(m.shape, air[1], np.float32)); o = np.concatenate([np.clip(q, 0, 1) * m[..., None], m[..., None]], -1); n = (round(o.shape[1] * .75), round(o.shape[0] * .75)); o = np.stack([np.asarray(Image.fromarray(o[..., i].astype(np.float32)).resize(n, Image.LANCZOS)) for i in range(4)], -1); o = np.clip(o, 0, 1); o[..., :3] /= np.maximum(o[..., 3:], 1e-3); return f32(crisp(np.clip(o, 0, 1), .7))
def paste(im, o, x, y):
    h, w = o.shape[:2]; xs = (np.arange(w) + int(x)) % im.shape[1]; y = int(y); j0 = max(0, -y); j1 = min(h, im.shape[0] - y); d = im[y + j0:y + j1][:, xs]; o = o[j0:j1]; a = o[..., 3:]; na = a + d[..., 3:] * (1 - a); im[np.arange(y + j0, y + j1)[:, None], xs[None]] = np.concatenate([(o[..., :3] * a + d[..., :3] * d[..., 3:] * (1 - a)) / np.maximum(na, 1e-3), na], -1)
def close(im, col, v):
    """The land ends before the picture does; below it one calm colour, so no gap opens when the camera climbs."""
    h, w = im.shape[:2]; a = im[..., 3] > .98; f = (v.Yi[::2, ::2] <= .02) & v.mask[::2, ::2]; f = f[:h, :w]; first = np.where(f.any(0), np.argmax(f, 0), h).astype(np.float32); first = box(np.repeat(first[None], 3, 0), 20)[1]; y = np.arange(h)[:, None]; k = np.clip((y - first + h * .07) / (h * .07), 0, 1); im[..., :3] = lay(im[..., :3], hexc(col), k); im[..., 3] = np.where(k > .5, 1, im[..., 3]); return im


def grass(im, n, size, pl, rng, xs, base):
    """Blades of grass at final size, right in front of the viewer, sharp and dark."""
    k = 2; T = Image.new('RGBA', (im.shape[1] * k, im.shape[0] * k)); d = ImageDraw.Draw(T); w, h = T.size
    for _ in range(n):
        x = xs(rng) * w; z = size * k * rng.uniform(.5, 1.1); b = rng.uniform(-.55, .55) * z; q = max(1.5, z * .022); y = h * base(x / w) + rng.uniform(0, .1) * h; pt = [(x + b * t * t, y - z * (t - .2 * t * t)) for t in np.linspace(0, 1, 9)]; col = tuple(int(c * 255) for c in pl[rng.integers(len(pl))]) + (255,)
        for o in (-w, 0, w): d.polygon([(X - q * (1 - i / 8) + o, Y) for i, (X, Y) in enumerate(pt)] + [(X + q * (1 - i / 8) + o, Y) for i, (X, Y) in reversed(list(enumerate(pt)))], fill=col)
    o = np.asarray(T.resize((im.shape[1], im.shape[0]), Image.LANCZOS), np.float32) / 255; paste(im, f32(o), 0, 0)


def aurora(c, curtains):
    """Folded curtains of light: a clean lower hem, fine upright folds that thin out upwards, green below, violet above."""
    h, w = c.shape[:2]; x = np.arange(w, dtype=np.float32) / h; y = (np.arange(h, dtype=np.float32) / h)[:, None]; n = lambda f, s, o=3: fbm(x * 30, 0, s * 3.3, f, o, .5, 0, s)
    for x0, x1, y0, y1, amp, L, power, seed in curtains:
        u = (x - x0) / (x1 - x0); hem = y0 + (y1 - y0) * u + amp * (n(5, seed) * 1.6 + .35 * n(15, seed + 1)); ln = L * (1 + .9 * n(12, seed + 2)); fold = np.clip(.55 + .75 * n(34, seed + 3) + .55 * n(130, seed + 4, 2), .10, 1.25) * np.clip(np.minimum(u, 1 - u) * 5, 0, 1); v = (hem - y) / np.maximum(ln, .02); body = np.clip(v * h * L / 5 + .5, 0, 1) * np.exp(-np.maximum(v, 0) * 2.1) * np.clip(1.35 - v * .5, 0, 1); e = (body * fold * power)[..., None]; hemline = (np.exp(-((v - .02) / .025) ** 2) * fold * power * .22)[..., None]
        col = mix(np.array([.16, .92, .62]), np.array([.40, .30, .92]), np.clip(v * .75, 0, 1)[..., None]); c[:] = np.clip(c + (1 - c) * (e * col * .62 + hemline * np.array([.7, 1., .85])), 0, 1)


def store(path, a, webp=None, q=88):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)); im.save(path)
    if webp: im.save(webp, quality=q, method=6, alpha_quality=95, exact=False); print(os.path.basename(webp), im.size, os.path.getsize(webp) // 1024, 'KB', flush=True)
