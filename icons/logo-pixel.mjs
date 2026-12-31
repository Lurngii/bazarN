import fs from "fs";import zlib from "zlib";const S=process.argv[2],N=48;
const hx=s=>s.split(",").map(h=>[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)));
const C={moss:hx("10220a,24480f,3f7a17,68a824,a5d83c,dcf57a"),wood:hx("1f1208,45290f,6f461b,9c6a2c,c99646,ecc97c"),steel:hx("0a1730,143465,2257a0,3f84d0,74b4f0,c6e8ff"),rust:hx("1a1110,3c2723,64443a,8e6757,b8927c,e3c6b0"),tip:hx("4a1006,7a1c08,b4380e,ee6a1e,ff9c40,ffd080"),gold:hx("4a2600,8c4c04,cc8010,f8b424,ffdc58,fff6bc"),dark:hx("030507,070b0e,0b1115,10181d,18232a,22323a"),glow:hx("a82c04,e85c08,ff9414,ffc83c,ffee90,ffffff"),ball:hx("1f5a35,4c9850,94cc7c,d4f0b8,f4ffe4,ffffff"),iris:hx("5a0c04,a82408,e05010,ff8a20,ffbc40,ffe890"),cut:hx("6f461b,9c6a2c,c99646,ecc97c,f8e0a4,fff2cc")};
const h=(x,y,k=0)=>{let n=Math.imul(x+k*31,374761393)^Math.imul(y,668265263);n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967296};
const cl=(v,a,b)=>Math.min(b,Math.max(a,v));
function canvas(bg){const px=Array.from({length:N*N},()=>null);const g={px};
const paint=(inside,ramp,{bev=4,tex=.5,base=.5,line=true,flat=false,k=0}={})=>{const m=new Uint8Array(N*N);for(let y=0;y<N;y++)for(let x=0;x<N;x++)m[y*N+x]=inside(x+.5,y+.5)?1:0;const at=(x,y)=>x<0||y<0||x>=N||y>=N?inside(x+.5,y+.5):m[y*N+x];
for(let y=0;y<N;y++)for(let x=0;x<N;x++){if(!m[y*N+x])continue;let gx=0,gy=0,w=0;for(let j=-bev;j<=bev;j++)for(let i=-bev;i<=bev;i++){const d=i*i+j*j;if(d>bev*bev||!d)continue;if(!at(x+i,y+j)){const q=1/d;gx+=i*q;gy+=j*q;w+=q}}
const l=Math.hypot(gx,gy)||1;const li=w?(-gx*.55-gy*.83)/l*Math.min(1,w*.55):0;let t=base+li*.42-(y/N-.5)*.12+(h(x,y,k)-.5)*tex*.4;const edge=!at(x-1,y)||!at(x+1,y)||!at(x,y-1)||!at(x,y+1);if(flat)t=base;let i=cl(Math.round(t*5),1,5);if(line&&edge)i=(!at(x,y+1)||!at(x+1,y))?0:cl(i-2,0,1);px[y*N+x]=C[ramp][i]}};
g.el=(cx,cy,rx,ry,r,o)=>paint((x,y)=>((x-cx)/rx)**2+((y-cy)/ry)**2<=1,r,o);
g.po=(p,r,o)=>paint((x,y)=>{let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const[a,b]=p[i],[d,e]=p[j];if((b>y)!==(e>y)&&x<(d-a)*(y-b)/(e-b)+a)c=!c}return c},r,o);
g.li=(p,w0,w1,r,o)=>paint((x,y)=>{for(let i=0;i<p.length-1;i++){const[a,b]=p[i],[c,d]=p[i+1],q=(c-a)**2+(d-b)**2,t=cl(((x-a)*(c-a)+(y-b)*(d-b))/q,0,1),f=(i+t)/(p.length-1);if(Math.hypot(x-a-(c-a)*t,y-b-(d-b)*t)<=(w0+(w1-w0)*f)/2)return true}return false},r,{bev:2,...o});
g.dot=(x,y,c,i)=>{if(x>=0&&y>=0&&x<N&&y<N)px[y*N+x]=C[c][i]};
g.trunk=(a,b,w)=>{g.li([a,b],w,w*.92,"wood",{tex:1});g.el(b[0],b[1],w*.55,w*.36,"cut",{bev:1,tex:.3,base:.75})};
g.root=(p,w=3,tip=true,r="moss")=>{g.li(p,w,1.4,r,{tex:.8});if(tip){const[x,y]=p[p.length-1],[a,b]=p[p.length-2];const m=[(x*2+a)/3,(y*2+b)/3];g.li([m,[x,y]],Math.max(2.4,w*.7),1.4,"tip",{tex:.2,base:.65})}};
g.eye=(x,y,r,s=1)=>{g.el(x,y,r+1.6,r+1.6,"dark");g.el(x,y,r,r,"ball",{bev:3,tex:.12,base:.72});g.el(x,y,r*.6,r*.6,"iris",{bev:2,tex:.35,base:.6});g.el(x,y,Math.max(.8,r*.14),r*.44,"dark",{line:false,flat:true,base:.2});const q=Math.round(x-r*.4),w=Math.round(y-r*.45);g.dot(q,w,"ball",5);g.dot(q+1,w,"ball",5);g.dot(q,w+1,"ball",5);if(r>6)g.dot(q+1,w+1,"ball",5)};
g.fringe=(pts,y0)=>pts.forEach(([x,l,t],i)=>g.root([[x,y0],[x+(i%2?.6:-.6),y0+l*.6],[x,y0+l]],3.4,t));
return g}
const D={};
// 1. Cara en primer plano, como los sellos de raid
const face=g=>{g.el(3,47,13,11,"moss",{tex:1});g.po([[31,48],[33,40],[48,35],[48,48]],"steel");g.trunk([13,13],[7,3],6);g.trunk([24,10],[22,2],7);g.trunk([34,12],[37,3],6);g.trunk([10,8],[3,9],3.4);
g.po([[9,12],[39,12],[44,20],[43,35],[36,45],[12,45],[5,35],[4,20]],"steel",{tex:.35});g.po([[7,20],[41,20],[40,31],[8,31]],"dark");
g.po([[10,22],[21,26],[20,30],[12,29]],"glow",{bev:2,tex:.1,base:.7});g.po([[38,22],[27,26],[28,30],[36,29]],"glow",{bev:2,tex:.1,base:.7});
g.po([[14,32],[34,32],[32,44],[16,44]],"rust",{tex:.5});for(const x of[18,21,26,29])g.li([[x+.5,35],[x+.5,41]],1.3,1.3,"dark",{line:false,flat:true,base:.2});
g.po([[5,33],[13,32],[14,43],[11,43]],"steel");g.po([[43,33],[35,32],[34,43],[37,43]],"steel");for(const[x,y]of[[8,35],[39,35]])g.dot(x,y,"gold",4);
g.po([[3,21],[7,11],[16,7],[24,6],[33,7],[41,11],[45,21],[40,20],[34,18],[24,19],[14,18],[8,20]],"moss",{tex:1.1,bev:5});g.fringe([[5,13,1],[9,6,0],[14,5,1],[24,8,1],[34,5,1],[39,6,0],[43,12,1],[19,5,0],[29,5,0]],17)};
D.cara=g=>face(g);
// 2. Cíclope
D.ciclope=g=>{g.li([[9,15],[3,11],[2,3]],7,2.4,"wood",{tex:1});g.li([[39,15],[45,11],[46,3]],7,2.4,"wood",{tex:1});g.trunk([19,10],[17,3],5);g.trunk([28,10],[30,2],6);
g.po([[11,9],[37,9],[44,18],[44,34],[36,42],[12,42],[4,34],[4,18]],"steel",{tex:.35,bev:5});g.el(24,25,14.5,13.5,"rust",{tex:.5});for(const a of[20,65,115,160,200,245,295,340]){const r=a*Math.PI/180;g.el(24.2+Math.cos(r)*12.8,25+Math.sin(r)*11.8,1.7,1.7,"gold",{bev:1,tex:0,base:.7})}g.eye(24,25,9.5);
g.po([[11,36],[37,36],[33,47],[15,47]],"rust");g.po([[13,38],[35,38],[33,42],[15,42]],"dark");for(const x of[15,20,25,30])g.po([[x,37],[x+4,37],[x+2,42]],"cut",{bev:1,tex:0,base:.8});
g.po([[5,19],[9,9],[24,5],[39,9],[43,19],[35,12],[24,11],[13,12]],"moss",{tex:1.1,bev:4});g.fringe([[6,12,1],[10,6,1],[38,6,1],[42,12,1],[15,3,0],[33,3,0]],15);g.root([[4,30],[7,36],[5,44]],3.4);g.root([[44,30],[41,37],[43,45]],3.4)};
// 3. Criatura entera
D.criatura=g=>{g.trunk([18,9],[14,2],4);g.trunk([24,8],[24,1],4.4);g.trunk([29,9],[33,3],3.6);g.trunk([7,13],[4,6],3.6);
g.li([[17,37],[15,46]],10,11,"moss",{tex:1,bev:4});g.li([[14,38],[11,46]],3,3,"wood");g.li([[18,38],[18,46]],3,3,"wood");g.po([[25,36],[35,36],[35,42],[38,43],[38,48],[25,48]],"steel");g.po([[27,38],[31,38],[31,40],[27,40]],"gold",{line:false});
g.el(23,28,14,12.5,"moss",{tex:1.1,bev:6});for(const p of[[[12,20],[10,28],[13,37]],[[34,20],[36,28],[32,37]],[[15,36],[23,40],[31,36]]])g.li(p,3,2.4,"wood",{tex:1});
g.li([[8,18],[4,27],[6,35]],10,10,"moss",{tex:1.1,bev:4});g.li([[5,17],[2,27],[4,34]],2.6,2.6,"wood");g.li([[11,20],[8,28],[9,34]],2.6,2.6,"wood");g.el(6.5,38,6.5,5.5,"wood",{tex:1});for(const x of[3,7,11])g.li([[x,35],[x,41]],1.2,1.2,"dark",{line:false,flat:true,base:.4});g.po([[1,29],[12,29],[12,33],[1,33]],"steel",{bev:2});
g.li([[38,20],[42,27]],5,5,"rust");g.po([[36,25],[47,25],[47,35],[37,35]],"steel");g.po([[39,27],[44,27],[44,29],[39,29]],"gold",{line:false});g.po([[38,35],[46,35],[45,42],[39,42]],"rust");for(const x of[40,42,44])g.li([[x+.5,37],[x+.5,42]],1,1,"dark",{line:false,flat:true,base:.2});g.dot(42,42,"glow",4);
g.po([[13,17],[22,20],[21,24],[11,22]],"steel",{bev:2});g.po([[34,17],[25,20],[26,24],[36,22]],"steel",{bev:2});g.eye(23.5,30,5.6);
g.po([[17,9],[31,9],[32,15],[29,21],[19,21],[16,15]],"steel",{bev:3});g.po([[17,12],[31,12],[30,17],[18,17]],"dark");for(const[x,y]of[[19,13],[20,13],[20,14],[21,14],[21,15],[20,15],[28,13],[27,13],[27,14],[26,14],[26,15],[27,15]])g.dot(x,y,"glow",y===14?4:3);g.po([[20,17],[28,17],[27,21],[21,21]],"rust",{bev:2});
g.po([[15,12],[18,7],[24,6],[30,7],[33,12],[28,10],[24,12],[20,10]],"moss",{tex:1,bev:3});
g.po([[33,7],[45,5],[47,17],[35,19]],"steel",{bev:3});for(const[x,y]of[[37.6,9.8],[42.6,9],[38.4,14.8],[43.4,14]])g.el(x,y,2.4,2.4,"gold",{bev:2,tex:0,base:.7})};
// 4. La cara con una moneda de oro: el bazar
D.moneda=g=>{D.ciclope(g);g.el(37,37,11,11,"gold",{bev:4,tex:.15,base:.62});g.el(37,37,7.6,7.6,"gold",{bev:2,tex:.1,base:.45});g.li([[33.5,41],[33.5,33.5],[37,37.5],[40.5,33.5],[40.5,41]],2.2,2.2,"gold",{line:false,flat:true,base:1})};
const crcT=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xEDB88320^(n>>>1):n>>>1;return n>>>0}),crc=b=>{let c=~0;for(const x of b)c=crcT[(c^x)&255]^(c>>>8);return~c>>>0},ch=(t,d)=>{const b=Buffer.concat([Buffer.from(t),d]),l=Buffer.alloc(4),c=Buffer.alloc(4);l.writeUInt32BE(d.length);c.writeUInt32BE(crc(b));return Buffer.concat([l,b,c])};
for(const[k,f]of Object.entries(D)){const g=canvas();f(g);const raw=Buffer.alloc(N*(N*4+1));g.px.forEach((c,i)=>{if(!c)return;const o=Math.floor(i/N)*(N*4+1)+1+(i%N)*4;raw[o]=c[0];raw[o+1]=c[1];raw[o+2]=c[2];raw[o+3]=255});const ih=Buffer.alloc(13);ih.writeUInt32BE(N,0);ih.writeUInt32BE(N,4);ih[8]=8;ih[9]=6;fs.writeFileSync(`${S}/px_${k}.png`,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),ch("IHDR",ih),ch("IDAT",zlib.deflateSync(raw)),ch("IEND",Buffer.alloc(0))]))}