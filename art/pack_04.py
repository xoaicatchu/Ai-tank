"""Scenery engine of the valley and the ice map: noise, river erosion, voxel clouds (small C core built on the fly), then
Cycles helpers, haze, grading and packing. Used by scene_valley.py and scene_ice.py.
Usage: python pack_04.py RAW_DIR DEST  (turns the graded PNGs into webp)   |   python pack_04.py view RAW_DIR MAP OUT.png  (composite as in the game)"""
import sys, os, math, ctypes, hashlib, subprocess, tempfile
import numpy as np
from PIL import Image

W = 102.4  # world units per tile; one unit = 20 px in a layer picture
C_SRC = r'''
#include <math.h>
#include <stdlib.h>
#include <string.h>
typedef unsigned int u32; typedef float f32;
static inline u32 H(int x,int y,int z,u32 s){u32 h=(u32)x*374761393u+(u32)y*668265263u+(u32)z*2147483647u*3u+s*1274126177u;h=(h^(h>>13))*1274126177u;h^=h>>16;h*=2246822519u;return h^(h>>13);}
static inline int wrap(int a,int n){a%=n;return a<0?a+n:a;}
static inline f32 gr(u32 h,f32 x,f32 y,f32 z){h&=15;f32 u=h<8?x:y,v=h<4?y:(h==12||h==14?x:z);return ((h&1)?-u:u)+((h&2)?-v:v);}
static inline f32 fade(f32 t){return t*t*t*(t*(t*6-15)+10);}
/* gradient noise that repeats every n cells in x, about -1..1 */
static f32 pn(f32 x,f32 y,f32 z,int n,u32 s){int X=(int)floorf(x),Y=(int)floorf(y),Z=(int)floorf(z);x-=X;y-=Y;z-=Z;int a=wrap(X,n),b=wrap(X+1,n);f32 u=fade(x),v=fade(y),w=fade(z);
#define L(a,b,t) ((a)+((b)-(a))*(t))
 return L(L(L(gr(H(a,Y,Z,s),x,y,z),gr(H(b,Y,Z,s),x-1,y,z),u),L(gr(H(a,Y+1,Z,s),x,y-1,z),gr(H(b,Y+1,Z,s),x-1,y-1,z),u),v),L(L(gr(H(a,Y,Z+1,s),x,y,z-1),gr(H(b,Y,Z+1,s),x-1,y,z-1),u),L(gr(H(a,Y+1,Z+1,s),x,y-1,z-1),gr(H(b,Y+1,Z+1,s),x-1,y-1,z-1),u),v),w);}
void fbm(int n,const f32*X,const f32*Y,const f32*Z,f32 per,int cells,int oct,f32 gain,int mode,u32 seed,f32*out){
 #pragma omp parallel for schedule(static,4096)
 for(int i=0;i<n;i++){f32 a=1,t=0,s=0,w=1;int c=cells;for(int o=0;o<oct;o++){f32 k=c/per;f32 v=pn(X[i]*k,Y[i]*k+o*17.3f,Z[i]*k+o*5.1f,c,seed+o*101);
  if(mode==1){v=1-fabsf(v)*1.6f;if(v<0)v=0;v*=v;s+=a*v*w;w=v*1.9f;if(w>1)w=1;}else if(mode==2)s+=a*(fabsf(v)*2-.5f);else s+=a*v;t+=a;a*=gain;c*=2;}out[i]=s/t;}}
void worley(int n,const f32*X,const f32*Y,const f32*Z,f32 per,int cells,u32 seed,f32*F1,f32*F2){
 #pragma omp parallel for schedule(static,4096)
 for(int i=0;i<n;i++){f32 k=cells/per,x=X[i]*k,y=Y[i]*k,z=Z[i]*k;int a=floorf(x),b=floorf(y),c=floorf(z);f32 p=9,q=9;for(int d=-1;d<2;d++)for(int e=-1;e<2;e++)for(int f=-1;f<2;f++){u32 h=H(wrap(a+d,cells),b+e,c+f,seed);f32 dx=a+d+(h&1023)/1023.f-x,dy=b+e+((h>>10)&1023)/1023.f-y,dz=c+f+((h>>20)&1023)/1023.f-z,r=dx*dx+dy*dy+dz*dz;if(r<p){q=p;p=r;}else if(r<q)q=r;}F1[i]=sqrtf(p);F2[i]=sqrtf(q);}}
/* rivers cut valleys (stream power law, implicit), slopes above the talus angle slide. Row 0 is the outlet, x wraps. */
typedef struct{f32 h;int i;}N;
static void push(N*q,int*n,N v){int i=(*n)++;while(i){int p=(i-1)/2;if(q[p].h<=v.h)break;q[i]=q[p];i=p;}q[i]=v;}
static N pop(N*q,int*n){N r=q[0],v=q[--(*n)];int i=0;for(;;){int c=2*i+1;if(c>=*n)break;if(c+1<*n&&q[c+1].h<q[c].h)c++;if(q[c].h>=v.h)break;q[i]=q[c];i=c;}q[i]=v;return r;}
void erode(f32*h,const f32*U,const f32*K,const f32*T,f32*A,int nx,int ny,f32 dx,f32 dy,f32 dt,f32 m,f32 D,int it,f32 band,f32 hard){
 int n=nx*ny;N*q=malloc(sizeof(N)*n);int*ord=malloc(4*n),*rec=malloc(4*n);f32*f=malloc(4*n),*t=malloc(4*n);char*seen=malloc(n);f32 dg=sqrtf(dx*dx+dy*dy);
 for(int k=0;k<it;k++){memset(seen,0,n);int qn=0,on=0;for(int x=0;x<nx;x++){seen[x]=1;f[x]=h[x];push(q,&qn,(N){h[x],x});}
  while(qn){N c=pop(q,&qn);int i=c.i,x=i%nx,y=i/nx;ord[on++]=i;for(int b=-1;b<2;b++)for(int a=-1;a<2;a++){if(!a&&!b)continue;int Y=y+b;if(Y<0||Y>=ny)continue;int j=Y*nx+wrap(x+a,nx);if(seen[j])continue;seen[j]=1;f[j]=h[j]>c.h+1e-5f?h[j]:c.h+1e-5f;push(q,&qn,(N){f[j],j});}}
  for(int i=0;i<n;i++){A[i]=dx*dy;int x=i%nx,y=i/nx;f32 best=0;rec[i]=i;if(y)for(int b=-1;b<2;b++)for(int a=-1;a<2;a++){int Y=y+b;if((!a&&!b)||Y<0||Y>=ny)continue;int j=Y*nx+wrap(x+a,nx);f32 s=(f[i]-f[j])/(a&&b?dg:a?dx:dy);if(s>best){best=s;rec[i]=j;}}}
  for(int o=n-1;o>=0;o--){int i=ord[o];if(rec[i]!=i)A[rec[i]]+=A[i];}
  for(int o=0;o<n;o++){int i=ord[o],r=rec[i];if(r==i)continue;int ddx=abs(i%nx-r%nx);if(ddx>1)ddx=1;int ddy=abs(i/nx-r/nx);f32 L=ddx&&ddy?dg:ddx?dx:dy;f32 kk=K[i];if(band>0){f32 s=sinf(h[i]*band+T[i]*2.f);kk*=1+hard*s;}
   f32 F=kk*dt*powf(A[i],m)/L;h[i]=(h[i]+U[i]*dt+F*h[r])/(1+F);f32 mx=h[r]+T[i]*L;if(h[i]>mx)h[i]=mx;}
  if(D>0){memcpy(t,h,4*n);for(int y=1;y<ny-1;y++)for(int x=0;x<nx;x++){int i=y*nx+x;h[i]+=D*(t[y*nx+wrap(x+1,nx)]+t[y*nx+wrap(x-1,nx)]+t[i+nx]+t[i-nx]-4*t[i]);}}}
 free(q);free(ord);free(rec);free(f);free(t);free(seen);}
/* single water drops: rills on the flanks, soft fans at the foot */
void rain(f32*h,int nx,int ny,f32 cell,int drops,int life,f32 cap,f32 ero,f32 dep,u32 seed){
 for(int d=0;d<drops;d++){u32 a=H(d,1,2,seed),b=H(d,3,4,seed);f32 x=(a%100000)/100000.f*nx,y=2+(b%100000)/100000.f*(ny-5),dx=0,dy=0,v=1,w=1,s=0;
  for(int l=0;l<life;l++){int X=floorf(x),Y=y;if(Y<1||Y>=ny-3)break;f32 u=x-X,q=y-Y;int x0=wrap(X,nx),x1=wrap(X+1,nx);f32*A=h+Y*nx+x0,*B=h+Y*nx+x1,*C=A+nx,*D=B+nx;f32 gx=(*B-*A)*(1-q)+(*D-*C)*q,gy=(*C-*A)*(1-u)+(*D-*B)*u,h0=(*A*(1-u)+*B*u)*(1-q)+(*C*(1-u)+*D*u)*q;
   dx=dx*.12f-gx*.88f;dy=dy*.12f-gy*.88f;f32 L=sqrtf(dx*dx+dy*dy);if(L<1e-7f)break;dx/=L;dy/=L;f32 nxp=x+dx,nyp=y+dy;if(nyp<1||nyp>=ny-3)break;int X2=floorf(nxp),Y2=nyp;f32 u2=nxp-X2,q2=nyp-Y2;f32*P=h+Y2*nx,h1=(P[wrap(X2,nx)]*(1-u2)+P[wrap(X2+1,nx)]*u2)*(1-q2)+(P[nx+wrap(X2,nx)]*(1-u2)+P[nx+wrap(X2+1,nx)]*u2)*q2;
   f32 dh=(h1-h0)/cell,c=fmaxf(-dh,.02f)*v*w*cap;
   if(s>c||dh>0){f32 e=(dh>0?fminf(dh,s):(s-c)*dep);s-=e;e*=cell;*A+=e*(1-u)*(1-q);*B+=e*u*(1-q);*C+=e*(1-u)*q;*D+=e*u*q;}
   else{f32 e=fminf((c-s)*ero,-dh);s+=e;e*=cell;for(int j=-1;j<3;j++)for(int i=-1;i<3;i++){f32 r=(i-u)*(i-u)+(j-q)*(j-q),g=fmaxf(0,1-r/3.6f)*.19f;h[wrap(Y+j,ny)*nx+wrap(X+i,nx)]-=e*g;}}
   v=sqrtf(fmaxf(0,v*v*.96f-dh*2.f));w*=.985f;x=nxp;y=nyp;}}}
/* cumulus: puffs rasterised in a grid, light through a shadow grid, rays with worley detail at the edge */
void puffs(f32*g,int nx,int ny,int nz,const f32*s,int n){for(int k=0;k<n;k++){f32 x=s[4*k],y=s[4*k+1],z=s[4*k+2],r=s[4*k+3];int a=fmaxf(0,x-r-1),b=fminf(nx-1,x+r+1),c=fmaxf(0,y-r-1),d=fminf(ny-1,y+r+1),e=fmaxf(0,z-r-1),f=fminf(nz-1,z+r+1);for(int K=e;K<=f;K++)for(int J=c;J<=d;J++)for(int I=a;I<=b;I++){f32 q=1-sqrtf((I-x)*(I-x)+(J-y)*(J-y)+(K-z)*(K-z))/r;q*=r/6;if(q>1)q=1;f32*p=g+(K*ny+J)*nx+I;if(q>*p)*p=q;}}}
static inline f32 tri(const f32*g,int nx,int ny,int nz,f32 x,f32 y,f32 z){if(x<0||y<0||z<0||x>=nx-1||y>=ny-1||z>=nz-1)return 0;int X=x,Y=y,Z=z;f32 u=x-X,v=y-Y,w=z-Z;const f32*p=g+(Z*ny+Y)*nx+X;int a=nx,b=nx*ny;return L(L(L(p[0],p[1],u),L(p[a],p[a+1],u),v),L(L(p[b],p[b+1],u),L(p[a+b],p[a+b+1],u),v),w);}
/* image plane is x (right), y (up); rays run along +z with a slight upward tilt. out: light, sky light, alpha */
void cloud(const f32*g,int nx,int ny,int nz,int w,int h,f32 tilt,const f32*sun,f32 dens,f32 edge,f32 nf,u32 seed,f32*out){
 f32*S=calloc(nx*ny*nz,4),*V=calloc(nx*ny*nz,4);
 #pragma omp parallel for schedule(dynamic,2)
 for(int K=0;K<nz;K++)for(int J=0;J<ny;J++)for(int I=0;I<nx;I++){f32 a=0,b=0;for(int s=1;s<60;s++){f32 q=s*1.6f;f32 X=I+sun[0]*q,Y=J+sun[1]*q,Z=K+sun[2]*q;if(X<0||Y<0||Z<0||X>=nx||Y>=ny||Z>=nz)break;a+=fmaxf(0,tri(g,nx,ny,nz,X,Y,Z))*1.6f;}for(int s=1;s<16;s++){b+=fmaxf(0,tri(g,nx,ny,nz,I,J+s*2.5f,K-s*.8f))*2.5f;}S[(K*ny+J)*nx+I]=a*dens;V[(K*ny+J)*nx+I]=b*dens;}
 #pragma omp parallel for schedule(dynamic,4)
 for(int j=0;j<h;j++)for(int i=0;i<w;i++){f32 T=1,Lt=0,Sk=0;f32 X=(i+.5f)/w*nx,Y0=(1-(j+.5f)/h)*ny;f32 jit=(H(i,j,0,seed)&255)/255.f*.5f;for(f32 Z=jit;Z<nz&&T>.01f;Z+=.5f){f32 Y=Y0+(Z-nz*.5f)*tilt;f32 d=tri(g,nx,ny,nz,X,Y,Z);if(d<=0)continue;
   if(d<1){f32 a=0,am=1,t=0;f32 F=nf;for(int o=0;o<4;o++){f32 v=pn(X*F+o*3,Y*F,Z*F,4096,seed+o);a+=am*(fabsf(v)*2.1f);t+=am;am*=.55f;F*=2.1f;}a/=t;d-=edge*(1-a)*(1-d*.75f);if(d<=0)continue;}
   f32 od=fminf(d*2.2f,1)*dens*.5f,tr=expf(-od);f32 s=tri(S,nx,ny,nz,X,Y,Z),v=tri(V,nx,ny,nz,X,Y,Z);f32 b=expf(-s)*.62f+expf(-s*.28f)*.30f+expf(-s*.07f)*.12f;b*=.55f+.45f*(1-expf(-d*3.5f-s*.6f));f32 k=.35f+.65f*expf(-v*.22f);Lt+=T*(1-tr)*b;Sk+=T*(1-tr)*k;T*=tr;}
  f32*o=out+(j*w+i)*3;o[0]=Lt;o[1]=Sk;o[2]=1-T;}
 free(S);free(V);}
'''


