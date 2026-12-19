const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),sub=(a,b)=>a.map((x,i)=>x-b[i]),scale=(a,k)=>a.map(x=>x*k),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>scale(a,1/(Math.hypot(...a)||1)),add=(a,b)=>a.map((x,i)=>x+b[i]);
const phi=(1+Math.sqrt(5))/2;const signs=[-1,1];const cube=()=>signs.flatMap(x=>signs.flatMap(y=>signs.map(z=>[x,y,z])));const cyclic=(a,b,c)=>[[a,b,c],[c,a,b],[b,c,a]];
const shape=s=>{if(s===4)return [[1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1]];if(s===6||s===3||s===2)return cube();if(s===8)return [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];if(s===10){const h=(1-Math.cos(Math.PI/5))/(1+Math.cos(Math.PI/5));return [[0,0,1],[0,0,-1],...Array.from({length:10},(_,i)=>[Math.cos(i*Math.PI/5),Math.sin(i*Math.PI/5),i%2===0?h:-h])]}if(s===12)return [...cube(),...signs.flatMap(a=>signs.flatMap(b=>cyclic(0,a/phi,b*phi)))];if(s===20)return signs.flatMap(a=>signs.flatMap(b=>cyclic(0,a,b*phi)));return cube()};
// Derive each solid's convex polygonal faces (including kite-shaped d10 faces).
const cache=new Map();export function geometry(s){if(cache.has(s))return cache.get(s);const raw=shape(s),r=Math.max(...raw.map(v=>Math.hypot(...v))),v=raw.map(a=>scale(a,1/r)),faces=[],seen=new Set();for(let i=0;i<v.length;i++)for(let j=i+1;j<v.length;j++)for(let k=j+1;k<v.length;k++){let n=norm(cross(sub(v[j],v[i]),sub(v[k],v[i])));if(Math.hypot(...n)<.1)continue;let d=dot(n,v[i]);const ds=v.map(x=>dot(n,x)-d);if(ds.some(x=>x>1e-5)&&ds.some(x=>x< -1e-5))continue;if(d<0){n=scale(n,-1);d=-d}let ids=v.map((p,i)=>Math.abs(dot(n,p)-d)<1e-5?i:-1).filter(x=>x>=0);const key=ids.join(',');if(seen.has(key))continue;seen.add(key);const c=scale(ids.reduce((a,j)=>add(a,v[j]),[0,0,0]),1/ids.length),u=norm(sub(v[ids[0]],c)),w=cross(n,u);ids.sort((a,b)=>Math.atan2(dot(sub(v[a],c),w),dot(sub(v[a],c),u))-Math.atan2(dot(sub(v[b],c),w),dot(sub(v[b],c),u)));// Give the lettering a permanent coordinate system in the plane of this face.
const ordered=ids.map(j=>v[j]);let top;
if(ids.length===4&&s!==10)top=norm(sub(scale(add(ordered[0],ordered[1]),.5),c));
else top=norm(sub(ordered.reduce((a,b)=>Math.hypot(...sub(b,c))>Math.hypot(...sub(a,c))+1e-7?b:a),c));
const right=norm(cross(top,n));const up=norm(cross(n,right));
const sides=ordered.map((a,i)=>{const b=ordered[(i+1)%ordered.length],edge=norm(sub(b,a));let inward=norm(cross(n,edge));if(dot(inward,sub(c,a))<0)inward=scale(inward,-1);return{distance:dot(inward,sub(c,a)),right:Math.abs(dot(inward,right)),up:Math.abs(dot(inward,up))}});
faces.push({ids,n,c,right,up,sides})}const g={v,faces};cache.set(s,g);return g}
const qnorm=q=>scale(q,1/Math.hypot(...q));function qmul(a,b){const [w,x,y,z]=a,[v,p,q,r]=b;return [w*v-x*p-y*q-z*r,w*p+x*v+y*r-z*q,w*q-x*r+y*v+z*p,w*r+x*q-y*p+z*v]}const axis=(n,a)=>[Math.cos(a/2),...scale(n,Math.sin(a/2))];function rotate(q,v){return qmul(qmul(q,[0,...v]),[q[0],-q[1],-q[2],-q[3]]).slice(1)}function align(n){const t=[0,0,1],d=dot(n,t);return d<-.999?axis([1,0,0],Math.PI):qnorm([1+d,...cross(n,t)])}function mix(a,b,t){if(dot(a,b)<0)b=scale(b,-1);return qnorm(a.map((x,i)=>x*(1-t)+b[i]*t))}
export function faceLabel(o,index){
 if(o.percent==='tens')return String(index*10).padStart(2,'0');
 if(o.percent==='units')return String(index);
 if(o.sides>20)return index===o.face?String(o.value):'·';
 return String(index%o.sides+1);
}
export function faceFontSize(face,label,size){
 // Inscribe the ink rectangle in the polygon, allowing breathing room at every edge.
 const halfWidth=.34*label.length,halfHeight=.47;
 return Math.min(size*.38,...face.sides.map(e=>.76*size*e.distance/(e.right*halfWidth+e.up*halfHeight)));
}
function restingRotation(face,spin){
 const a=align(face.n),up=rotate(a,face.up),angle=Math.atan2(up[0],up[1]);
 const upright=qmul(axis([0,0,1],angle+spin),a);
 return qmul(qmul(axis([1,0,0],-.23),axis([0,1,0],.18)),upright);
}
export function visualDice(rolls){let list=[];for(const r of rolls){if(r.sides===100){const n=r.value===100?0:r.value;list.push({sides:10,value:Math.floor(n/10)+1,label:String(Math.floor(n/10)*10).padStart(2,'0'),percent:'tens'},{sides:10,value:n%10+1,label:String(n%10),percent:'units'})}else list.push(r)}return list}
export class DiceRenderer{constructor(canvas){this.canvas=canvas;this.ctx=canvas.getContext('2d');this.model=[];this.resize=new ResizeObserver(()=>this.draw(this.progress??1));this.resize.observe(canvas);this.progress=1}play(rolls,{skip=false}={}){cancelAnimationFrame(this.raf);const all=visualDice(rolls);this.model=all.slice(0,12).map((r,i)=>{let g=geometry(r.sides),face=(r.value-1)%g.faces.length;const spin=(i%2?-1:1)*.13;return{...r,g,face,end:restingRotation(g.faces[face],spin),seed:i*1.37+.4}});this.progress=skip?1:0;const start=performance.now();const step=now=>{this.progress=skip?1:Math.min(1,(now-start)/1550);this.draw(this.progress);if(this.progress<1)this.raf=requestAnimationFrame(step)};this.raf=requestAnimationFrame(step)}draw(t){const c=this.canvas,r=c.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2),W=Math.max(1,r.width),H=Math.max(1,r.height);if(c.width!==Math.round(W*d)||c.height!==Math.round(H*d)){c.width=Math.round(W*d);c.height=Math.round(H*d)}const ctx=this.ctx;ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,W,H);if(!this.model.length)return;const count=this.model.length,cols=Math.min(count,Math.max(1,Math.floor(W/100)),6),rows=Math.ceil(count/cols),size=Math.min(80,W/(cols*2.25),H/(rows*2.4));this.model.forEach((o,i)=>{const row=Math.floor(i/cols),inrow=Math.min(cols,count-row*cols),col=i%cols,baseX=W/2+(col-(inrow-1)/2)*size*2.2,baseY=H/2+(row-(rows-1)/2)*size*2.25,x=baseX-(1-t)**2*W*.22*Math.cos(o.seed),bounce=Math.abs(Math.sin(t*15+o.seed))*Math.pow(1-t,2)*size*1.9,y=baseY-bounce;const tumble=qmul(qmul(axis([1,0,0],t*12+o.seed),axis([0,1,0],t*14+o.seed)),axis([0,0,1],t*5));const q=t>.68?mix(tumble,o.end,Math.min(1,(t-.68)/.32)):tumble;const transformed=o.g.v.map(v=>rotate(q,v));const p=v=>[x+v[0]*size*(1+.16*v[2]),y-v[1]*size*(1+.16*v[2])];ctx.save();ctx.globalAlpha=.55;const grad=ctx.createRadialGradient(x,baseY+size*.56,0,x,baseY+size*.56,size*.98);grad.addColorStop(0,'#000');grad.addColorStop(1,'transparent');ctx.fillStyle=grad;ctx.beginPath();ctx.ellipse(x,baseY+size*.56,size,.37*size,0,0,Math.PI*2);ctx.fill();ctx.restore();const faces=o.g.faces.map((f,j)=>({...f,j,z:rotate(q,f.c)[2],normal:rotate(q,f.n)})).filter(f=>f.normal[2]>0).sort((a,b)=>a.z-b.z);for(const f of faces){const points=f.ids.map(j=>p(transformed[j]));ctx.beginPath();points.forEach(([px,py],j)=>j?ctx.lineTo(px,py):ctx.moveTo(px,py));ctx.closePath();const bright=Math.max(0,dot(f.normal,norm([-.5,.7,1]))),tone=20+bright*66;
const color=(v)=>`rgb(${v+7},${v+13},${v+12})`;
const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
const light=ctx.createLinearGradient(Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys));light.addColorStop(0,color(tone+12));light.addColorStop(.46,color(tone));light.addColorStop(1,color(tone-7));
ctx.fillStyle=light;ctx.fill();ctx.strokeStyle='#b4b5a050';ctx.lineWidth=.75;ctx.stroke();
if(f.normal[2]<.10)continue;
const center=rotate(q,f.c),[cx,cy]=p(center),right=rotate(q,f.right),down=rotate(q,scale(f.up,-1));
const rp=p(add(center,scale(right,.01))),dp=p(add(center,scale(down,.01)));
const dx=(rp[0]-cx)/(.01*size),dy=(rp[1]-cy)/(.01*size),ex=(dp[0]-cx)/(.01*size),ey=(dp[1]-cy)/(.01*size);
let label=faceLabel(o,f.j);if(f.j===o.face)label=o.label??String(o.value);
const font=faceFontSize(f,label,size);
ctx.save();
ctx.clip(); // Even at very oblique angles no lettering can spill over a face edge.
ctx.translate(cx,cy);ctx.transform(dx,dy,ex,ey,0,0);
ctx.font=`700 ${font}px Georgia, serif`;ctx.textAlign='center';ctx.textBaseline='middle';
ctx.fillStyle='#0d1110';ctx.fillText(label,0,font*.065);
ctx.fillStyle='#f0dfba';ctx.fillText(label,0,0);
if(label==='6'||label==='9'){ctx.fillRect(-font*.18,font*.35,font*.36,Math.max(1,font*.055));}
ctx.restore()}})}clear(){cancelAnimationFrame(this.raf);this.model=[];this.draw(1)}}
