// Derived character values are separate from consumable current values.
export function derivedStats(sheet){
 const six=sheet.edition==='6',s=sheet.stats;
 const cap=(n,max=999)=>Math.min(max,Math.max(0,n));
 const mythos=Math.max(0,...(sheet.skills??[]).filter(x=>['クトゥルフ神話','クトゥルフ神話技能'].includes(x.name)).map(x=>Number(x.value)||0));
 const sanMax=cap(99-mythos,99);
 return {hpMax:cap(six?Math.ceil((s.CON+s.SIZ)/2):Math.floor((s.CON+s.SIZ)/10)),mpMax:cap(six?Math.floor(s.POW):Math.floor(s.POW/5)),sanMax,initialSAN:cap(six?s.POW*5:s.POW,sanMax),luck:six?cap(s.POW*5,99):null};
}
export function applyDerived(sheet,{initial=false,previous=null}={}){
 const d=derivedStats(sheet);
 for(const k of ['hp','mp']){
  const oldMax=sheet[k+'Max'];
  // Follow maximum if previously full; otherwise retain spent points.
  sheet[k]=initial||sheet[k]===oldMax?d[k+'Max']:Math.min(sheet[k],d[k+'Max']);
  sheet[k+'Max']=d[k+'Max'];
 }
 sheet.sanMax=d.sanMax;
 sheet.san=initial||(previous&&sheet.san===previous.initialSAN)?d.initialSAN:Math.min(sheet.san,d.sanMax);
 if(d.luck!==null)sheet.stats.LUCK=d.luck;
 return d;
}
