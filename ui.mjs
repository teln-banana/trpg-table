// Shared stroke icons for the table, controls and sheet.
const paths={
 d20:'M12 1 21.53 6.5v11L12 23l-9.53-5.5v-11L12 1Zm0 0L5.7 13l6.3 10 6.3-10L12 1ZM2.47 6.5h19.06L12 23 2.47 6.5ZM2.47 17.5 5.7 13m12.6 0 3.23 4.5M8.6 17.6h6.8',
 die:'M12 1.6 21.2 7v10L12 22.4 2.8 17V7L12 1.6ZM3.1 7 12 12.1 20.9 7M12 12.1v10M12 6.8h.1M6 11.6h.1M8.8 16.5h.1M15.1 14.2h.1M18.1 12.4h.1M18.1 16.2h.1',
 sheet:'M3 3.5h18a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1ZM5 16.5a3.5 3.5 0 0 1 7 0ZM10.5 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm4-1H19m-4.5 4H18',
 picture:'M5 3.2h14a3 3 0 0 1 3 3v11.6a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V6.2a3 3 0 0 1 3-3ZM2 16l5.5-5.3a1.3 1.3 0 0 1 1.8 0l6.2 6 2.1-2a1.25 1.25 0 0 1 1.8 0l2.6 2.5M18 8.6a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 1 1 3.6 0Z',
 layers:'m12 2 10 5-10 5L2 7l10-5ZM2 12l10 5 10-5M2 17l10 5 10-5',
 focus:'M20.3 12a8.3 8.3 0 1 1-16.6 0 8.3 8.3 0 1 1 16.6 0Zm-5.4 0a2.9 2.9 0 1 1-5.8 0 2.9 2.9 0 1 1 5.8 0ZM12 1v4m0 14v4M1 12h4m14 0h4',
 plus:'M12 4v16M4 12h16',
 minus:'M4 12h16',
 link:'M10 13.8a4.8 4.8 0 0 0 7 .2l3.3-3.3A4.9 4.9 0 0 0 13.4 4l-2.1 2.1m2.7 4.1a4.8 4.8 0 0 0-7-.2l-3.3 3.3a4.9 4.9 0 0 0 6.9 6.8l2.1-2.1',
 upload:'M12 16V3m-5 5 5-5 5 5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4',
 pencil:'M3 21l1-5L17 3a1.8 1.8 0 0 1 2.5 0L21 4.5A1.8 1.8 0 0 1 21 7L8 20l-5 1ZM14 6l4 4',
 full:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
 folder:'M4 5h6l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
 list:'M3 5h1m5 0h12M3 12h1m5 0h12M3 19h1m5 0h12',
 log:'M5 2h10l5 5v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1Zm9 0v6h6M8 8h2m-2 4h8m-8 4h8',
 trash:'M3 6h18M9 6V3h6v3M5.5 6l1 14c0 .6.4 1 1 1h9c.6 0 1-.4 1-1l1-14M10 10v7m4-7v7',
 person:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0Zm-4 7c-5 0-8 2-8 6v1h16v-1c0-4-3-6-8-6Z',
 hp:'M12 21 3.7 12.3C-1 6.8 6.6.1 11 5l1 1 1-1c4.4-4.9 12 1.8 7.3 7.3Z',
 san:'M20.5 15.9A9.2 9.2 0 0 1 10 2.6a9.6 9.6 0 1 0 10.5 13.3Z',
 mp:'M12 1.6C13.4 8.8 14.5 10.1 21.8 12 14.5 13.9 13.4 15.2 12 22.4 10.6 15.2 9.5 13.9 2.2 12 9.5 10.1 10.6 8.8 12 1.6Z',
 down:'m6 9 6 6 6-6',
 play:'M5.8 3.5 20 12 5.8 20.5Z',
 eye:'M1.5 12S5.4 5 12 5s10.5 7 10.5 7S18.6 19 12 19 1.5 12 1.5 12Zm14 0a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z'
};
export function icon(name){
 const ns='http://www.w3.org/2000/svg';
 const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 24 24');
 svg.setAttribute('class','icon icon-'+name);
 svg.setAttribute('aria-hidden','true');
 path.setAttribute('d',paths[name]);
 svg.append(path);
 return svg
}
export function setupUI(){
 for(const item of document.querySelectorAll('[data-icon]'))item.prepend(icon(item.dataset.icon));
 const nav=document.getElementById('mobile-nav'),chat=document.getElementById('chat-toggle');
 const mobile=matchMedia('(max-width:760px)');
 const links=[...nav.querySelectorAll('[data-jump]')];
 const section=link=>document.getElementById(link.dataset.jump);
 function highlight(){
  if(!mobile.matches)return;
  let current=links[0];
  for(const link of links){
   const rect=section(link).getBoundingClientRect();
   if(rect.height&&rect.top<=window.innerHeight*.28)current=link
  }
  for(const link of links)link.setAttribute('aria-current',link===current?'location':'false')
 }
 function placeChat(){
  if(mobile.matches)nav.append(chat);
  else document.querySelector('.top-actions').before(chat);
  highlight()
 }
 for(const link of links)link.onclick=()=>{
  if(link===links[0])window.scrollTo(0,0);
  else section(link).scrollIntoView({block:'start'});
  highlight()
 };
 mobile.addEventListener('change',placeChat);
 window.addEventListener('scroll',highlight,{passive:true});
 placeChat()
}
