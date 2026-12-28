"""Three clouds with real volume: a density grid lit by marching through it. Neutral grey, the game gives them their colours.
Usage: python clouds.py OUT  (needs gcc and numpy, no Blender)"""
import sys, os, ctypes, subprocess, tempfile
import numpy as np
from PIL import Image

SRC = r'''
#include <math.h>
#include <stdlib.h>
typedef float f; typedef unsigned u;
static f h(int i,int j,int k){u n=(u)i*374761393u+(u)j*668265263u+(u)k*2147483647u*3u+(u)k*1274126177u;n=(n^(n>>13))*1274126177u;return ((n^(n>>16))&0xffffff)/16777215.f;}
static f s(f t){return t*t*(3-2*t);} static f L(f a,f b,f t){return a+(b-a)*t;}
static f val(f x,f y,f z){int i=floorf(x),j=floorf(y),k=floorf(z);f u=s(x-i),v=s(y-j),w=s(z-k);
 return L(L(L(h(i,j,k),h(i+1,j,k),u),L(h(i,j+1,k),h(i+1,j+1,k),u),v),L(L(h(i,j,k+1),h(i+1,j,k+1),u),L(h(i,j+1,k+1),h(i+1,j+1,k+1),u),v),w);}
static f wor(f x,f y,f z){int i=floorf(x),j=floorf(y),k=floorf(z);f m=9;for(int a=-1;a<2;a++)for(int b=-1;b<2;b++)for(int c=-1;c<2;c++){int p=i+a,q=j+b,r=k+c;f X=p+h(p,q,r)-x,Y=q+h(p+57,q,r)-y,Z=r+h(p,q+91,r)-z,d=X*X+Y*Y+Z*Z;if(d<m)m=d;}return 1-sqrtf(m);}
/* billowing noise: round lumps on round lumps */
static f bil(f x,f y,f z,int o){f a=1,t=0,r=0;for(int i=0;i<o;i++){r+=a*wor(x,y,z);t+=a;a*=.48f;x=x*2.07f+3.1f;y=y*2.07f+1.7f;z=z*2.07f+5.3f;}return r/t;}
static f fbm(f x,f y,f z,int o){f a=1,t=0,r=0;for(int i=0;i<o;i++){r+=a*val(x,y,z);t+=a;a*=.5f;x*=2.03f;y*=2.03f;z*=2.03f;}return r/t;}
void run(int nx,int ny,int nz,int kind,int seed,const f*B,int nb,const f*sun,int W,int H,f*out){
 f*D=calloc((size_t)nx*ny*nz,4),*S=calloc((size_t)nx*ny*nz,4),*A=calloc((size_t)nx*ny*nz,4);f U=100.f/nz*1.0f; /* world: z 0..100 */
 #define at(G,i,j,k) G[((size_t)(k)*ny+(j))*nx+(i)]
 #pragma omp parallel for schedule(dynamic)
 for(int k=0;k<nz;k++)for(int j=0;j<ny;j++)for(int i=0;i<nx;i++){f x=i*U,y=(j-ny/2)*U,z=k*U,d=-9;f sx=1;
  f wx=(fbm(x*.045f+seed,y*.045f,z*.045f,3)-.5f)*(kind==2?26:14),wz=(fbm(x*.045f,y*.045f+seed*3,z*.045f+9,3)-.5f)*(kind==2?8:12);
  for(int b=0;b<nb;b++){const f*q=B+b*5;f X=(x+wx-q[0])/q[3],Y=(y-q[1])/q[3],Z=(z+wz-q[2])/q[4],e=1-sqrtf(X*X+Y*Y+Z*Z);if(e>d){d=e;}}
  if(d<-.45f)continue; f n=kind==2?fbm(x*.03f+seed,y*.06f,z*.13f,6)*.8f+bil(x*.05f,y*.05f,z*.11f+seed,3)*.35f:bil(x*.062f+seed,y*.062f,z*.066f,5); f base=kind==2?1:fminf(1,fmaxf(0,(z-11-7*val(x*.05f,y*.05f,3))/11));
  f e=d*(kind==2?1.1f:1.15f)+(n-(kind==2?.60f:.46f))*(kind==2?2.0f:1.55f);e=fminf(1,fmaxf(0,e/(kind==2?.75f:.34f)))*base;at(D,i,j,k)=e*(kind==2?.055f:.30f);}
 #pragma omp parallel for schedule(dynamic)
 for(int k=0;k<nz;k++)for(int j=0;j<ny;j++)for(int i=0;i<nx;i++){if(at(D,i,j,k)<=0&&0)continue;f a=0,b=0;f st=1.7f;for(int q=1;q<70;q++){int X=i+sun[0]*q*st+.5f,Y=j+sun[1]*q*st+.5f,Z=k+sun[2]*q*st+.5f;if(X<0||Y<0||Z<0||X>=nx||Y>=ny||Z>=nz)break;a+=at(D,X,Y,Z)*st*U;}
  for(int q=1;q<34;q++){int Z=k+q*2;if(Z>=nz)break;b+=at(D,i,j,Z)*2*U;}at(S,i,j,k)=a;at(A,i,j,k)=b;}
 #pragma omp parallel for schedule(dynamic)
 for(int v=0;v<H;v++)for(int u=0;u<W;u++){f x=(u+.5f)/W*nx-.5f,z=(1-(v+.5f)/H)*nz-.5f;f T=1,c=0;int i=x,k=z;if(i<0||k<0||i>=nx-1||k>=nz-1){continue;}f p=x-i,q=z-k;
  #define tri(G,j) L(L(at(G,i,j,k),at(G,i+1,j,k),p),L(at(G,i,j,k+1),at(G,i+1,j,k+1),p),q)
  for(int j=0;j<ny&&T>.004f;j++){f d=tri(D,j);if(d<=0)continue;f nn=val(u*.09f,v*.09f,j*.3f);d*=.75f+.5f*nn;f t=tri(S,j),o=tri(A,j),a=1-expf(-d*U);
   f lit=.80f*expf(-t*.62f)+.30f*expf(-t*.16f)+.10f*expf(-t*.04f),amb=.20f*expf(-o*.10f)+.15f*(k/(f)nz)+.06f; c+=T*a*(lit*.80f+amb);T*=1-a;}
  f al=1-T;out[(v*W+u)*2]=al>1e-4f?c/al:0;out[(v*W+u)*2+1]=al;}
 free(D);free(S);free(A);}
'''