def core():
    so = os.path.join(tempfile.gettempdir(), 'scn-' + hashlib.md5(C_SRC.encode()).hexdigest()[:10] + '.so')
    if not os.path.exists(so): open(so[:-3] + '.c', 'w').write(C_SRC); subprocess.check_call(['cc', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-shared', '-fPIC', '-o', so, so[:-3] + '.c', '-lm'])
    return ctypes.CDLL(so)
C = core(); F = ctypes.c_float; I = ctypes.c_int
def p(a): return a.ctypes.data_as(ctypes.POINTER(F))
def flat(*a): b = np.broadcast_arrays(*a); return b[0].shape, [np.ascontiguousarray(q, np.float32).ravel() for q in b]
def fbm(X, Y, Z, cells, octv=6, gain=.5, mode=0, seed=1):
    """mode 0 plain (-1..1), 1 ridged multifractal (0..1), 2 billow. Repeats every W in x."""
    s, (x, y, z) = flat(X, Y, Z); o = np.empty(x.size, np.float32); C.fbm(x.size, p(x), p(y), p(z), F(W), cells, octv, F(gain), mode, seed, p(o)); return o.reshape(s)
def worley(X, Y, Z, cells, seed=1):
    s, (x, y, z) = flat(X, Y, Z); a = np.empty(x.size, np.float32); b = a.copy(); C.worley(x.size, p(x), p(y), p(z), F(W), cells, seed, p(a), p(b)); return a.reshape(s), b.reshape(s)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def wrapx(d): return (d + W / 2) % W - W / 2


def resize(h, nx, ny):
    """Bilinear, wraps in x."""
    a, b = h.shape; u = np.arange(nx) * b / nx; v = np.arange(ny) * (a - 1) / (ny - 1); i = u.astype(int); j = np.minimum(v.astype(int), a - 2); fu = (u - i)[None]; fv = (v - j)[:, None]; q = h[j]; r = h[j + 1]
    return ((q[:, i % b] * (1 - fu) + q[:, (i + 1) % b] * fu) * (1 - fv) + (r[:, i % b] * (1 - fu) + r[:, (i + 1) % b] * fu) * fv).astype(np.float32)


def mountains(uplift, depth, near, seed, res=(1280, 900), steps=(160, 40, 12), k=.09, talus=1.5, band=0., hard=.6, soft=.02, rough=1.0, drops=260000):
    """A mountain range grown from uplift(X, Y) and cut by rivers. Returns x, y, height, drainage area."""
    nx, ny = res; h = None
    for lv, it in zip((4, 2, 1), steps):
        a, b = nx // lv, ny // lv; x = np.arange(a) * W / a - W / 2; y = near + np.arange(b) * depth / (b - 1); X, Y = np.meshgrid(x, y)
        U = np.ascontiguousarray(np.clip(uplift(X, Y), 0.01, None), np.float32); n = fbm(X, Y, 0, 10, 6, .55, 0, seed)
        h = (U * .3 + n * .8 + 1).astype(np.float32) if h is None else resize(h, a, b) + fbm(X, Y, 0, 60, 4, .5, 0, seed + 5) * .12 * rough
        h[0] = 0; h = np.ascontiguousarray(h, np.float32)
        K = np.ascontiguousarray(k * (1 + .5 * fbm(X, Y, 0, 7, 3, .5, 0, seed + 9)), np.float32); T = np.ascontiguousarray(talus * (1 + .55 * fbm(X, Y, 0, 16, 5, .6, 0, seed + 3)), np.float32); A = np.zeros_like(h)
        C.erode(p(h), p(U), p(K), p(T), p(A), a, b, F(W / a), F(depth / (b - 1)), F(1), F(.45), F(soft), it, F(band), F(hard))
    if drops: C.rain(p(h), nx, ny, F(W / nx), drops, 45, F(1.6), F(.10), F(.25), seed)
    return x, y, h, A


# ---------------------------------------------------------------- Cycles
def slope_of(h, x, y): gy, gx = np.gradient(h, y[1] - y[0], x[1] - x[0]); return np.hypot(gx, gy), gx, gy
def blur(a, n):
    """Cheap wrap-around blur used for curvature and occlusion."""
    k = np.exp(-np.linspace(-2, 2, 2 * n + 1) ** 2); k /= k.sum(); a = sum(w * np.roll(a, i - n, 1) for i, w in enumerate(k)); q = np.pad(a, ((n, n), (0, 0)), 'edge'); return sum(w * q[i:i + a.shape[0]] for i, w in enumerate(k)).astype(np.float32)


def land(name, x, y, h, col, mat, crag=0., cells=24, seed=5, copies=(-1, 0, 1), glow=None):
    """Height field as a mesh with a colour per vertex; steep faces are pushed about in 3D so they read as rock, not as cloth."""
    import bpy
    x = np.append(x, x[0] + W); h = np.concatenate([h, h[:, :1]], 1); col = np.concatenate([col, col[:, :1]], 1); X, Y = np.meshgrid(x, y); P = np.stack([X, Y, h], -1).astype(np.float32)
    s, gx, gy = slope_of(h, x, y)
    if crag:
        n = fbm(X, Y, h * 1.1, cells, 6, .56, 1, seed) - .42 + .5 * (fbm(X, Y, h * 3.2, cells // 2, 4, .5, 0, seed + 3)); k = ss(.55, 1.4, s) * crag * n; inv = 1 / np.sqrt(1 + s * s); P[..., 0] -= gx * inv * k; P[..., 1] -= gy * inv * k; P[..., 2] += inv * k; P[:, -1] = P[:, 0] + [W, 0, 0]
    ny, nx = h.shape; i = np.arange(ny * nx).reshape(ny, nx); f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); me = bpy.data.meshes.new(name)
    me.vertices.add(ny * nx); me.vertices.foreach_set('co', P.ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel().astype(np.int32)); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 4, dtype=np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); me.update(calc_edges=True); me.materials.append(mat)
    c = np.concatenate([np.clip(col, 0, 1), np.ones((ny, nx, 1))], -1).astype(np.float32) if col.shape[-1] == 3 else col.astype(np.float32)
    me.attributes.new('col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', c.ravel())
    if glow is not None: me.attributes.new('glow', 'FLOAT', 'POINT').data.foreach_set('value', np.concatenate([glow, glow[:, :1]], 1).astype(np.float32).ravel())
    for c in copies: o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.location.x = c * W
    return P


def ground_mat(name='ground', bump=.5, scale=3.0, glow=None):
    """Colour from the vertices; alpha channel of it = gloss (water, ice)."""
    from kit import new_mat, finish
    m, k = new_mat(name); a = k('ShaderNodeAttribute', attribute_name='col'); P = (k('ShaderNodeNewGeometry'), 0); n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': scale, 'Detail': 8.0, 'Roughness': .68})
    v = k('ShaderNodeMapRange', {0: n, 1: .3, 2: .7, 3: .72, 4: 1.28}); c = k.mix(1.0, a, k('ShaderNodeCombineColor', {0: v, 1: v, 2: v}), 'MULTIPLY')
    b = k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': k('ShaderNodeMapRange', {0: (a, 3), 3: .12, 4: .92}), 'Normal': k('ShaderNodeBump', {'Strength': k('ShaderNodeMapRange', {0: (a, 3), 3: bump * .12, 4: bump}), 'Distance': .22, 'Height': n})})
    if glow: k.l.new(k('ShaderNodeMath', {0: (k('ShaderNodeAttribute', attribute_name='glow'), 2), 1: k('ShaderNodeMapRange', {0: n, 1: .3, 2: .7, 3: .5, 4: 1.4})}, operation='MULTIPLY').outputs[0], b.inputs['Emission Strength']); b.inputs['Emission Color'].default_value = (*glow, 1)
    finish(k, b); return m


def light(sun=4.0, to=(-.72, -.38, .58), warm=(1, .86, .66), sky=.8, up=(.30, .50, 1.0), low=(.75, .85, 1.0), size=1.5, rim=None):
    """Sun from the upper left and slightly in front, blue sky dome, optional cool rim from the back right."""
    import bpy; from mathutils import Vector; from kit import Nodes
    s = bpy.context.scene; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes.clear(); k = Nodes(w.node_tree); z = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeTexCoord'), 0)})
    k('ShaderNodeOutputWorld', {0: k('ShaderNodeBackground', {0: k.ramp((z, 2), (0.0, tuple(c * .35 for c in low)), (.08, low), (.7, up)), 1: sky})})
    for d, e, c, a in [(to, sun, warm, size)] + ([((.6, .7, .45), rim, (.65, .82, 1), 8)] if rim else []):
        l = bpy.data.lights.new('sun', 'SUN'); l.energy = e; l.color = c; l.angle = math.radians(a); o = bpy.data.objects.new('sun', l); s.collection.objects.link(o); o.rotation_euler = Vector(d).to_track_quat('Z', 'Y').to_euler()


def mesh_from(name, V, faces, mats, idx=None):
    import bpy
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], faces); [me.materials.append(m) for m in mats]
    if idx is not None: me.polygons.foreach_set('material_index', np.array(idx, np.int32))
    me.update(); return me


