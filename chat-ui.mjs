import {ChatStore,EMOJI} from './chat.mjs?v=chat1';

export function setupChat({$,el,button,user,send,toast}){
 const store=new ChatStore(),nodes=new Map();
 const panel=$('chat-panel'),toggle=$('chat-toggle'),feed=$('chat-feed'),input=$('chat-text');
 const badge=$('chat-unread'),jump=$('chat-jump'),empty=el('p','chat-empty');
 const clock=new Intl.DateTimeFormat('ja-JP',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 let unread=0,picker='';
 const nearEnd=()=>feed.scrollHeight-feed.scrollTop-feed.clientHeight<42;
 function mark(count){
  unread=count;badge.hidden=!count;badge.textContent=count>99?'99+':String(count);
  toggle.setAttribute('aria-label','チャット'+(count?' 未読'+count+'件':''))
 }
 function latest(){
  feed.scrollTop=feed.scrollHeight;jump.hidden=true;mark(0)
 }
 jump.onclick=latest;
 feed.onscroll=()=>{if(!panel.hidden&&nearEnd()&&!document.hidden){jump.hidden=true;mark(0)}};
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&!panel.hidden&&nearEnd())latest()
 });
 function identity(){
  const u=user();
  $('chat-author').textContent=(u.kp?'KP · ':'')+u.name+' として全員に送信';
  toggle.classList.toggle('in-room',u.active);
  $('chat-form').hidden=!u.active;
  empty.textContent=u.active?'まだ発言はありません。\nメッセージや絵文字を送ってみよう。':'ルームを作成するか、招待から参加すると\n全員とチャットできます。'
 }
 function open(visible){
  panel.hidden=!visible;toggle.setAttribute('aria-expanded',String(visible));
  picker='';identity();
  if(visible){
   render(true);
   if(user().active&&!matchMedia('(pointer:coarse)').matches)input.focus();
   else $('chat-close').focus()
  }else toggle.focus({preventScroll:true})
 }
 toggle.onclick=()=>open(panel.hidden);
 $('chat-close').onclick=()=>open(false);
 panel.onkeydown=e=>{
  if(e.key!=='Escape'||e.isComposing)return;
  if(picker){picker='';render()}else open(false)
 };
 function icons(root,action,verb){
  for(const icon of EMOJI){
   const b=button(icon,'',()=>action(icon));
   b.setAttribute('aria-label',verb+' '+icon);b.title=verb+' '+icon;root.append(b)
  }
 }
 function react(m,icon){
  const u=user();if(!u.active)return;
  const vote=store.toggle(m.id,u.id,u.name,icon);
  if(!vote){toast('リアクションを追加できませんでした');return}
  picker='';send('chat-react',{mid:m.id,icons:vote.icons,seq:vote.seq,name:u.name});render()
 }
 function reactions(m,node){
  const mine=user().id,expanded=picker===m.id,votes=[...m.votes.values()];
  const signature=JSON.stringify([mine,expanded,votes]);
  if(node.signature===signature)return;
  node.signature=signature;
  const row=el('div','chat-reactions');
  for(const icon of EMOJI){
   const people=votes.filter(v=>v.icons.includes(icon));
   if(!people.length)continue;
   const b=button(icon+' '+people.length,'',()=>react(m,icon));
   b.title=people.map(v=>v.name).join('、');
   b.setAttribute('aria-pressed',String(people.some(v=>v.from===mine)));
   row.append(b)
  }
  const add=button('＋ ☺','add-reaction',()=>{
   picker=expanded?'':m.id;render();
   if(picker)node.lastElementChild.scrollIntoView({block:'nearest'})
  });
  add.setAttribute('aria-label','リアクションを選ぶ');add.setAttribute('aria-expanded',String(expanded));
  add.title='リアクションを選ぶ';row.append(add);node.replaceChildren(row);
  if(expanded){
   const choices=el('div','chat-icons');icons(choices,icon=>react(m,icon),'リアクション');node.append(choices)
  }
 }
 function render(bottom=false){
  if(panel.hidden)return;
  const follow=bottom||nearEnd();
  for(const [id,node] of nodes)if(!store.byId.has(id)){node.remove();nodes.delete(id)}
  if(!store.items.length){feed.replaceChildren(empty);return}
  empty.remove();
  store.items.forEach((m,i)=>{
   let entry=nodes.get(m.id);
   if(!entry){
    entry=el('article','chat-entry');
    const meta=el('div','chat-meta'),name=el('strong','',m.name);
    name.title=m.name;
    if(m.kp)meta.append(el('small','','KP'));
    meta.append(name,el('time','',clock.format(m.at)));
    const body=el('p','chat-body'+(EMOJI.includes(m.text)?' cheer':''),m.text);
    body.dir='auto';entry.append(meta,body,el('div'));
    feed.insertBefore(entry,feed.children[i]??null);nodes.set(m.id,entry)
   }
   reactions(m,entry.lastElementChild)
  });
  if(follow){feed.scrollTop=feed.scrollHeight;if(!document.hidden)latest()}
 }
 function post(text){
  const u=user();
  if(!u.active||!text.trim())return false;
  const m={id:crypto.randomUUID(),from:u.id,name:u.name,kp:u.kp,text:text.trim(),at:Date.now()};
  if(!store.add(m)){toast('メッセージを送信できませんでした');return false}
  send('chat',{mid:m.id,name:m.name,text:m.text,at:m.at});
  picker='';render(true);return true
 }
 icons($('chat-quick'),post,'卓に送る');
 input.oninput=()=>{$('chat-send').disabled=!input.value.trim()};
 input.onkeydown=e=>{
  if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing&&!e.repeat){
   e.preventDefault();$('chat-form').requestSubmit()
  }
 };
 $('chat-form').onsubmit=e=>{
  e.preventDefault();if(!post(input.value))return;
  input.value='';input.oninput();input.focus()
 };
 function receive(m){
  const u=user();if(!u.active)return;
  if(m.type==='chat-history'){
   if((!m.to||m.to===u.id)&&store.merge(m.rows))render();
   return
  }
  if(m.type==='chat-react'){
   const msg=store.byId.get(m.mid),prev=msg?.votes.get(m.from);
   if(!store.react(m.mid,{from:m.from,name:m.name,icons:m.icons,seq:m.seq}))return;
   const vote=msg.votes.get(m.from),added=vote.icons.find(icon=>!prev?.icons.includes(icon));
   if(panel.hidden&&msg.from===u.id&&added)toast(vote.name+' がリアクションしました　'+added);
   render();return
  }
  if(!store.add({id:m.mid,from:m.from,name:m.name,text:m.text,at:m.at,kp:m.role==='keeper'}))return;
  const msg=store.byId.get(m.mid);
  if(panel.hidden||document.hidden||!nearEnd()){
   mark(unread+1);jump.hidden=false;
   if(panel.hidden&&EMOJI.includes(msg.text))toast(msg.name+'　'+msg.text)
  }
  render()
 }
 function history(to){
  for(const rows of store.batches())send('chat-history',{to,rows})
 }
 function reset(){
  store.clear();nodes.clear();feed.replaceChildren();input.value='';input.oninput();mark(0);
  picker='';jump.hidden=true;panel.hidden=true;toggle.setAttribute('aria-expanded','false');identity()
 }
 return {receive,history,reset,identity}
}