def lib():
    d = tempfile.mkdtemp(); open(f'{d}/c.c', 'w').write(SRC); subprocess.check_call(['gcc', '-O3', '-ffast-math', '-march=native', '-fopenmp', '-shared', '-fPIC', f'{d}/c.c', '-o', f'{d}/c.so', '-lm']); return ctypes.CDLL(f'{d}/c.so')
def cloud(L, i, res):
    # puffs: x, depth, height, radius, height of the radius, in a space 100 high
    r = np.random.default_rng((5, 21, 8)[i]); w = (250, 190, 300)[i]; B = []
    if i == 0:
        for x, h, s in ((58, 24, 20), (84, 46, 25), (96, 62, 17), (118, 38, 26), (150, 32, 24), (172, 46, 19), (196, 26, 18), (220, 20, 12), (34, 19, 12)): B.append((x, r.uniform(-10, 10), h, s, s * .92))
        for _ in range(22): x = r.uniform(40, 212); B.append((x, r.uniform(-24, 18), 22 + (1 - abs(x - 112) / 115) * r.uniform(6, 46), r.uniform(8, 15), r.uniform(8, 14)))
    elif i == 1:
        for x, h, s in ((52, 24, 18), (82, 38, 25), (112, 34, 22), (140, 24, 16), (96, 54, 15)): B.append((x, r.uniform(-8, 8), h, s, s * .9))
        for _ in range(14): x = r.uniform(38, 152); B.append((x, r.uniform(-18, 14), 20 + (1 - abs(x - 90) / 75) * r.uniform(8, 38), r.uniform(7, 12), r.uniform(7, 11)))
    else:
        for x in np.linspace(35, 265, 12): e = 1 - abs(x - 150) / 135; B.append((x, r.uniform(-12, 12), 40 + r.uniform(-9, 13), 26 + 14 * e, 7 + 11 * e))
    nz = res; nx = int(res * w / 100); ny = int(res * .62); s = np.array((-.66, -.40, .64), np.float32); s /= np.linalg.norm(s); H = (400, 360, 290)[i]; W = int(H * w / 100); out = np.zeros((H, W, 2), np.float32); b = np.array(B, np.float32); P = lambda a: a.ctypes.data_as(ctypes.c_void_p)
    L.run(nx, ny, nz, i, 7 + i * 13, P(b), len(b), P(s), W, H, P(out)); lum = np.clip(out[..., 0], 0, 1.3); lum = 1 - np.exp(-lum * 1.75); a = np.clip(out[..., 1] * 1.02, 0, 1)
    lo, hi = np.percentile(lum[a > .5], (1, 99.3)); g = np.clip((lum - lo) / (hi - lo), 0, 1); g = (70 + 175 * g).astype(np.uint8); im = Image.fromarray(np.dstack([g, g, g, (a * 255).astype(np.uint8)]), 'RGBA'); return im.crop(Image.fromarray((a * 255).astype(np.uint8)).point(lambda v: 255 * (v > 3)).getbbox())
if __name__ == '__main__':
    OUT = sys.argv[1]; res = int(sys.argv[2]) if len(sys.argv) > 2 else 200; os.makedirs(OUT, exist_ok=True); L = lib()
    for i in range(3): im = cloud(L, i, res); im.save(f'{OUT}/cloud-{i}.png'); print(i, im.size, flush=True)