def leaf_mat(name, dark, bright, snow=0., trans=.25):
    """Foliage: hue differs from tree to tree, tips are brighter, snow lies on what faces up."""
    from kit import new_mat, finish
    m, k = new_mat(name); o = k('ShaderNodeObjectInfo'); c = k.mix((o, 5), dark, bright); u = k('ShaderNodeAttribute', attribute_name='tip'); c = k.mix(k.math('MULTIPLY', (u, 2), .75), c, tuple(min(1, a * 2.3 + .01) for a in bright))
    if snow:
        g = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeNewGeometry'), 1)}); n = k('ShaderNodeTexNoise', {'Vector': (k('ShaderNodeNewGeometry'), 0), 'Scale': 2.2, 'Detail': 3.0}); f = k.math('MULTIPLY', k.ramp(k.math('ADD', k.math('ABSOLUTE', (g, 2)), k.math('MULTIPLY', (n, 0), .7)), (.72, 0.0), (1.02, 1.0)), snow); c = k.mix(f, c, (.80, .87, .97))
    a = k('ShaderNodeBsdfDiffuse', {'Color': (c, 2)}); t = k('ShaderNodeBsdfTranslucent', {'Color': (c, 2)}); finish(k, k('ShaderNodeMixShader', {0: trans, 1: a, 2: t})); return m


