"""Shared tools of scene_volcano.py and scene_moon.py: seamless noise, erosion, cloud light, colour grade, composite and webp files.
Usage: python pack_06.py RAW DEST [MAP] [look]   raw renders (npy, linear light) -> painted, crisp webp; look: also RAW/r2/look-<MAP>.png
The renders are only the under-drawing. `paint` turns them into a 2D picture at final size: flat, clean-edged patches of colour,
clear light and shade planes, hard silhouettes with a darker contour. Clouds, sea, stars and lava light are drawn here directly.
The heavy loops are small C functions, built with the system compiler on first use."""
import ctypes, hashlib, os, subprocess, sys, tempfile
import numpy as np

C = r'''
#include <math.h>
#include <stdlib.h>
#include <string.h>
#define F float
static inline unsigned h3(int x,int y,int z,unsigned s){unsigned h=(unsigned)x*374761393u+(unsigned)y*668265263u+(unsigned)z*2147483647u+s*1274126177u;h=(h^(h>>13))*1274126177u;h^=h>>16;h*=2246822519u;return h^(h>>15);}
static inline F gr(unsigned h,F x,F y,F z){h&=15;F u=h<8?x:y,v=h<4?y:(h==12||h==14?x:z);return((h&1)?-u:u)+((h&2)?-v:v);}
static inline F fd(F t){return t*t*t*(t*(t*6-15)+10);}
static inline int wr(int a,int p){if(!p)return a;a%=p;return a<0?a+p:a;}
/* gradient noise, repeats every p cells in x when p > 0 */
static F pn(F x,F y,F z,int p,unsigned s){int i=(int)floorf(x),j=(int)floorf(y),k=(int)floorf(z);x-=i;y-=j;z-=k;F u=fd(x),v=fd(y),w=fd(z),r[8];int i0=wr(i,p),i1=wr(i+1,p);
 for(int q=0;q<8;q++)r[q]=gr(h3(q&1?i1:i0,j+((q>>1)&1),k+(q>>2),s),x-(q&1),y-((q>>1)&1),z-(q>>2));
 F a=r[0]+(r[1]-r[0])*u,b=r[2]+(r[3]-r[2])*u,c=r[4]+(r[5]-r[4])*u,d=r[6]+(r[7]-r[6])*u;a+=(b-a)*v;c+=(d-c)*v;return a+(c-a)*w;}
static F fb(F x,F y,F z,int p,int o,F g,int rid,unsigned s){F a=1,t=0,r=0,w=1;for(int i=0;i<o;i++){F q=pn(x,y,z,p,s+i*17);if(rid){q=1-fabsf(q)*1.6f;if(q<0)q=0;q*=q;r+=a*q*w;w=q*1.7f;if(w>1)w=1;}else r+=a*q;t+=a;a*=g;x*=2;y=y*2+3.1f;z=z*2+1.7f;p*=2;}return r/t;}
void fbm(long n,F*x,F*y,F*z,int p,int o,F g,int rid,unsigned s,F*out){
#pragma omp parallel for schedule(static)
 for(long i=0;i<n;i++)out[i]=fb(x[i],y[i],z[i],p,o,g,rid,s);}
/* cells: distance to the nearest and second nearest point, and an id */
void cells(long n,F*x,F*y,F*z,int p,unsigned s,F*d1,F*d2,F*id){
#pragma omp parallel for schedule(static)
 for(long q=0;q<n;q++){int i=(int)floorf(x[q]),j=(int)floorf(y[q]),k=(int)floorf(z[q]);F a=9,b=9,m=0;for(int c=-1;c<2;c++)for(int e=-1;e<2;e++)for(int f=-1;f<2;f++){unsigned h=h3(wr(i+c,p),j+e,k+f,s);F X=i+c+(h&1023)/1023.f-x[q],Y=j+e+((h>>10)&1023)/1023.f-y[q],Z=k+f+((h>>20)&1023)/1023.f-z[q],d=X*X+Y*Y+Z*Z;if(d<a){b=a;a=d;m=(h>>7&4095)/4095.f;}else if(d<b)b=d;}d1[q]=sqrtf(a);d2[q]=sqrtf(b);id[q]=m;}}
/* rain drops carve gullies and leave fans; wx: the field repeats in x. flow counts the passes */
void erode(int ny,int nx,F*H,F*flow,int wx,long drops,int life,F inertia,F cap,F ero,F dep,F minh,unsigned seed){
 unsigned r=seed;
#define RN (r=r*1664525u+1013904223u,(r>>8)/16777216.f)
 for(long d=0;d<drops;d++){F x=RN*(nx-2),y=RN*(ny-2),dx=0,dy=0,v=1,w=1,s=0;if(H[(int)y*nx+(int)x]<minh)continue;
  for(int t=0;t<life;t++){int i=(int)x,j=(int)y;F u=x-i,q=y-j;int i1=i+1;if(i1>=nx){if(!wx)break;i1-=nx;}F*a=H+j*nx+i,*b=H+j*nx+i1,*c=H+(j+1)*nx+i,*e=H+(j+1)*nx+i1;
   F gx=(*b-*a)*(1-q)+(*e-*c)*q,gy=(*c-*a)*(1-u)+(*e-*b)*u,h=(*a*(1-u)+*b*u)*(1-q)+(*c*(1-u)+*e*u)*q;
   dx=dx*inertia-gx*(1-inertia);dy=dy*inertia-gy*(1-inertia);F l=sqrtf(dx*dx+dy*dy);if(l<1e-9f)break;dx/=l;dy/=l;x+=dx;y+=dy;
   if(wx){if(x<0)x+=nx;if(x>=nx)x-=nx;}else if(x<1||x>nx-3)break;if(y<1||y>ny-3)break;
   int I=(int)x,J=(int)y;F U=x-I,Q=y-J;int I1=I+1<nx?I+1:0;F nh=(H[J*nx+I]*(1-U)+H[J*nx+I1]*U)*(1-Q)+(H[(J+1)*nx+I]*(1-U)+H[(J+1)*nx+I1]*U)*Q,dh=nh-h;
   F k=(-dh>.002f?-dh:.002f)*v*w*cap;flow[j*nx+i]+=w;
   if(s>k||dh>0){F m=dh>0?(dh<s?dh:s):(s-k)*dep;s-=m;*a+=m*(1-u)*(1-q);*b+=m*u*(1-q);*c+=m*(1-u)*q;*e+=m*u*q;}
   else{F m=(k-s)*ero;if(m>-dh)m=-dh;s+=m;for(int Y=-1;Y<=2;Y++)for(int X=-1;X<=2;X++){int yy=j+Y,xx=i+X;if(yy<0||yy>=ny)continue;if(xx<0||xx>=nx){if(!wx)continue;xx=wr(xx,nx);}F e2=(X-u)*(X-u)+(Y-q)*(Y-q);F g=e2<4?(1-e2/4)*.2f:0;H[yy*nx+xx]-=m*g;}}
   v=sqrtf(fmaxf(.01f,v*v-dh*2));if(v>4)v=4;w*=.985f;}}}
/* craters: list of x, y, radius, depth factor, softness (0 fresh .. 1 worn) in cells */
void craters(int ny,int nx,F*H,int wx,int n,F*c){for(int q=0;q<n;q++){F X=c[q*5],Y=c[q*5+1],R=c[q*5+2],D=c[q*5+3],S=c[q*5+4];int e=(int)(R*2.6f)+2;
 for(int j=(int)Y-e;j<=(int)Y+e;j++){if(j<0||j>=ny)continue;for(int i=(int)X-e;i<=(int)X+e;i++){int k=i;if(k<0||k>=nx){if(!wx)continue;k=wr(k,nx);}F a=atan2f(j-Y,i-X),d=sqrtf((i-X)*(i-X)+(j-Y)*(j-Y))/R;d*=1+.05f*sinf(a*3+q)+.03f*sinf(a*7+q*2);
  F in=d<1?(d*d-1)*(1-S*.3f):0,b=d<1?-.62f:-9;if(in<b)in=b+(in-b)*.12f;F w=.16f+S*.16f,rim=expf(-(d-1)*(d-1)/(d<1?w*w*.5f:w*w*2.6f))*.30f*(1-S*.45f);F ray=d>1?expf(-(d-1)*2.2f)*.10f*(1-S):0;H[j*nx+k]+=R*D*(in*.62f+rim+ray);}}}}
/* ---- clouds. Grid g holds the inside distance of many overlapping puffs */
typedef struct{int nx,ny,nz;F s;F*g;}G;
static inline F smp(const F*g,int nx,int ny,int nz,F x,F y,F z){if(x<0||y<0||z<0||x>nx-1.01f||y>ny-1.01f||z>nz-1.01f)return -60;int i=x,j=y,k=z;x-=i;y-=j;z-=k;const F*a=g+((long)k*ny+j)*nx+i,*b=a+(long)ny*nx;
 F p=(a[0]*(1-x)+a[1]*x)*(1-y)+(a[nx]*(1-x)+a[nx+1]*x)*y,q=(b[0]*(1-x)+b[1]*x)*(1-y)+(b[nx]*(1-x)+b[nx+1]*x)*y;return p*(1-z)+q*z;}
void puffs(int nx,int ny,int nz,F s,F*g,int n,F*p){for(long i=0;i<(long)nx*ny*nz;i++)g[i]=-60;
#pragma omp parallel for schedule(dynamic,4)
 for(int k=0;k<nz;k++)for(int q=0;q<n;q++){F X=p[q*4]/s,Y=p[q*4+1]/s,Z=p[q*4+2]/s,R=p[q*4+3]/s,E=R+30/s,dz=k-Z;if(dz*dz>E*E)continue;int j0=fmaxf(0,Y-E),j1=fminf(ny-1,Y+E),i0=fmaxf(0,X-E),i1=fminf(nx-1,X+E);
  for(int j=j0;j<=j1;j++){F*r=g+((long)k*ny+j)*nx;F m=dz*dz+(j-Y)*(j-Y);for(int i=i0;i<=i1;i++){F v=(R-sqrtf(m+(i-X)*(i-X)))*s;if(v>r[i])r[i]=v;}}}}
/* P: 0 noise amount, 1 noise size, 2 edge width, 3 density per px, 4-6 to the sun, 7-9 sun colour, 10-12 ambient top, 13-15 ambient low, 16-19 glow point + size, 20-22 glow colour, 23 step, 24 seed, 25 flash count, 26 clear foot y, 27 silver, then flashes x y z size r g b. y grows downwards. */
static inline F den(const F*g,int nx,int ny,int nz,F s,const F*P,F x,F y,F z,int o){F b=smp(g,nx,ny,nz,x/s,y/s,z/s);if(b<-P[0]-2)return 0;F f=1/P[1];F n=fb(x*f,y*f,z*f,0,o,.55f,0,(unsigned)P[24]);n=1-2.6f*fabsf(n);F d=(b+(n-.35f)*P[0])/P[2];if(P[26]>0){F q=(P[26]-y)/90;d*=q<0?0:q>1?1:q;}return d<0?0:d>1?1:d;}
void cloud(int nx,int ny,int nz,F s,F*g,F*P,int w,int h,F*out){
 int m=3,ax=nx/m+1,ay=ny/m+1,az=nz/m+1;long A=(long)ax*ay*az;F*T=malloc(A*4*3);F*U=T+A,*V=U+A;F M=m*s;
#pragma omp parallel for schedule(dynamic,2)
 for(int k=0;k<az;k++)for(int j=0;j<ay;j++)for(int i=0;i<ax;i++){long q=((long)k*ay+j)*ax+i;F x=i*M,y=j*M,z=k*M;T[q]=U[q]=V[q]=0;if(smp(g,nx,ny,nz,x/s,y/s,z/s)<-P[0]-14)continue;
  F st=5,t=0,a=0;for(int e=0;e<22;e++){t+=st;a+=den(g,nx,ny,nz,s,P,x+P[4]*t,y+P[5]*t,z+P[6]*t,2)*st;st*=1.14f;}T[q]=a*P[3];
  a=0;t=0;st=6;for(int e=0;e<9;e++){t+=st;a+=den(g,nx,ny,nz,s,P,x-t*.2f,y-t,z-t*.35f,2)*st;st*=1.3f;}U[q]=a*P[3];
  F X=P[16]-x,Y=P[17]-y,Z=P[18]-z,L=sqrtf(X*X+Y*Y+Z*Z)+1;a=0;for(int e=1;e<=12;e++){F r=e/13.f;a+=den(g,nx,ny,nz,s,P,x+X*r,y+Y*r,z+Z*r,1)*L/13;}V[q]=a*P[3];}
#pragma omp parallel for schedule(dynamic,4)
 for(int j=0;j<h;j++)for(int i=0;i<w;i++){F tr=1,c[3]={0,0,0},z=(h3(i,j,1,7)&255)/255.f*P[23];F x=i+.5f,y=j+.5f;
  while(z<nz*s&&tr>.004f){F b=smp(g,nx,ny,nz,x/s,y/s,z/s);if(b<-P[0]-2){F sk=(-P[0]-b)*.7f;z+=sk>P[23]?sk:P[23];continue;}F d=den(g,nx,ny,nz,s,P,x,y,z,6);if(d>.004f){
    F t=smp(T,ax,ay,az,x/M,y/M,z/M),u=smp(U,ax,ay,az,x/M,y/M,z/M),v=smp(V,ax,ay,az,x/M,y/M,z/M);if(t<0)t=u=v=0;
    F li=expf(-t)+.42f*expf(-t*.28f)+.16f*expf(-t*.08f),am=.22f+.78f*expf(-u*.45f),pw=1-.55f*expf(-(b+P[0]*.4f>0?b+P[0]*.4f:0)*.09f);
    F X=P[16]-x,Y=P[17]-y,Z=P[18]-z,q=X*X+Y*Y+Z*Z,gl=P[19]*P[19]/(q+P[19]*P[19]*.25f)*(expf(-v*.35f)+.35f*expf(-v*.07f));
    F a=1-expf(-d*P[3]*P[23]);F up=P[26]>0?0:0;(void)up;F hh=y/h;for(int e=0;e<3;e++){F col=P[7+e]*li*pw+(P[10+e]*(1-hh)+P[13+e]*hh)*am+P[20+e]*gl;for(int f=0;f<(int)P[25];f++){const F*Q=P+28+f*7;F r=(Q[0]-x)*(Q[0]-x)+(Q[1]-y)*(Q[1]-y)+(Q[2]-z)*(Q[2]-z);col+=Q[4+e]*Q[3]*Q[3]/(r+Q[3]*Q[3]*.3f)*expf(-sqrtf(r)/Q[3]*.9f);}c[e]+=tr*a*col;}tr*=1-a;}z+=P[23];}
  F*o=out+((long)j*w+i)*4;o[0]=c[0];o[1]=c[1];o[2]=c[2];o[3]=1-tr;}
 free(T);}
/* ---- painter's finish. a: h*w*4 floats 0..1, straight alpha; wx: repeats in x */
static inline int cl(int v,int n){return v<0?0:v>=n?n-1:v;}
/* every pixel takes the mean of the calmest of eight wedges around it: grain goes, edges stay hard */
void wedge(int h,int w,const F*a,F*o,F r,F q,int wx){int R=(int)ceilf(r);
#pragma omp parallel for schedule(dynamic,8)
 for(int y=0;y<h;y++)for(int x=0;x<w;x++){F S[8][5];F V[8];memset(S,0,sizeof S);memset(V,0,sizeof V);const F*c=a+((long)y*w+x)*4;o[((long)y*w+x)*4+3]=c[3];if(c[3]<=0){for(int k=0;k<3;k++)o[((long)y*w+x)*4+k]=c[k];continue;}
  for(int j=-R;j<=R;j++)for(int i=-R;i<=R;i++){F d=i*i+j*j;if(d>r*r+.3f)continue;const F*p=a+((long)cl(y+j,h)*w+(wx?wr(x+i,w):cl(x+i,w)))*4;F g=expf(-d/(r*r)*1.4f)*(p[3]+1e-4f),l=p[0]*.3f+p[1]*.55f+p[2]*.15f;
   int s=d<.5f?-1:((int)floorf((atan2f(j,i)+3.1416f)/.7854f))&7;for(int e=(s<0?0:s);e<=(s<0?7:s);e++){S[e][0]+=p[0]*g;S[e][1]+=p[1]*g;S[e][2]+=p[2]*g;S[e][3]+=g;S[e][4]+=l*g;V[e]+=l*l*g;}}
  F t=0,m[3]={0,0,0};for(int e=0;e<8;e++){F g=S[e][3];if(g<1e-5f)continue;F v=V[e]/g-(S[e][4]/g)*(S[e][4]/g);if(v<0)v=0;F k=1/(1+powf(v*2200,q));k+=1e-9f;for(int b=0;b<3;b++)m[b]+=S[e][b]/g*k;t+=k;}
  for(int b=0;b<3;b++)o[((long)y*w+x)*4+b]=m[b]/t;}}
/* shock filter: pushes every soft ramp towards a step, so enlarged edges become drawn edges */
void shock(int h,int w,F*a,int n,F amt,int wx){F*t=malloc((long)h*w*16);F*L=malloc((long)h*w*4);for(int it=0;it<n;it++){
#pragma omp parallel for
 for(long i=0;i<(long)h*w;i++)L[i]=a[i*4]*.3f+a[i*4+1]*.55f+a[i*4+2]*.15f;
 memcpy(t,a,(long)h*w*16);
#pragma omp parallel for schedule(static)
 for(int y=1;y<h-1;y++)for(int x=0;x<w;x++){int l=wx?wr(x-1,w):cl(x-1,w),r=wx?wr(x+1,w):cl(x+1,w);long q=(long)y*w;const F*u=L+q-w,*m=L+q,*d=L+q+w;
  F lap=(u[l]+u[r]+d[l]+d[r])*.0625f*2+(u[x]+d[x]+m[l]+m[r])*.125f-m[x]*1.f;F s=lap*40;if(s>1)s=1;if(s<-1)s=-1;s*=amt;
  long N[4]={q+l,q+r,q-w+x,q+w+x};for(int k=0;k<4;k++){F c=t[(q+x)*4+k],A=t[N[0]*4+k]-c,B=t[N[1]*4+k]-c,C=t[N[2]*4+k]-c,D=t[N[3]*4+k]-c;
   F hi=fmaxf(fmaxf(A,B),fmaxf(fmaxf(C,D),0)),lo=fminf(fminf(A,B),fminf(fminf(C,D),0));a[(q+x)*4+k]=c+(s>0?s*lo:-s*hi);}}}
 free(t);free(L);}
/* billows: spheres x,y,z,r + parent centre x,y,r. The nearest one wins; o = small normal(3), big normal(3), height, depth inside */
void billow(int h,int w,int n,const F*p,F*o,const F*wxp,const F*wyp){
#pragma omp parallel for schedule(dynamic,8)
 for(int y=0;y<h;y++){F*q=o+(long)y*w*8;for(int x=0;x<w;x++){q[x*8+6]=-1e9f;q[x*8+7]=-1e9f;}for(int k=0;k<n;k++){const F*s=p+k*7;if(fabsf(y-s[1])>s[3]+26)continue;int a=fmaxf(0,s[0]-s[3]-26),b=fminf(w-1,s[0]+s[3]+26);
  for(int x=a;x<=b;x++){F X=x+wxp[(long)y*w+x]-s[0],Y=y+wyp[(long)y*w+x]-s[1],d=X*X+Y*Y,in=s[3]-sqrtf(d);F*e=q+x*8;if(in>e[7])e[7]=in;if(in<0)continue;F z=sqrtf(s[3]*s[3]-d),H=s[2]+z;if(H<=e[6])continue;e[6]=H;e[0]=X/s[3];e[1]=Y/s[3];e[2]=z/s[3];
   F U=(x+wxp[(long)y*w+x]*.6f-s[4])/s[6],Vv=(y+wyp[(long)y*w+x]*.6f-s[5])/s[6],g=U*U+Vv*Vv;F f=g>.96f?sqrtf(.96f/g):1;U*=f;Vv*=f;e[3]=U;e[4]=Vv;e[5]=sqrtf(1-U*U-Vv*Vv);}}}}
'''
_lib = None


