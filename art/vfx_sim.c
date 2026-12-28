// Hot loops of the smoke and fire simulation in vfx.py (built by it with gcc). Grids are [z][y][x]: z up, y into the picture.
#include <math.h>
#include <stdlib.h>
#include <string.h>
typedef float F;
#define AT(a,i,j,k) (a)[((size_t)(k)*ny+(j))*nx+(i)]
static inline int ci(int v,int n){return v<0?0:v>=n?n-1:v;}
static inline F tri(const F*a,int nx,int ny,int nz,F x,F y,F z,F*lo,F*hi){
  x=x<0?0:x>nx-1.001f?nx-1.001f:x;y=y<0?0:y>ny-1.001f?ny-1.001f:y;z=z<0?0:z>nz-1.001f?nz-1.001f:z;
  int i=(int)x,j=(int)y,k=(int)z;F u=x-i,v=y-j,w=z-k;const F*p=&AT(a,i,j,k);size_t Y=nx,Z=(size_t)nx*ny;
  F c[8]={p[0],p[1],p[Y],p[Y+1],p[Z],p[Z+1],p[Z+Y],p[Z+Y+1]};
  if(lo){F l=c[0],h=c[0];for(int q=1;q<8;q++){if(c[q]<l)l=c[q];if(c[q]>h)h=c[q];}*lo=l;*hi=h;}
  F a0=c[0]+(c[1]-c[0])*u,a1=c[2]+(c[3]-c[2])*u,a2=c[4]+(c[5]-c[4])*u,a3=c[6]+(c[7]-c[6])*u;
  a0+=(a1-a0)*v;a2+=(a3-a2)*v;return a0+(a2-a0)*w;}
/* MacCormack advection with a clamp: keeps the curls crisp where the plain method smears them */
void advect(F*out,const F*a,const F*u,const F*v,const F*w,int nx,int ny,int nz,F dt,F sh){
  /* sh: the grid slides by a part of a cell, back again in the next step. Without it still planes stay sharper and show as a seam */
  size_t N=(size_t)nx*ny*nz;F*f=malloc(N*4);
  #pragma omp parallel for
  for(int k=0;k<nz;k++)for(int j=0;j<ny;j++)for(int i=0;i<nx;i++){size_t e=((size_t)k*ny+j)*nx+i;f[e]=tri(a,nx,ny,nz,i-dt*u[e]+sh,j-dt*v[e]+sh,k-dt*w[e]+sh,0,0);}
  #pragma omp parallel for
  for(int k=0;k<nz;k++)for(int j=0;j<ny;j++)for(int i=0;i<nx;i++){size_t e=((size_t)k*ny+j)*nx+i;F l,h;
    F b=tri(f,nx,ny,nz,i+dt*u[e]-sh,j+dt*v[e]-sh,k+dt*w[e]-sh,0,0);tri(a,nx,ny,nz,i-dt*u[e]+sh,j-dt*v[e]+sh,k-dt*w[e]+sh,&l,&h);
    F r=f[e]+.5f*(a[e]-b);out[e]=r<l?l:r>h?h:r;}
  free(f);}
void confine(F*u,F*v,F*w,int nx,int ny,int nz,F eps){
  size_t N=(size_t)nx*ny*nz,Y=nx,Z=(size_t)nx*ny;F*cx=calloc(N,4),*cy=calloc(N,4),*cz=calloc(N,4),*m=calloc(N,4);
  #pragma omp parallel for
  for(int k=1;k<nz-1;k++)for(int j=1;j<ny-1;j++)for(int i=1;i<nx-1;i++){size_t e=((size_t)k*ny+j)*nx+i;
    cx[e]=.5f*(w[e+Y]-w[e-Y]-v[e+Z]+v[e-Z]);cy[e]=.5f*(u[e+Z]-u[e-Z]-w[e+1]+w[e-1]);cz[e]=.5f*(v[e+1]-v[e-1]-u[e+Y]+u[e-Y]);m[e]=sqrtf(cx[e]*cx[e]+cy[e]*cy[e]+cz[e]*cz[e]);}
  #pragma omp parallel for
  for(int k=2;k<nz-2;k++)for(int j=2;j<ny-2;j++)for(int i=2;i<nx-2;i++){size_t e=((size_t)k*ny+j)*nx+i;
    F a=m[e+1]-m[e-1],b=m[e+Y]-m[e-Y],c=m[e+Z]-m[e-Z],l=eps/(sqrtf(a*a+b*b+c*c)+1e-4f);a*=l;b*=l;c*=l;
    u[e]+=b*cz[e]-c*cy[e];v[e]+=c*cx[e]-a*cz[e];w[e]+=a*cy[e]-b*cx[e];}
  free(cx);free(cy);free(cz);free(m);}
/* light left after passing the smoke towards a far light at (lx,ly,lz), lz>0 */
void shadow(F*t,const F*s,int nx,int ny,int nz,F lx,F ly,F lz){
  F ds=1/lz,ax=lx*ds,ay=ly*ds;size_t Z=(size_t)nx*ny;memset(t+Z*(nz-1),0,Z*4);
  for(int k=nz-2;k>=0;k--){const F*T=t+Z*(k+1),*S=s+Z*(k+1);F*o=t+Z*k;
    #pragma omp parallel for
    for(int j=0;j<ny;j++)for(int i=0;i<nx;i++){F x=i+ax,y=j+ay;if(x<0||y<0||x>nx-1.01f||y>ny-1.01f){o[j*nx+i]=0;continue;}
      int a=x,b=y;F u=x-a,v=y-b;size_t e=b*nx+a;F q=0;
      const F W[4]={(1-u)*(1-v),u*(1-v),(1-u)*v,u*v};const size_t E[4]={e,e+1,e+nx,e+nx+1};for(int c=0;c<4;c++)q+=W[c]*(T[E[c]]+S[E[c]]*ds);o[j*nx+i]=q;}}}
/* straight look along +y. s: extinction, l: 3 light volumes already multiplied by albedo, e: 3 emission volumes; out is W*H*4, colour premultiplied and linear */
void march(F*out,int W,int H,const F*s,const F*l,const F*em,int nx,int ny,int nz){
  size_t N=(size_t)nx*ny*nz;
  #pragma omp parallel for schedule(dynamic,4)
  for(int q=0;q<H;q++)for(int p=0;p<W;p++){F x=(p+.5f)*nx/W-.5f,z=nz-1-((q+.5f)*nz/H-.5f),T=1,c[3]={0,0,0};
    for(F y=.25f;y<ny-1&&T>.004f;y+=.5f){F d=tri(s,nx,ny,nz,x,y,z,0,0);F E0=tri(em,nx,ny,nz,x,y,z,0,0);if(d<1e-4f&&E0<1e-4f)continue;
      F a=1-expf(-d*.5f),k=d>1e-4f?a/d:.5f;
      for(int m=0;m<3;m++)c[m]+=T*(tri(l+N*m,nx,ny,nz,x,y,z,0,0)*a+(m?tri(em+N*m,nx,ny,nz,x,y,z,0,0):E0)*k);T*=1-a;}
    F*o=out+((size_t)q*W+p)*4;o[0]=c[0];o[1]=c[1];o[2]=c[2];o[3]=1-T;}}