def tips(me, v): me.attributes.new('tip', 'FLOAT', 'POINT').data.foreach_set('value', np.asarray(v, np.float32))


def conifer(seed, mats, whorls=24, arms=8, width=.23, segs=4, lean=0.):
    """A spruce one unit high: whorls of drooping boughs, each bough a spine with needle sprays on both sides."""
    r = np.random.default_rng(seed); V = []; Fc = []; ix = []; tp = []; gap = r.uniform(0, 1, whorls)
    for i in range(6):
        a = i / 6 * math.tau; V += [(.016 * math.cos(a), .016 * math.sin(a), -.05), (0, 0, .97)]; tp += [0, 0]
    for i in range(6): Fc.append((2 * i, 2 * ((i + 1) % 6), 2 * i + 1)); ix.append(1)
    for q in range(whorls):
        t = q / (whorls - 1); z = .07 + .90 * t ** .93; L0 = width * (1 - t) ** .82 * (.72 + .5 * gap[q]) * (1 if q > 1 else .8) + .012
        for s in range(arms if t < .8 else 5):
            a = (s + r.uniform(-.35, .35)) / arms * math.tau + q * 2.4; L = L0 * r.uniform(.62, 1.15); d = np.array([math.cos(a), math.sin(a), 0]); e = np.array([-d[1], d[0], 0]); droop = L * r.uniform(.25, .55) * (1.1 - t * .9); wd = L * .30 + .006; b = None
            for j in range(segs + 1):
                u = j / segs; c = d * L * u + np.array([0, 0, z - droop * (u ** 1.3) + L * .14 * u ** 4 * 2]); w = wd * (1 - u ** 1.6) * (.55 + .45 * (j % 2)) + .001; n = len(V); V += [c, c + e * w + d * w * .5 - [0, 0, w * .35], c - e * w + d * w * .5 - [0, 0, w * .35]]; tp += [u * .5, .25 + u * .75, .25 + u * .75]
                if b is not None: Fc.extend([(b, n, n + 1), (b, n + 1, b + 1), (b, b + 2, n + 2), (b, n + 2, n)]); ix.extend([0] * 4)
                b = n
    me = mesh_from('conifer', V, Fc, mats, ix); tips(me, tp); return me


def broadleaf(seed, mats, leaves=1500, puff=11, squash=.8):
    """A round tree one unit high: leaf cards scattered on a cluster of crowns."""
    r = np.random.default_rng(seed); V = []; Fc = []; ix = []; tp = []; cs = []
    for i in range(6): a = i / 6 * math.tau; V += [(.03 * math.cos(a), .03 * math.sin(a), -.05), (.012 * math.cos(a), .012 * math.sin(a), .55)]; tp += [0, 0]
    for i in range(6): j = (i + 1) % 6; Fc.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1)); ix.append(1)
    for i in range(puff): a = r.uniform(0, 7); d = r.uniform(0, .24); cs.append((d * math.cos(a), d * math.sin(a), r.uniform(.36, .78) if i else .8, r.uniform(.13, .22)))
    for i in range(leaves):
        c = cs[r.integers(0, puff)]; n = r.normal(size=3); n /= np.linalg.norm(n); q = np.array(c[:3]) + n * c[3] * r.uniform(.75, 1.08) * [1, 1, squash]; u = np.cross(n, r.normal(size=3)); u /= np.linalg.norm(u) + 1e-6; w = np.cross(n, u) + n * .3; s = r.uniform(.018, .036); k = len(V); V += [q - u * s, q - w * s * .7, q + u * s, q + w * s * .7]; tp += [max(0, n[2]) * .9 + .1] * 4; Fc.append((k, k + 1, k + 2, k + 3)); ix.append(0)
    me = mesh_from('broadleaf', V, Fc, mats, ix); tips(me, tp); return me


def tuft(seed, mat, n=46, wide=.5, tall=1.):
    """Long grass: thin curved blades from one root."""
    r = np.random.default_rng(seed); V = []; Fc = []; tp = []
    for _ in range(n):
        a = r.uniform(0, 7); d = np.array([math.cos(a), math.sin(a), 0]); e = np.array([-d[1], d[0], 0]); L = tall * r.uniform(.45, 1.); b = r.uniform(.1, .75) * wide; o = d * r.uniform(0, .16); w = r.uniform(.012, .026)
        for j in range(6): t = j / 5; c = o + d * b * t ** 2 + np.array([0, 0, L * (t - .22 * b * t ** 3)]); k = len(V); V += [c - e * w * (1 - t) - [0, .002, 0], c + e * w * (1 - t)]; tp += [t, t]; Fc += [(k - 2, k, k + 1, k - 1)] if j else []
    me = mesh_from('tuft', V, Fc, [mat]); tips(me, tp); return me


def boulder(seed, mat):
    import bmesh, bpy; from mathutils import noise, Vector
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=5, radius=.6)
    for v in bm.verts: q = v.co * 1.3 + Vector((seed * 5., 0, 0)); v.co *= .75 + .55 * abs(noise.noise(q)) + .5 * noise.fractal(q * 1.6, 1., 2., 5); v.co.z *= .75
    me = bpy.data.meshes.new('boulder'); bm.to_mesh(me); bm.free(); me.materials.append(mat); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); return me


