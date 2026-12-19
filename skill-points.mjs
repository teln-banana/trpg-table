// Point allocation for investigator creation; custom skills and house rules
// remain editable. No occupation catalogue is needed.
const integer=(v,max=100)=>Math.min(max,Math.max(0,Math.trunc(Number(v)||0)));
export const OCCUPATION_STATS=['EDU','STR','CON','POW','DEX','APP','SIZ','INT'];
export const cleanOccupationStat=v=>OCCUPATION_STATS.includes(v)?v:'EDU';
const BASES={'目星':25,'聞き耳':25,'図書館':25,'心理学':5,'説得':15,'鍵開け':1,'応急手当':30,'オカルト':5,'近接戦闘':25,'キック':25,'こぶし':50,'クトゥルフ神話':0,'クトゥルフ神話技能':0,'信用':0};
export const SKILL_SUGGESTIONS=[...Object.keys(BASES),'回避','母国語','母語'];
export const mythosSkill=name=>name==='クトゥルフ神話'||name==='クトゥルフ神話技能';
export function initialSkillValue(sheet,name){
 if(name==='回避')return integer(sheet.edition==='6'?sheet.stats.DEX*2:sheet.stats.DEX/2);
 if(name==='母国語'||name==='母語')return integer(sheet.edition==='6'?sheet.stats.EDU*5:sheet.stats.EDU);
 if(sheet.edition!=='6'){
  if(name==='聞き耳'||name==='図書館')return 20;
  if(name==='心理学'||name==='説得')return 10;
 }
 return Object.hasOwn(BASES,name)?BASES[name]:null;
}
export function skillBudget(sheet){
 const six=sheet.edition==='6',s=sheet.stats,k=cleanOccupationStat(sheet.occupationStat);
 const occupation=Math.floor(six?s.EDU*20:s.EDU*2+s[k]*2),interest=Math.floor(s.INT*(six?10:2));
 const used=sheet.skills.reduce((r,x)=>{r.occupation+=integer(x.occupation);r.interest+=integer(x.interest);return r},{occupation:0,interest:0});
 return {occupation,interest,occupationUsed:used.occupation,interestUsed:used.interest,occupationLeft:occupation-used.occupation,interestLeft:interest-used.interest};
}
export function cleanSkillPoints(skill){
 if(!Object.hasOwn(skill,'base'))return {};
 return {base:integer(skill.base),occupation:integer(skill.occupation),interest:integer(skill.interest),baseAuto:skill.baseAuto===true};
}
export function recalcSkillPoints(sheet){
 if(!sheet.skillPointMode)return;
 // Newly added or imported legacy rows have no allocations. Preserve them.
 for(const x of sheet.skills){
  if(!Object.hasOwn(x,'base'))Object.assign(x,{base:integer(x.value),occupation:0,interest:0,baseAuto:false});
  if(x.baseAuto){const initial=initialSkillValue(sheet,x.name);if(initial!==null)x.base=initial;else x.baseAuto=false}
  x.value=integer(x.base+x.occupation+x.interest);
 }
}
export function activateSkillPoints(sheet){
 // Derive the split only for legacy rows. Existing allocations are kept.
 // Existing final values are preserved even when the sample exceeds a budget.
 let occupationLeft=skillBudget({...sheet,skills:sheet.skills.filter(x=>Object.hasOwn(x,'base')&&integer(x.base+x.occupation+x.interest)===integer(x.value))}).occupationLeft;
 for(const x of sheet.skills){
  if(Object.hasOwn(x,'base')&&integer(x.base+x.occupation+x.interest)===integer(x.value))continue;
  const current=integer(x.value),suggestion=initialSkillValue(sheet,x.name);
  const base=mythosSkill(x.name)?current:Math.min(current,suggestion??current);
  const delta=current-base,occupation=Math.min(delta,Math.max(0,occupationLeft));
  occupationLeft-=occupation;
  Object.assign(x,{base,occupation,interest:delta-occupation,baseAuto:!mythosSkill(x.name)&&suggestion!==null&&base===suggestion});
 }
 sheet.skillPointMode=true;recalcSkillPoints(sheet);
}
export function setSkillAllocation(sheet,skill,key,requested){
 const n=integer(requested),old=integer(skill[key]);
 if(!['base','occupation','interest'].includes(key))throw Error('無効な項目');
 if(mythosSkill(skill.name)&&key!=='base'&&n>old)return old;
 const other=['base','occupation','interest'].filter(k=>k!==key).reduce((sum,k)=>sum+integer(skill[k]),0);
 let max=Math.max(old,100-other);
 if(key!=='base')max=Math.min(max,old+Math.max(0,skillBudget(sheet)[key+'Left']));
 skill[key]=Math.min(n,max);
 if(key==='base')skill.baseAuto=false;
 recalcSkillPoints(sheet);
 return skill[key];
}

// Scene-specific penalties/bonuses do not spend or refund creation points.
export const cleanSkillModifier=v=>Math.max(-100,Math.min(100,Math.trunc(Number(v)||0)));
export const effectiveSkillValue=skill=>integer(Number(skill.value)+cleanSkillModifier(skill.modifier));
export const publicSkills=skills=>(skills??[]).map(x=>({name:x.name,value:effectiveSkillValue(x)}));
