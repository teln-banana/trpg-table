// Bounded vector primitives. No user-supplied markup, URLs or SVG attributes.
export const DRAW_WIDTH=800,DRAW_HEIGHT=450,MAX_SHAPES=120,MAX_POINTS=6000;
const limit=(n,max)=>typeof n==='number'&&Number.isFinite(n)?Math.max(0,Math.min(max,Math.round(n*10)/10)):0;
export function cleanDrawing(input){
 if(!input||!Array.isArray(input.shapes)||input.shapes.length>MAX_SHAPES)return null;
 const bg=/^#[a-fA-F0-9]{6}$/.test(input.bg)?input.bg:'#f3eee0',shapes=[];let total=0;
 for(const raw of input.shapes){
  if(!raw||!['pen','line','rect','ellipse'].includes(raw.type)||!Array.isArray(raw.points)||raw.points.length<2||raw.points.length>400)return null;
  if(raw.type!=='pen'&&raw.points.length!==2)return null;
  total+=raw.points.length;if(total>MAX_POINTS)return null;
  const points=[];for(const p of raw.points){if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite))return null;points.push([limit(p[0],DRAW_WIDTH),limit(p[1],DRAW_HEIGHT)])}
  if(!/^#[a-fA-F0-9]{6}$/.test(raw.color)||!Number.isFinite(raw.width))return null;
  shapes.push({type:raw.type,points,color:raw.color,width:Math.max(1,Math.min(28,raw.width))});
 }
 return{bg,shapes};
}
const NS='http://www.w3.org/2000/svg';
const make=(tag,attrs)=>{const node=document.createElementNS(NS,tag);for(const [key,value]of Object.entries(attrs))node.setAttribute(key,String(value));return node};
function elementFor(o){
 const [[x1,y1],[x2,y2]]=o.points,attrs={fill:'none',stroke:o.color,'stroke-width':o.width,'stroke-linecap':'round','stroke-linejoin':'round'};
 if(o.type==='pen')return make('polyline',{...attrs,points:o.points.map(p=>p.join(',')).join(' ')});
 if(o.type==='line')return make('line',{...attrs,x1,y1,x2,y2});
 if(o.type==='rect')return make('rect',{...attrs,x:Math.min(x1,x2),y:Math.min(y1,y2),width:Math.abs(x2-x1),height:Math.abs(y2-y1)});
 return make('ellipse',{...attrs,cx:(x1+x2)/2,cy:(y1+y2)/2,rx:Math.abs(x2-x1)/2,ry:Math.abs(y2-y1)/2});
}
export function vectorSVG(data,extra=null){
 const svg=make('svg',{viewBox:`0 0 ${DRAW_WIDTH} ${DRAW_HEIGHT}`,role:'img','aria-label':'ベクター資料'});
 svg.append(make('rect',{x:0,y:0,width:DRAW_WIDTH,height:DRAW_HEIGHT,fill:data.bg}),...data.shapes.map(elementFor));if(extra)svg.append(elementFor(extra));return svg;
}
export function createDrawingEditor(root,old){
 const data=cleanDrawing(old)??{bg:'#f3eee0',shapes:[]};
 const create=(tag,cls='',text='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=text;return e};
 const controls=create('div','draw-controls'),stage=create('div','draw-stage'),tools=[['pen','ペン'],['line','直線'],['rect','四角'],['ellipse','楕円']];
 let active='pen',draft=null,pointer=null;const buttons=new Map();const color=create('input');color.type='color';color.value='#222222';color.setAttribute('aria-label','線の色');const width=create('input');width.type='number';width.min=1;width.max=28;width.value=4;width.setAttribute('aria-label','線の太さ');const bg=create('input');bg.type='color';bg.value=data.bg;bg.setAttribute('aria-label','背景色');
 const btn=(text,fn)=>{const b=create('button','compact',text);b.type='button';b.onclick=fn;return b};
 for(const [id,label] of tools){const b=btn(label,()=>{active=id;for(const [k,v]of buttons)v.classList.toggle('selected',k===id)});buttons.set(id,b);b.classList.toggle('selected',active===id);controls.append(b)}
 const undo=btn('元に戻す',()=>{data.shapes.pop();draw()}),clear=btn('すべて消す',()=>{data.shapes=[];draw()});
 const label=(text,node)=>{const l=create('label','draw-control',text);l.append(node);return l};
 controls.append(label('線色',color),label('太さ',width),label('背景',bg),undo,clear);
 bg.oninput=()=>{data.bg=bg.value;draw()};
 root.append(controls,stage,create('p','notice','ドラッグして描画。線と図形はベクターのまま共有されます。'));
 const draw=()=>{stage.replaceChildren(vectorSVG(data,draft));undo.disabled=!data.shapes.length;clear.disabled=!data.shapes.length};
 function pos(e){const r=stage.getBoundingClientRect();return[limit((e.clientX-r.left)/r.width*DRAW_WIDTH,DRAW_WIDTH),limit((e.clientY-r.top)/r.height*DRAW_HEIGHT,DRAW_HEIGHT)]}
 stage.addEventListener('pointerdown',e=>{if(pointer!==null||data.shapes.length>=MAX_SHAPES)return;e.preventDefault();pointer=e.pointerId;stage.setPointerCapture(pointer);const p=pos(e);draft={type:active,color:color.value,width:Math.max(1,Math.min(28,Number(width.value)||4)),points:[p,p]};draw()});
 stage.addEventListener('pointermove',e=>{if(e.pointerId!==pointer||!draft)return;const p=pos(e);if(draft.type==='pen'){const last=draft.points.at(-1);if(Math.hypot(p[0]-last[0],p[1]-last[1])>=2&&draft.points.length<400)draft.points.push(p)}else draft.points[1]=p;draw()});
 function finish(e,cancel=false){if(e.pointerId!==pointer)return;if(draft&&!cancel){if(draft.type!=='pen')draft.points[1]=pos(e);if(data.shapes.reduce((n,s)=>n+s.points.length,0)+draft.points.length<=MAX_POINTS)data.shapes.push(draft)}draft=null;pointer=null;draw()}
 stage.addEventListener('pointerup',e=>finish(e));stage.addEventListener('pointercancel',e=>finish(e,true));draw();
 return()=>{const d=cleanDrawing(data);if(!d)throw Error('描画データが大きすぎます');return d};
}