def foreground(rng, meshes, plan):
    """The dark strip closest to the lens: high at the two ends of the tile, low in the middle. plan: (count, size, first mesh, last mesh, how much of it stands in the middle)."""
    e = lambda x: ss(26, 50, np.abs(x)) * (.72 + .28 * np.sin(x * .9)) 
    for i, (n, size, a, b, mid) in enumerate(plan):
        x = rng.uniform(-W / 2, W / 2, n * 3); x = x[rng.random(n * 3) < mid + (1 - mid) * e(x)][:n]; k = .34 + .66 * e(x); pts = np.stack([x, rng.uniform(-3, 3, len(x)), rng.uniform(-1.4, 0, len(x)) + 1.2 * e(x)], -1); pts[:, 2] -= (.22 * size * k if size > 10 else 0); scatter(pts, size * k * rng.uniform(.6, 1.15, len(x)), rng.integers(a, b, len(x)), meshes, 40 + i, (.8, 1.2))


def grade_fore(out, name, tint, blurpx=4.5, exposure=1.7):
    """Out of focus and dark, so that it frames the picture without asking for attention."""
    r, a, _ = passes(f'{out}/{name}-fore.npz'); q = np.concatenate([film(r * np.array(tint), exposure) * a, a], -1); q = np.stack([blur(q[..., i], round(blurpx * 2.8)) for i in range(4)], -1)
    a = np.clip(q[..., 3:], 0, 1); save(f'{out}/fore-{name}.png', q[..., :3] / np.maximum(a, 1e-3), a)


def scatter(pts, scale, kind, meshes, seed=1, stretch=(.9, 1.15)):
    """Thousands of instances through geometry nodes: position, size, which mesh, random turn. Repeated for the neighbouring tiles."""
    import bpy
    r = np.random.default_rng(seed); n = len(pts); pts = np.concatenate([pts + [c * W, 0, 0] for c in (-1, 0, 1)]); keep = np.abs(pts[:, 0]) < W * .62
    rot = np.tile(r.uniform(0, 6.28, n), 3)[keep]; sc = np.tile(scale, 3)[keep]; st = np.tile(r.uniform(*stretch, n), 3)[keep]; kd = np.tile(kind, 3)[keep]; pts = pts[keep]
    for q, tm in enumerate(meshes):
        s = kd == q
        if not s.any(): continue
        me = bpy.data.meshes.new('pts'); me.vertices.add(int(s.sum())); me.vertices.foreach_set('co', pts[s].astype(np.float32).ravel()); me.attributes.new('sc', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.stack([sc[s], sc[s], sc[s] * st[s]], -1).astype(np.float32).ravel()); me.attributes.new('ro', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.stack([rot[s] * 0, rot[s] * 0, rot[s]], -1).astype(np.float32).ravel())
        src = bpy.data.objects.new('src', tm); bpy.context.scene.collection.objects.link(src); src.hide_render = True; o = bpy.data.objects.new('forest', me); bpy.context.scene.collection.objects.link(o)
        g = bpy.data.node_groups.new('g', 'GeometryNodeTree'); g.interface.new_socket('G', in_out='INPUT', socket_type='NodeSocketGeometry'); g.interface.new_socket('G', in_out='OUTPUT', socket_type='NodeSocketGeometry'); N = g.nodes.new; a, z, i, f = N('NodeGroupInput'), N('NodeGroupOutput'), N('GeometryNodeInstanceOnPoints'), N('GeometryNodeObjectInfo'); f.inputs['Object'].default_value = src; f.inputs['As Instance'].default_value = True
        A, B = N('GeometryNodeInputNamedAttribute'), N('GeometryNodeInputNamedAttribute'); A.data_type = B.data_type = 'FLOAT_VECTOR'; A.inputs[0].default_value = 'sc'; B.inputs[0].default_value = 'ro'; L = g.links.new; L(a.outputs[0], i.inputs['Points']); L(f.outputs['Geometry'], i.inputs['Instance']); L(A.outputs[0], i.inputs['Scale']); L(B.outputs[0], i.inputs['Rotation']); L(i.outputs[0], z.inputs[0])
        o.modifiers.new('g', 'NODES').node_group = g


def plant(rng, x, y, P, dens, n, size, kinds, slope=1.3, sink=.05):
    """Picks n places on the land by a density map (0..1); returns points, sizes, kinds."""
    h = P[:, :-1, 2]; s, _, _ = slope_of(h, x, y); d = np.clip(dens, 0, 1) * (s < slope); d[:3] = 0; c = np.cumsum(d.ravel()); 
    if c[-1] <= 0: return np.zeros((0, 3)), np.zeros(0), np.zeros(0, int)
    i = np.searchsorted(c, rng.uniform(0, c[-1], n)); j, i = np.unravel_index(np.minimum(i, h.size - 1), h.shape); q = P[j, i].astype(float); z = size * rng.uniform(.55, 1.2, n) ** 1.2; z = z * (.75 + .5 * d[j, i]); q[:, 2] -= sink * z; q[:, 0] += rng.uniform(-.5, .5, n) * (x[1] - x[0]); return q, z, rng.integers(kinds[0], kinds[1], n)


def frame(w, h, foot, pitch, scale):
    """Orthographic camera; the lower edge of the picture shows the height `foot` at y = 0."""
    import bpy; from kit import camera
    camera(0, foot + h / 2, w, h, 20 * scale, 0, pitch); c = bpy.context.scene.camera; c.data.clip_end = 900; c.location += c.matrix_world.to_3x3().col[2] * 200


def load(path):
    import bpy
    im = bpy.data.images.load(path, check_existing=False); im.colorspace_settings.name = 'Non-Color'; a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(im.size[1], im.size[0], 4)[::-1].copy(); bpy.data.images.remove(im); return a


def render(path, samples, hide=()):
    """Two passes: light (linear EXR) and world position, so the haze can be tuned afterwards without rendering again."""
    import bpy; from kit import new_mat, finish
    s = bpy.context.scene
    if os.environ.get('CROP'): a, b, t, u = map(float, os.environ['CROP'].split(',')); r = s.render; r.use_border = r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = a, b, 1 - u, 1 - t  # only a landmark: shares of the picture, from the top left
    s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'; s.cycles.samples = samples; s.cycles.max_bounces = 4; s.cycles.diffuse_bounces = 2; s.cycles.transparent_max_bounces = 12; s.cycles.sample_clamp_indirect = 4; s.render.filepath = path + '-c.exr'; bpy.ops.render.render(write_still=True)
    m, k = new_mat('pos'); g = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeNewGeometry'), 0)}); finish(k, k('ShaderNodeEmission', {0: k('ShaderNodeCombineColor', {0: k.math('ADD', (g, 0), 200.), 1: k.math('ADD', (g, 1), 200.), 2: k.math('ADD', (g, 2), 200.)}), 1: 1.0})); bpy.context.view_layer.material_override = m
    for o in hide: o.hide_render = True
    s.cycles.samples = 12; s.cycles.use_denoising = False; s.cycles.max_bounces = 0; s.cycles.sample_clamp_direct = 0; s.render.image_settings.color_depth = '32'; s.render.filepath = path + '-p.exr'; bpy.ops.render.render(write_still=True); a = load(path + '-c.exr'); b = load(path + '-p.exr'); np.savez(path + '.npz', c=a.astype(np.float16), p=(b[..., :3] / np.maximum(b[..., 3:], 1e-3) - 200).astype(np.float32)); os.remove(path + '-c.exr'); os.remove(path + '-p.exr')


