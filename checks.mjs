import {rollFormula} from './dice.mjs?v=weapondb1';

export function sanityBand(s){
 if(!Number.isFinite(s.san)||!Number.isFinite(s.sanStart))return null;
 const threshold=s.sanStart-Math.ceil(s.sanStart/5);
 return {threshold,remaining:Math.max(0,s.san-threshold),reached:s.san<=threshold};
}
export const shockFormula=edition=>edition==='6'?'1D100<=CON*5':'1D100<=CON';

// The slash is a separator only for explicit SAN checks. Ordinary division
// and references to the SAN variable are still normal dice expressions.
export function sanityCheck(source){
 const raw=String(source).normalize('NFKC').trim().replace(/\s+/g,'').toUpperCase();
 const match=/^(?:SANC|SANチェック)(.*)$/.exec(raw)??/^(.*?)(?:SANC|SANチェック)$/.exec(raw);
 if(!match)return null;
 const pair=match[1]||'0/1D6',parts=pair.split('/');
 if(parts.length!==2||parts.some(f=>!/^((?:\d*D)?\d+)(?:[+-](?:\d*D)?\d+)*$/.test(f)))throw Error('SANチェックは「0/1D6 SANc」のように入力してください');
 for(const f of parts)rollFormula(f,{},()=>1);
 return {name:'SANチェック '+pair,formula:'1D100<=SAN',success:parts[0],failure:parts[1]};
}
