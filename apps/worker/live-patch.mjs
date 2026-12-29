// What the live server has on top of the bundle of commit 141fc3e (sha256 75da707a…). Result: sha256 add48c6e…. The same changes are in src and packages; a full upload of dist/worker.js replaces all of this.
export const patch=[
['t.x=D(Math.round(\na),20,this.w.terrain.width-20),t.y=Math.round(o),t.tilt','let B=this.beside(t,a,o,r);t.x=B?B.x:D(Math.round(a),20,this.w.terrain.width-20),t.y=B?B.y:Math.round(o),t.tilt'],
['l.vx=Math.sign(t.x-c)*40}explode(','l.vx=B?0:Math.sign(t.x-c)*40}beside(e,t,n,r){let{terrain:a,tanks:o,hazardY:u,mapId:c}=this.w,l=o.filter(N=>N!==e&&N.alive),p=(N,R)=>l.find(C=>Math.abs(C.x-N)<50&&Math.abs(C.y-R)<60),m=p(t,n);if(!m)return null;let v=Math.sign(e.x-m.x)||1,w=Math.min(.6,Ke(Oe[c].slideAngle));for(let N=52;N<=170;N+=6)for(let R of[v,-v]){let C=Math.round(m.x+R*N);if(!(C<20||C>a.width-20))for(let L=60;L>=-40;L-=10){if(!r(C,m.y-L))continue;let U=He(a,C,a.scanDown(C,m.y-L));if(U-m.y<90&&U<u-12&&r(C,U)&&Math.abs(Be(a,C,U))<=w&&!p(C,U))return{x:C,y:Math.round(U)};break}}return null}explode('],
['setHeader:(h,p)=>l.set(h,p),end:h=>{c=new Response(\nh,{headers:l,encodeBody:"manual"})}','setHeader:(h,p)=>{h!=="content-encoding"&&l.set(h,p)},end:h=>{c=new Response(new Response(h).body.pipeThrough(new DecompressionStream("gzip")),{headers:l})}'],
['headers:o,encodeBody:a.headers.has("content-encoding")?"manual":"automatic"})','headers:o})'],
];