def cumulus(seed, w, h, size=(200, 110, 110), lobes=9, tall=1., tilt=.12, sun=(-.70, .56, -.42), dens=.55, edge=.95, spread=1.0, peak=.5):
    """One heaped cloud w x h px as (light, sky light, alpha): big lobes on a flat base, each covered with smaller and smaller puffs."""
    r = np.random.default_rng(seed); nx, ny, nz = size; g = np.full((nz, ny, nx), -1, np.float32); L = []
    for i in range(lobes):
        u = (i + .5 + r.uniform(-.4, .4)) / lobes; e = tall * math.exp(-((u - peak) / .24) ** 2); rad = ny * (.10 + .13 * e + .04 * (1 - tall)) * r.uniform(.8, 1.2); L.append((nx * (.5 + (u - .5) * .74 * spread), ny * .20 + rad * .5, nz * r.uniform(.4, .6), rad))
        n = int(1 + 3.4 * e * r.uniform(.6, 1.2))
        for j in range(n): t = (j + 1) / (n + .5); q = rad * (1 - .35 * t) * r.uniform(.75, 1.05); L.append((L[-1 if j == 0 else -1][0] + r.uniform(-.7, .7) * rad * .8, min(ny * .86 - q * .8, ny * .20 + rad * .5 + t * ny * .52 * e), nz * (.5 + r.uniform(-.12, .12)), q))
    S = list(L); lev = L
    for q, n in ((.50, 11), (.46, 8), (.45, 5)):
        N = []
        for x, y, z, a in lev:
            for _ in range(n):
                d = r.normal(size=3); d /= np.linalg.norm(d); d[1] = abs(d[1]) * .9 - .15; d[2] = -abs(d[2]) * .8 if r.random() < .7 else d[2]; b = a * q * r.uniform(.6, 1.2); N.append((x + d[0] * a * .92, y + d[1] * a * .92, z + d[2] * a * .92, b))
        S += N; lev = [c for c in N if c[3] > 1.8]
    S = np.array(S, np.float32); C.puffs(p(g), nx, ny, nz, p(S), len(S)); y = np.arange(ny)[None, :, None]; X, Z = np.meshgrid(np.arange(nx), np.arange(nz)); fl = fbm(X * .5, Z * .5, seed, 12, 4)[:, None, :] * 4; g = np.minimum(g, (y - ny * .17 - fl) / 5).astype(np.float32); g = np.ascontiguousarray(g)
    o = np.zeros((h, w, 3), np.float32); u = np.array(sun, np.float32); C.cloud(p(g), nx, ny, nz, w, h, F(tilt), p(u), F(dens), F(edge), F(.17), seed, p(o)); return o


def put_cloud(sky, o, cx, cy, sun, amb, fade=0., haze=(0, 0, 0), alpha=1.):
    """Lays a cloud on the linear sky, centre cx, base cy (px), lost in the haze by `fade`."""
    h, w = o.shape[:2]; x0, y0 = int(cx - w / 2), int(cy - h * .83); H, Wd = sky.shape[:2]; a0, b0, a1, b1 = max(0, x0), max(0, y0), min(Wd, x0 + w), min(H, y0 + h)
    if a1 <= a0 or b1 <= b0: return
    q = o[b0 - y0:b1 - y0, a0 - x0:a1 - x0]; a = q[..., 2:]; c = q[..., :1] * np.array(sun) + q[..., 1:2] * np.array(amb); c = c * (1 - fade) + np.array(haze) * a * fade; d = sky[b0:b1, a0:a1]; sky[b0:b1, a0:a1] = d * (1 - a * alpha) + c * alpha


def niche(x, y, h, x0, y0, r, drop, run=7.):
    """Cuts a cliff with a bowl under it for a waterfall whose lip is at (x0, y0). Returns lip and foot height."""
    X, Y = np.meshgrid(x, y); i = int((y0 - y[0]) / (y[1] - y[0])); j = int((x0 - x[0]) / (x[1] - x[0])); lip = float(h[i, j]); d = wrapx(X - x0); w = fbm(X, Y, 0, 60, 4, .5, 0, 17) * r * .4; q = np.where(Y > y0, np.hypot(d * 1.0, (Y - y0) * 9), np.hypot(d, np.maximum(0, y0 - run - Y) * .8)) + w; m = ss(r * 1.12, r * .78, q); foot = lip - drop
    h[:] = np.where(m > 0, np.minimum(h, h * (1 - m) + (foot + (Y - y0 + run) * .12) * m), h); g = np.exp(-(d / (r * .16)) ** 2) * ss(y0 - .4, y0, Y) * ss(y0 + 9, y0, Y); h -= g * .35; return lip - .3, foot


def face(x, y, h, pitch, x0, x1, z0, z1, drop):
    """Looks for a flank that the camera sees over the whole drop: the best place for a waterfall (x, y of the lip)."""
    Y = y[:, None]; v = h * math.cos(math.radians(pitch)) + Y * math.sin(math.radians(pitch)); front = np.maximum.accumulate(v, 0); best = (-9, 0, 0); n = max(1, int(2 / (y[1] - y[0])))
    for j in range(np.searchsorted(x, x0), np.searchsorted(x, x1), 3):
        for i in range(n * 3, len(y) - n, 3):
            if not z0 < h[i, j] < z1: continue
            seen = v[i, j] - front[i - n * 2, j]; steep = (h[i, j] - h[i - n * 2, j]); hollow = min(h[i, (j + 14) % len(x)], h[i, j - 14]) - h[i, j]; q = min(seen, drop) + .5 * steep + .8 * min(hollow, 1.5)
            if q > best[0]: best = (q, x[j], y[i])
    return best[1:]


def fall_mat():
    """Falling water: streaks along the drop, thin at the sides."""
    from kit import new_mat, finish
    m, k = new_mat('fall'); a = k('ShaderNodeAttribute', attribute_name='uv2'); v = k('ShaderNodeSeparateXYZ', {0: (a, 1)}); n = k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeMapping', {0: (a, 1), 3: (7., .55, 1.)}), 'Scale': 1.6, 'Detail': 7.0, 'Roughness': .62})
    e = k.math('SUBTRACT', 1.0, k.math('ABSOLUTE', (v, 0))); al = k.math('MULTIPLY', k.ramp(n, (.36, .0), (.60, 1.0)), k.ramp(e, (0.05, 0.0), (.95, 1.0))); d = k('ShaderNodeBsdfDiffuse', {0: (.86, .92, .97, 1)}); t = k('ShaderNodeBsdfTranslucent', {0: (.86, .92, .97, 1)}); em = k('ShaderNodeEmission', {0: (.62, .78, .95, 1), 1: .22})
    s = k('ShaderNodeAddShader', {0: k('ShaderNodeMixShader', {0: .4, 1: d, 2: t}), 1: em}); finish(k, k('ShaderNodeMixShader', {0: al, 1: k('ShaderNodeBsdfTransparent'), 2: s})); return m


