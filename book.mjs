// Keep the entire book in the existing plain-text document field.
const graphemes=typeof Intl.Segmenter==='function'?new Intl.Segmenter('ja'):null;
export function bookPages(body){
 const pages=[];
 const text=body.replace(/\r\n?/g,'\n');
 for(const section of text.split(/^[ \t　]*---[ \t　]*$/m)){
  const content=section.replace(/^\n|\n$/g,'');
  if(!content.trim())continue;
  const units=graphemes?Array.from(graphemes.segment(content),part=>part.segment):Array.from(content);
  let start=0;
  while(start<units.length){
   let end=start,lines=1,stop=0;
   while(end<units.length&&end-start<96){
    const c=units[end++];
    if(/[。！？.!?」』\n]/u.test(c))stop=end;
    if(c==='\n'&&++lines>6)break
   }
   if(end<units.length&&stop-start>=48)end=stop;
   const page=units.slice(start,end).join('');
   if(page.trim())pages.push(page);
   start=end
  }
 }
 return pages.length?pages:[text]
}

export function bookRange(count,index,columns){
 const first=Math.floor(Math.max(0,Math.min(count-1,index))/columns)*columns;
 return {first,end:Math.min(first+columns,count)}
}

// Turning a page is a local reading preference, independent of room updates.
const positions=new Map();
export function setupBooks(el,button){
 class BookReader extends HTMLElement{
  connectedCallback(){
   this.resize.observe(this)
  }
  disconnectedCallback(){
   this.resize.disconnect()
  }
  resize=new ResizeObserver(([entry])=>{
   const cols=entry.contentRect.width>=(this.preview?355:460)?2:1;
   if(cols!==this.columns){this.columns=cols;this.paint()}
  });
  init(data,{preview,mini}){
   this.preview=preview;
   this.mini=mini;
   this.key=data.id&&!mini?data.id+':'+data.ts:null;
   this.heading=data.title.trim();
   this.pages=bookPages(data.body);
   this.index=positions.get(this.key)??0;
   this.className='book-reader';
   this.spread=el('div','book-spread');
   this.append(this.spread);
   if(!mini){
    this.setAttribute('role','group');
    this.setAttribute('aria-label',this.heading||'本');
    this.prev=button('‹ 前へ','compact',()=>this.turn(-1));
    this.next=button('次へ ›','compact',()=>this.turn(1));
    this.status=el('span','book-count');
    this.status.setAttribute('aria-live','polite');
    this.nav=el('div','book-nav');
    this.nav.append(this.prev,this.status,this.next);this.append(this.nav);
    this.addEventListener('keydown',event=>{
     if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
     event.preventDefault();this.turn(event.key==='ArrowRight'?1:-1)
    });
   }
   this.columns=2;this.paint()
  }
  turn(step){
   const target=this.first+step*this.columns;
   if(target<0||target>=this.pages.length)return;
   this.index=target;
   if(this.key){
    positions.set(this.key,target);
    if(positions.size>48)positions.delete(positions.keys().next().value)
   }
   this.paint()
  }
  leaf(n,titleOnly=false){
   const leaf=el('section','book-leaf');
   const content=el('div','book-text');
   if(titleOnly||n===undefined)leaf.classList.add('book-endpaper');
   if(titleOnly||(n===0&&(this.columns===1||this.pages.length>1))){
    if(this.heading)content.append(el('h3','',this.heading))
   }
   if(titleOnly||n===undefined)content.append(el('span','book-flourish','◇'));
   else content.append(el('p','',this.pages[n]));
   leaf.append(content);
   if(n!==undefined){
    const number=el('span','book-folio',String(n+1));
    number.setAttribute('aria-hidden','true');leaf.append(number)
   }
   return leaf
  }
  paint(){
   const count=this.pages.length,{first,end}=bookRange(count,this.index,this.columns);
   this.first=first;
   this.spread.classList.toggle('facing',this.columns===2);
   this.spread.replaceChildren();
   if(count===1&&this.columns===2)this.spread.append(this.leaf(undefined,true));
   for(let i=first;i<end;i++)this.spread.append(this.leaf(i));
   if(this.columns===2&&this.spread.childElementCount===1)this.spread.append(this.leaf());
   if(this.mini)return;
   this.nav.hidden=count<=this.columns;
   this.prev.disabled=first===0;this.next.disabled=end===count;
   this.status.textContent=(first+1)+(end>first+1?'–'+end:'')+' / '+count;
   if(this.nav.hidden)this.removeAttribute('tabindex');else this.tabIndex=0
  }
 }
 customElements.define('table-book',BookReader)
}
export function renderBook(container,data){
 const book=document.createElement('table-book');
 book.init(data,{mini:container.classList.contains('material-preview'),preview:container.classList.contains('dialog-handout-preview')});
 container.replaceChildren(book);
 return book
}