def lib():
    global _lib
    if _lib is None:
        d = os.path.join(tempfile.gettempdir(), f'lib06-{os.getuid()}'); os.makedirs(d, mode=0o700, exist_ok=True); so = f'{d}/{hashlib.sha1(C.encode()).hexdigest()[:12]}.so'
        if not os.path.exists(so): open(so[:-3] + '.c', 'w').write(C); subprocess.check_call(['cc', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-shared', '-fPIC', so[:-3] + '.c', '-o', so, '-lm'])
        _lib = ctypes.CDLL(so)
    return _lib


_p = lambda a: a.ctypes.data_as(ctypes.c_void_p)
f32 = lambda a: np.ascontiguousarray(a, np.float32)
_f = ctypes.c_float


def fbm(X, Y, Z=0, period=0, octv=6, gain=.5, ridged=False, seed=1):
    """Gradient noise, about -.5 .. .5 (ridged: 0 .. 1). Coordinates in cells; period = cells per tile in x (0: no repeat)."""
    X, Y, Z = (f32(a) for a in np.broadcast_arrays(X, Y, Z)); o = np.empty_like(X); lib().fbm(ctypes.c_long(X.size), _p(X), _p(Y), _p(Z), period, octv, _f(gain), int(ridged), seed, _p(o)); return o


def cells(X, Y, Z=0, period=0, seed=1):
    X, Y, Z = (f32(a) for a in np.broadcast_arrays(X, Y, Z)); a, b, c = (np.empty_like(X) for _ in range(3)); lib().cells(ctypes.c_long(X.size), _p(X), _p(Y), _p(Z), period, seed, _p(a), _p(b), _p(c)); return a, b, c


def erode(H, drops, wrap=False, life=70, inertia=.12, cap=5.0, ero=.35, dep=.25, minh=-1e9, seed=5):
    H = f32(H).copy(); fl = np.zeros_like(H); lib().erode(H.shape[0], H.shape[1], _p(H), _p(fl), int(wrap), ctypes.c_long(drops), life, _f(inertia), _f(cap), _f(ero), _f(dep), _f(minh), seed); return H, fl


def craters(H, c, wrap=True): H = f32(H).copy(); c = f32(c); lib().craters(H.shape[0], H.shape[1], _p(H), int(wrap), len(c), _p(c)); return H


def cloud(puffs, w, h, depth, params, grid=2.5):
    """Light through a cloud made of puffs (x, y, z, r in px, y down, z away). Returns premultiplied linear RGBA."""
    n = [int(a / grid) + 2 for a in (w, h, depth)]; g = np.empty((n[2], n[1], n[0]), np.float32); p = f32(puffs); lib().puffs(*n, _f(grid), _p(g), len(p), _p(p)); P = f32(params); o = np.empty((h, w, 4), np.float32); lib().cloud(*n, _f(grid), _p(g), _p(P), w, h, _p(o)); return o


def blur(a, s, wrap=False):
    """Gaussian blur of an (h, w, c) picture; wrap keeps the left and right edge matching."""
    h, w = a.shape[:2]; m = int(s * 3) + 1; p = np.pad(a, ((m, m), (0, 0) if wrap else (m, m), (0, 0)), mode='edge')
    fy = np.fft.fftfreq(p.shape[0])[:, None, None]; fx = np.fft.rfftfreq(p.shape[1])[None, :, None]
    q = np.fft.irfft2(np.fft.rfft2(p, axes=(0, 1)) * np.exp(-2 * (np.pi * s) ** 2 * (fx ** 2 + fy ** 2)), s=p.shape[:2], axes=(0, 1)).astype(np.float32); return q[m:m + h, 0 if wrap else m:][:, :w]


def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
def lin(c): c = np.asarray(c, np.float32); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def hexl(s): return lin([int(s[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def film(c, exposure=1.0):
    """Filmic curve: deep but not crushed shadows, soft shoulder; very bright colours drift to white like on film."""
    c = np.maximum(c, 0) * exposure; m = c.max(-1, keepdims=True); c = c + np.clip((m - 1.5) * .06, 0, 2) * np.array([1, .85, .55], np.float32)
    x = c * .8; return srgb(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14))


def seamless(a, m):
    """The render is m px wider on both sides: blend that margin over the seam and cut it off."""
    if not m: return a
    w = a.shape[1] - 2 * m; o = a[:, m:m + w].copy(); t = np.linspace(.5, 1, m, dtype=np.float32)[None, :, None]; t = t * t * (3 - 2 * t)
    o[:, :m] = a[:, m:2 * m] * t + a[:, m + w:] * (1 - t); r = t[:, ::-1]; o[:, -m:] = a[:, w:m + w] * r + a[:, :m] * (1 - r); return o


def bloom(a, th, amount, sizes=(3, 9, 26), wrap=True):
    """Glow around hot pixels of a premultiplied layer; it also spreads over the transparent part."""
    b = np.minimum(np.maximum(a[..., :3] - th, 0), 8); g = sum(blur(b, s, wrap) for s in sizes) * amount / len(sizes); o = a.copy(); o[..., :3] += np.maximum(g, 0)
    return o, np.maximum(g, 0)


def out8(a, exposure=1.0, glow=None):
    """Premultiplied linear RGBA -> straight 8 bit sRGB. Glow over nothing becomes a soft coloured veil."""
    al = np.clip(a[..., 3:], 0, 1); c = a[..., :3]
    if glow is not None: v = np.clip(film(glow, exposure).max(-1, keepdims=True) * 1.05, 0, 1); al2 = 1 - (1 - al) * (1 - v)
    else: al2 = al
    rgb = film(c / np.maximum(al2, 1e-3) if glow is None else (c / np.maximum(al, 1e-3)) * al / np.maximum(al2, 1e-3) + 0, exposure)
    if glow is not None: rgb = rgb * (al / np.maximum(al2, 1e-3)) + film(glow / np.maximum(v, .02), exposure) * (1 - al / np.maximum(al2, 1e-3)); rgb = np.where(al > .995, film(c, exposure), rgb)
    return (np.concatenate([np.clip(rgb, 0, 1), al2], -1) * 255 + .5).astype(np.uint8)


# ---------------------------------------------------------------- the painter's finish (display values 0..1, straight alpha)
def smooth(x, a, b): t = np.clip((np.asarray(x, np.float32) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rgb(s): return np.array([int(s[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
def lum(a): return a[..., 0] * .3 + a[..., 1] * .55 + a[..., 2] * .15


def ramp(v, *stops):
    """Colour along 0..1 through (place, '#hex') stops."""
    return np.stack([np.interp(v, [a for a, _ in stops], [rgb(b)[i] for _, b in stops]) for i in range(3)], -1).astype(np.float32)


def steps(v, n, soft=.18, jitter=0):
    """A smooth ramp becomes n tones with narrow passages between them: the planes of a painted form."""
    q = np.clip(v + jitter, 0, 1) * n; f = np.floor(q); return np.clip((f + smooth(q - f, .5 - soft, .5 + soft)) / n, 0, 1)


def enlarge(a, w, h):
    """Premultiplied resampling, back to straight alpha."""
    from PIL import Image
    al = np.clip(a[..., 3], 0, 1); g = lambda c: np.asarray(Image.fromarray(np.ascontiguousarray(c, np.float32), 'F').resize((w, h), Image.LANCZOS))
    A = np.clip(g(al), 0, 1); return np.stack([np.clip(g(a[..., i] * al) / np.maximum(A, 1e-3), 0, 1) for i in range(3)] + [A], -1).astype(np.float32)


def local(a, s, k, wrap=True):
    """Local contrast: how far each patch stands off its surroundings, without halos at the silhouette."""
    A = a[..., 3:]; m = np.concatenate([a[..., :3] * A, A], -1); b = blur(m, s, wrap); b = b[..., :3] / np.maximum(b[..., 3:], 1e-3); d = lum(a) - lum(b); o = a.copy()
    o[..., :3] = np.clip(a[..., :3] + (np.tanh(d * 5) / 5 * k)[..., None] * (.35 + .65 * a[..., :3] / np.maximum(lum(a)[..., None], .06)), 0, 1); return o


def paint(a, r=3.2, big=1.1, small=.9, hard=4, tones=0, wrap=True, contour=.55):
    """Straight RGBA at final size -> flat clean patches, hard edges, clear planes, a darker line of the own colour along the silhouette."""
    h, w = a.shape[:2]; a = f32(a).copy(); a[..., 3] = smooth(a[..., 3], .22, .78); a = local(a, 26, big, wrap); a = f32(local(a, 5, small, wrap)); o = np.empty_like(a); lib().wedge(h, w, _p(a), _p(o), _f(r), _f(4.0), int(wrap))
    if tones: l = lum(o); o[..., :3] *= (np.maximum(steps(l, tones, .24), .01) / np.maximum(l, .01) * .55 + .45)[..., None].clip(.5, 1.7)
    o = f32(o); al = o[..., 3].copy(); lib().shock(h, w, _p(o), hard, _f(.5), int(wrap)); o[..., :3] = o[..., :3] * .45 + blur(o[..., :3], .6, wrap) * .55; o[..., 3] = al; o = local(o, 1.4, .8, wrap)  # hard, but without stairs
    if contour: e = np.clip(blur(al[..., None], 1.5, wrap)[..., 0], 0, 1); o[..., :3] *= (1 - contour * smooth(1 - e, .06, .42) * (al > 0))[..., None]
    return np.clip(o, 0, 1)


def over(d, s, x=0, y=0, wrap=True):
    """Lay straight-alpha s over d at x, y."""
    H, W = d.shape[:2]; y0, y1 = max(0, y), min(H, y + s.shape[0]); s = s[y0 - y:y1 - y]; ix = np.arange(x, x + s.shape[1])
    if wrap: ix %= W
    else: k = (ix >= 0) & (ix < W); s = s[:, k]; ix = ix[k]
    t = d[y0:y1][:, ix]; A = s[..., 3:]; B = t[..., 3:] * (1 - A); al = A + B; d[y0:y1, ix] = np.concatenate([(s[..., :3] * A + t[..., :3] * B) / np.maximum(al, 1e-4), al], -1); return d


def billows(puffs, w, h, seed, light, tones, glow=None, rough=1.0, planes=6, ss=2, low=None):
    """Clouds as an illustrator paints them: heaped round forms, each with a lit side, a half tone and a cool shadow, and a clean torn edge.
    puffs: x, y, z, r, parent x, y, r. light: direction towards the light (x, y, z; y down, z to the viewer). glow: x, y, size, colour of a fire below."""
    from PIL import Image
    W, H = w * ss, h * ss; p = f32(puffs).copy(); p[:, :7] *= ss; Y, X = np.mgrid[0:H, 0:W].astype(np.float32) / ss; n1 = lambda s, k: fbm(X / s, Y / s, k, octv=5, gain=.55, seed=seed + k)
    dx, dy = ((n1(46, 1) * 26 + n1(9, 3) * 5) * rough * ss, (n1(46, 2) * 26 + n1(9, 4) * 5) * rough * ss); o = np.empty((H, W, 8), np.float32); lib().billow(H, W, len(p), _p(p), _p(o), _p(f32(dx)), _p(f32(dy)))
    L = np.array(light, np.float32); L /= np.linalg.norm(L); a = o[..., 0] * L[0] + o[..., 1] * L[1] + o[..., 2] * L[2]; b = o[..., 3] * L[0] + o[..., 4] * L[1] + o[..., 5] * L[2]; g = n1(60, 6)
    v = np.clip(.50 + .30 * a + .34 * b + g * .22 - .10 * (1 - o[..., 2]) ** 2, 0, 1); v = steps(v, planes, .30, n1(5, 7) * .05); c = ramp(v, *tones); al = np.clip(o[..., 7] / ss * 1.2 + .5, 0, 1)
    if low is not None: c = c * (1 - low[1] * smooth(Y, *low[2:]))[..., None] + rgb(low[0]) * (low[1] * smooth(Y, *low[2:]))[..., None]
    if glow is not None: gx, gy, gs, gc, ga = glow; d = np.hypot(X - gx, (Y - gy)); f = np.clip(.55 + .6 * (o[..., 0] * (gx - X) + o[..., 1] * (gy - Y)) / (d + 1) + .15 * o[..., 2], 0, 1); f = steps(np.clip(f * np.exp(-(d / gs) ** 1.4) * 1.5, 0, 1), planes, .3); c = c * (1 - (f * ga)[..., None] * .75) + rgb(gc) * (f * ga)[..., None]
    q = np.concatenate([np.clip(c, 0, 1), al[..., None]], -1); q[..., :3] *= q[..., 3:]; q = q.reshape(h, ss, w, ss, 4).mean((1, 3)); q[..., :3] /= np.maximum(q[..., 3:], 1e-4); return q


def heap(r, seeds, n=(9, 8), k=(.52, .46), up=.55, flat=None):
    """Grow round puffs on puffs. seeds: x, y, z, r. up: how much they like to sit on the upper side."""
    out = [[x, y, z, q, x, y, q * 1.5] for x, y, z, q in seeds]; lv = [list(s) for s in seeds]
    for m, f in zip(n, k):
        nx = []
        for x, y, z, q in lv:
            for _ in range(m):
                t = r.uniform(0, 2 * np.pi); d = q * r.uniform(.55, 1.0); a, b = x + np.cos(t) * d, y + np.sin(t) * d * .92 - q * .15 * up
                if flat is not None and b > flat + q * .1: continue
                e = q * f * r.uniform(.55, 1.15); nx.append([a, b, z + r.uniform(.1, .75) * q, e]); out.append([a, b, nx[-1][2], e, x, y, q * 1.25])
        lv = nx
    return np.array(out, np.float32)


def load(raw, n):
    """A raw render as display values with straight alpha."""
    a = np.load(f'{raw}/{n}.npy').astype(np.float32); al = np.clip(a[..., 3:], 0, 1); return np.concatenate([film(a[..., :3] / np.maximum(al, 1e-3)), al], -1).astype(np.float32)


# ---------------------------------------------------------------- composite and files
RANGES = [(.86, .62), (.96, .56), (1.06, .48)]
# picture sizes: at least one pixel per device pixel on an upright 3x phone
SKY = (2560, 1600); LANDS = {'1': (3072, 1120), '2': (3072, 1000), '3': (3072, 880)}


def img(a):
    from PIL import Image
    return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))


def look(sky, lands, W, H, U=None, line=None, off=0.0, lift=(0, 0, 0), sun=.5):
    """The scenery as the battle places it: landscape by default, upright with U, line and lift."""
    from PIL import Image
    U = U or H; line = line or H * .58; T = line * 1.1 if lift[0] else H; s = max(W / sky.width, T / sky.height) * 1.06; k = sky.resize((round(sky.width * s), round(sky.height * s)), Image.LANCZOS); V = Image.new('RGBA', (W, H)); V.paste(k.convert('RGBA'), (round(min(0, max(W - k.width, W * (.7 if lift[0] else .5) - sun * k.width))), round((T - k.height) / 2)))
    for (b, t), im, l in zip(RANGES, lands, lift):
        h = round(U * t); w = round(im.width * h / im.height); im = im.resize((w, h), Image.LANCZOS); x = (W // 2 - w // 2 + round(off * w)) % w - w; y = round(line + U * (b + .06 - .58 - l) - h)
        while x < W: V.alpha_composite(im, (max(x, 0), max(0, y)), (max(-x, 0), max(0, -y))); x += w
    return V.convert('RGB')


def pack(raw, dest, only='', show=False):
    from PIL import Image
    import importlib
    for m, mod in (('VOLCANO_ISLAND', 'scene_volcano'), ('MOON_BASE', 'scene_moon')):
        if only and only != m: continue
        p = importlib.import_module(mod).picture(raw); ims = {k: img(v) for k, v in p.items()}; tot = {}
        for k, im in ims.items(): n = f'sky-{m}' if k == 'sky' else f'land-{m}-{k}'; im.save(f'{dest}/{n}.webp', quality=88, method=6, alpha_quality=95); tot[n] = os.path.getsize(f'{dest}/{n}.webp') // 1024
        L = [ims[k] for k in '123']; look(ims['sky'], L, 1600, 900).resize((960, 540), Image.LANCZOS).save(f'{dest}/map-{m}.webp', quality=88, method=6); tot['map'] = os.path.getsize(f'{dest}/map-{m}.webp') // 1024
        if show: os.makedirs(f'{raw}/r2', exist_ok=True); look(ims['sky'], L, 1179, 1700, 1710, 1535, 0, (.30, .20, .15), .69).save(f'{raw}/r2/look-{m}.png'); look(ims['sky'], L, 1920, 1080).save(f'{raw}/r2/wide-{m}.png')
        print(m, tot, sum(tot.values()), flush=True)


if __name__ == '__main__': sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); pack(sys.argv[1], sys.argv[2], next((a for a in sys.argv[3:] if a.isupper()), ''), 'look' in sys.argv)