def fall(x0, y0, z0, z1, w0, w1, mat, out=1.0, copies=(-1, 0, 1), seed=0):
    """A sheet of water from the lip in an arc to the foot."""
    import bpy
    MIST.append((x0, y0 - out, z1, w1)); n, m = 40, 8; V = []; A = []; Fc = []; r = np.random.default_rng(seed)
    for i in range(n + 1):
        t = i / n; w = w0 + (w1 - w0) * t ** 1.4; y = y0 + .8 - (.8 + .35 * out) * min(1, t * 8) ** .6 - out * t * .65; z = z0 + .12 + (z1 - z0) * max(0, t * 1.04 - .04) ** 1.25
        for j in range(m + 1): u = j / m * 2 - 1; V.append((x0 + u * w / 2 + .05 * math.sin(t * 9 + seed), y - (1 - u * u) * .15, z)); A.append((u, t * abs(z0 - z1) + seed * 7.3, 0))
    for i in range(n):
        for j in range(m): a = i * (m + 1) + j; Fc.append((a, a + 1, a + m + 2, a + m + 1))
    me = mesh_from('fall', V, Fc, [mat]); me.attributes.new('uv2', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.array(A, np.float32).ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(Fc), bool))
    for c in copies: o = bpy.data.objects.new('fall', me); bpy.context.scene.collection.objects.link(o); o.location.x = c * W


def shrink(before, cx, cy, z, k):
    """Scales what was built since `before` about (cx, cy, z) in every tile copy."""
    import bpy
    for o in set(bpy.data.objects) - before: t = round((o.location.x - cx) / W) * W if abs(o.location.x) > 1e-6 or o.name.startswith('masonry') else 0; o.location = (t + cx + (o.location.x - t - cx) * k, cy + (o.location.y - cy) * k, z + (o.location.z - z) * k); o.scale = [q * k for q in o.scale]


class Masonry:
    """Walls and towers laid stone by stone, so that ruins break the way real masonry does."""
    def __init__(s, seed, tone=(.30, .265, .215)): s.r = np.random.default_rng(seed); s.V = []; s.F = []; s.C = []; s.tone = np.array(tone)
    def stone(s, c, u, w, l, d, h):
        """One block: centre, along (unit xy), outward (unit xy), length, depth, height."""
        r = s.r; q = s.tone * r.uniform(.86, 1.13) * (1 + r.uniform(-.04, .04, 3)); n = len(s.V); l *= r.uniform(.93, .99) / 2; d = d / 2 * r.uniform(.97, 1.06); h *= .97 / 2; k = .82
        for z in (-1, 1):
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)): j = r.uniform(-.025, .025, 3); s.V.append((c[0] + u[0] * a * l + w[0] * b * d + j[0], c[1] + u[1] * a * l + w[1] * b * d + j[1], c[2] + z * h + j[2])); s.C.append((*q, 1))
        s.F += [(n, n + 3, n + 2, n + 1), (n + 4, n + 5, n + 6, n + 7), (n, n + 1, n + 5, n + 4), (n + 1, n + 2, n + 6, n + 5), (n + 2, n + 3, n + 7, n + 6), (n + 3, n, n + 4, n + 7)]
    def wall(s, a, b, z, h, th=.7, top=None, L=.40, H=.19, merlon=True, holes=()):
        """top(t) gives the share of the height still standing at t (0..1). holes: (t, z, half width, height) with a round arch."""
        a, b = np.array(a, float), np.array(b, float); D = np.linalg.norm(b - a); u = (b - a) / D; w = np.array([u[1], -u[0]]); n = max(1, int(D / L)); top = top or (lambda t: 1.)
        for j in range(int(h / H) + (4 if merlon else 0)):
            for i in range(n + 1):
                t = (i + (.5 if j % 2 else 0)) / n; zz = (j + .5) * H
                if t > 1 or zz > h * top(t) + s.r.uniform(-.5, .2) * H * 1.5 + (4 * H if top(t) > .97 else 0): continue
                if zz > h and (int(t * D / .75) % 2): continue
                if any(abs(t - q) * D < hw * (1 if zz - z0 < hh - hw else math.sqrt(max(0, 1 - ((zz - z0 - hh + hw) / hw) ** 2))) and z0 < zz < z0 + hh for q, z0, hw, hh in holes): continue
                c = a + (b - a) * t; s.stone((c[0], c[1], z + zz), u, w, D / n, th, H)
    def tower(s, x, y, z, r, h, top=None, H=.19, flare=.18, merlon=True, holes=()):
        """top(angle) gives the share still standing; holes: (angle, height, half width)."""
        n = 2 * max(5, int(math.tau * r / .62)); top = top or (lambda a: 1.)
        for j in range(int(h / H) + (4 if merlon else 0)):
            zz = (j + .5) * H; rr = r * (1 + .16 * max(0, 1 - zz / (h * .25))) + (flare if zz > h - 3 * H else 0)
            for i in range(n):
                a = (i + (j % 2) * .5) / n * math.tau
                if zz > h * top(a) + s.r.uniform(-.6, .3) * H + (4 * H if top(a) > .97 else 0) or (zz > h + H and i % 2): continue
                if any(abs((a - q + math.pi) % math.tau - math.pi) * r < hw and abs(zz - z0) < hw * 2 for q, z0, hw in holes): continue
                u = np.array([-math.sin(a), math.cos(a)]); w = np.array([math.cos(a), math.sin(a)]); s.stone((x + w[0] * rr, y + w[1] * rr, z + zz), u, w, math.tau * rr / n, .45, H)
    def rubble(s, x, y, z, n, spread):
        for _ in range(n): a = s.r.uniform(0, 7); d = s.r.random() ** .6 * spread; t = s.r.uniform(0, 3); s.stone((x + d * math.cos(a), y + d * math.sin(a) * .7, z(x + d * math.cos(a), y + d * math.sin(a) * .7) + .08), np.array([math.cos(t), math.sin(t)]), np.array([-math.sin(t), math.cos(t)]), s.r.uniform(.3, .7), s.r.uniform(.3, .5), .32)
    def build(s, mat, copies=(-1, 0, 1)):
        import bpy
        me = mesh_from('masonry', s.V, s.F, [mat]); me.attributes.new('col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.array(s.C, np.float32).ravel())
        for c in copies: o = bpy.data.objects.new('masonry', me); bpy.context.scene.collection.objects.link(o); o.location.x = c * W


def stone_mat(moss=(.05, .075, .018), amount=.6, snow=None):
    """Weathered stone; moss or snow on what faces up, dark stains running down."""
    from kit import new_mat, finish
    m, k = new_mat('stone'); a = k('ShaderNodeAttribute', attribute_name='col'); P = (k('ShaderNodeNewGeometry'), 0); n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 1.1, 'Detail': 8.0, 'Roughness': .65}); st = k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeMapping', {0: P, 3: (1.6, 1.6, .22)}), 'Scale': 1.3, 'Detail': 5.0}); f = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 7.0, 'Detail': 6.0}); z = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeNewGeometry'), 1)})
    c = k.mix(k.ramp(st, (.42, 0.0), (.66, .72)), a, (.055, .052, .040)); g = k.math('MULTIPLY', k.ramp(k.math('ADD', k.math('MULTIPLY', (z, 2), .45 if not snow else 1.0), (n, 0)), (.60, 0.0), (.86, 1.0)), amount); c = k.mix(g, c, snow or moss); finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': .93, 'Normal': k('ShaderNodeBump', {'Strength': .6, 'Distance': .06, 'Height': f})})); return m


def lamp(x, y, z, r=.12, power=60, glow=700, col=(1, .52, .18), copies=(-1, 0, 1)):
    """A warm lamp or lit window: a small bright body and the light it throws."""
    import bpy; from kit import ball, emit
    m = bpy.data.materials.get('lamp') or emit('lamp', col, power)
    o = ball(x, y, z, r, m); l = bpy.data.lights.new('l', 'POINT'); l.energy = glow; l.color = col; l.shadow_soft_size = r * 1.5; q = bpy.data.objects.new('l', l); bpy.context.scene.collection.objects.link(q); q.location = (x, y - r * 1.5, z)
    for c in copies:
        if c and abs(x + c * W) < W * .6: b = bpy.data.objects.new('l', o.data); bpy.context.scene.collection.objects.link(b); b.location = (x + c * W, y, z)


def ground_at(x, y, P):
    """Height of the finished land at any place."""
    def f(a, b): i = int(np.clip((b - y[0]) / (y[1] - y[0]), 0, len(y) - 1)); j = int((a + W / 2) % W / (x[1] - x[0])); return float(P[i, min(j, len(x) - 1), 2])
    return f


# ---------------------------------------------------------------- grading
MIST = []  # feet of the waterfalls (x, y, z, width)
def note(out, name, q, frame_):
    import json
    h, foot, a = frame_; json.dump([((x + W / 2) * 20, (h + foot - z * math.cos(math.radians(a)) - y * math.sin(math.radians(a))) * 20, w * 20) for x, y, z, w in MIST], open(f'{out}/{name}-{q}.json', 'w')); MIST.clear()
def spray(r, path, col, size=1.9):
    """Mist that rises where a waterfall hits the rock; follows the picture around the seam."""
    import json
    if not os.path.exists(path): return r
    h, w = r.shape[:2]; x, y = np.meshgrid(np.arange(w), np.arange(h)); n = fbm(x * W / w, y * W / w * 1.4, 0, 40, 5, .55, 0, 3)
    for fx, fy, s in json.load(open(path)): d = (x - fx + w / 2) % w - w / 2; s = s * size; a = np.exp(-(d / s) ** 2 - ((y - fy + s * .25) / (s * .75)) ** 2) * np.clip(.75 + 1.1 * n, 0, 1); r = over(r, np.array(col), np.clip(a, 0, .7)[..., None])
    return r


def skirt(r, a, col):
    """The land ends before the picture does: below it lies only mist, so no gap opens when the camera climbs."""
    h = r.shape[0]; y = np.arange(h)[:, None]; last = h - 1 - np.argmax(a[::-1, :, 0] > .98, 0); k = np.clip((y - last + 26) / 24, 0, 1)[..., None]; return over(r, np.array(col), k), np.where((y > last - 3)[..., None], 1., a)


def film(x, exposure=1.0):
    """Filmic curve: soft toe, soft shoulder, then sRGB."""
    x = np.maximum(x, 0) * exposure * .80; y = np.clip(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0, 1); return np.where(y < .0031308, y * 12.92, 1.055 * np.power(np.maximum(y, 1e-6), 1 / 2.4) - .055)
def passes(path, w=2048):
    """Colour, alpha and world position of a render, drafts enlarged to the final width."""
    z = np.load(path); c = z['c'].astype(np.float32); q = z['p'].copy(); ok = q[..., :1] > -150
    for _ in range(4):  # the rim of a silhouette has no clean position: take it from the neighbour inside
        n = sum(np.roll(ok, s, a).astype(np.float32) for s, a in ((1, 0), (-1, 0), (1, 1), (-1, 1))); t = sum(np.roll(np.where(ok, q, 0), s, a) for s, a in ((1, 0), (-1, 0), (1, 1), (-1, 1))); q = np.where(ok, q, np.where(n > 0, t / np.maximum(n, 1), q)); ok = ok | (n > 0)
    q = np.where(ok, q, 40)
    if c.shape[1] != w:
        g = lambda a: np.stack([np.asarray(Image.fromarray(a[..., i]).resize((w, round(a.shape[0] * w / a.shape[1])), Image.BICUBIC)) for i in range(a.shape[2])], -1); c = np.maximum(g(c), 0); q = g(q)
    a = np.clip(c[..., 3:], 0, 1); return c[..., :3] / np.maximum(a, 1e-3), a, q
def sat(c, k): g = (c * [.25, .65, .10]).sum(-1, keepdims=True); return np.maximum(g + (c - g) * k, 0)
def over(dst, col, a): return dst * (1 - a) + col * a
def save(path, rgb, a=None):
    q = rgb if a is None else np.concatenate([rgb, a], -1); d = (np.random.default_rng(1).random(q.shape[:2] + (1,)) - .5) / 255; q[..., :3] += d; Image.fromarray((np.clip(q, 0, 1) * 255 + .5).astype(np.uint8)).save(path)


# the numbers of apps/web/src/game/art.ts
RANGES = [(.86, .62), (.96, .56), (1.06, .48)]
def view(src, name, out, w=1366, h=768, shift=(0, 0, 0), alt=0, ground=True):
    ext = 'webp' if os.path.exists(f'{src}/sky-{name}.webp') else 'png'; g = lambda n: Image.open(f'{src}/{n}.{ext}').convert('RGBA'); S = g(f'sky-{name}'); k = max(w / S.width, h / S.height) * 1.02; S = S.resize((round(S.width * k), round(S.height * k)), Image.LANCZOS); v = Image.new('RGBA', (w, h)); v.paste(S, ((w - S.width) // 2, (h - S.height) // 2))
    for i, (b, q) in enumerate(RANGES):
        try: L = g(f'land-{name}-{i + 1}')
        except FileNotFoundError: continue
        s = h * q / L.height; L = L.resize((round(L.width * s), round(h * q)), Image.LANCZOS); y = round(h * b - L.height + h * .06 + alt * h * (.06, .16, .34)[i]); x = round(shift[i] * L.width + (w - L.width) / 2) % L.width - L.width
        while x < w: v.alpha_composite(L.crop((max(0, -x), 0, L.width, L.height)), (max(0, x), y)) if y < h and x + L.width > 0 else None; x += L.width
    if ground:  # stand-in for the playing ground: how much of the picture the player really sees
        from PIL import ImageDraw
        d = ImageDraw.Draw(v); X = np.arange(0, w + 9, 8); Y = h * (.64 + .05 * np.sin(X / w * 5 + .6) + .02 * np.sin(X / w * 13)); d.polygon([(float(a), float(b)) for a, b in zip(X, Y)] + [(w, h), (0, h)], fill=(74, 58, 44, 255) if 'GREEN' in name else (150, 175, 205, 255))
        try: f = g(f'fore-{name}'); s = h * .30 / f.height; f = f.resize((round(f.width * s), round(f.height * s)), Image.LANCZOS); [v.alpha_composite(f, (x, h - f.height)) for x in range(0, w, f.width)]
        except FileNotFoundError: pass
    v.convert('RGB').save(out)


if __name__ == '__main__':
    if sys.argv[1] == 'maps':  # python pack_04.py maps ART_DIR: the two map cards, composed from the finished layers
        for n, sh in (('GREEN_VALLEY', (.0, -.04, .30)), ('FROZEN_MOUNTAIN', (.1, .02, .85))): view(sys.argv[2], n, f'/tmp/map-{n}.png', 960, 540, sh, ground=False); Image.open(f'/tmp/map-{n}.png').save(f'{sys.argv[2]}/map-{n}.webp', quality=88, method=6)
    elif sys.argv[1] == 'view': view(sys.argv[2], sys.argv[3], sys.argv[4], ground='bare' not in sys.argv)
    else:
        Q = {'sky': 82, 'land': 72, 'fore': 45}
        for n in [f'{a}-{m}{b}' for m in ('GREEN_VALLEY', 'FROZEN_MOUNTAIN') for a, b in (('sky', ''), ('land', '-1'), ('land', '-2'), ('land', '-3'), ('fore', ''))]:
            f = f'{sys.argv[1]}/{n}.png'
            if os.path.exists(f): o = f'{sys.argv[2]}/{n}.webp'; Image.open(f).save(o, quality=Q[n.split('-')[0]] - 12 * (n == 'land-FROZEN_MOUNTAIN-3'), method=6, alpha_quality=85); print(n, os.path.getsize(o) // 1024, 'KB')
