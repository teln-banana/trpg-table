// Restricted dice expression interpreter. No JavaScript evaluation.
export function randomInt(n){if(!Number.isInteger(n)||n<1||n>10000)throw Error('面数は1〜10000');const a=new Uint32Array(1),limit=Math.floor(2**32/n)*n;do{crypto.getRandomValues(a)}while(a[0]>=limit);return a[0]%n+1}
export function evaluate(source,variables={},rng=randomInt,depth=0){
 if(depth>5)throw Error('変数の参照が深すぎます');const s=String(source).normalize('NFKC').trim().replace(/\s+/g,'');if(!s||s.length>180)throw Error('計算式を入力してください');
 const re=/\d*[dD]\d+|\d+(?:\.\d+)?|[\p{L}_][\p{L}\p{N}_]*/uy;let i=0,count=0;const rolls=[],parts=[];function token(){let c=s[i];if(!c)return '';if('+-*/()%'.includes(c)){i++;return c}re.lastIndex=i;const m=re.exec(s);if(!m)throw Error('使えない文字: '+c);i=re.lastIndex;return m[0]}
 let t=token();function next(){const prev=t;t=token();parts.push(prev);return prev}function atom(){if(t==='+'||t==='-'){const sign=next();return(sign==='-'?-1:1)*atom()}if(t==='('){next();const n=add();if(next()!==')')throw Error('括弧を確認してください');return n}const k=next();if(!k)throw Error('式が途中です');const d=/^(\d*)d(\d+)$/i.exec(k);if(d){const n=Number(d[1]||1),sides=Number(d[2]);if(n<1||n>100||sides<1||sides>10000||count+n>100)throw Error('ダイスは100個まで、面数は1〜10000');count+=n;let total=0;for(let j=0;j<n;j++){const value=rng(sides);if(!Number.isInteger(value)||value<1||value>sides)throw Error('不正な乱数');rolls.push({sides,value});total+=value}parts[parts.length-1]=String(total);return total}if(/^\d/.test(k))return Number(k);const v=variables[k]??variables[k.toUpperCase()];if(v===undefined)throw Error('未登録の変数: '+k);if(typeof v==='number'){parts[parts.length-1]=v<0?'('+v+')':String(v);return v;}const r=evaluate(v,variables,rng,depth+1);count+=r.rolls.length;if(count>100)throw Error('ダイスは100個まで');rolls.push(...r.rolls);parts[parts.length-1]=r.total<0?'('+r.total+')':String(r.total);return r.total}
 function mul(){let n=atom();while(['*','/','%'].includes(t)){const op=next(),v=atom();n=op==='*'?n*v:op==='/'?n/v:n%v}return n}function add(){let n=mul();while(t==='+'||t==='-'){const op=next(),v=mul();n=op==='+'?n+v:n-v}return n}const total=add();if(t||!Number.isFinite(total)||Math.abs(total)>1e9)throw Error('計算式が不正です');const rounded=Math.round(total*10000)/10000;
 const calculation=parts.join(' ').replace(/\( /g,'(').replace(/ \)/g,')').replace(/\+ \(-([\d.]+)\)/g,'- $1').replace(/- \(-([\d.]+)\)/g,'+ $1');
 return{total:rounded,rolls,calculation};
}
export function rollFormula(source,vars={},rng=randomInt){const parts=String(source).normalize('NFKC').split(/(<=|>=|==|<|>)/);if(parts.length!==1&&parts.length!==3)throw Error('比較式は1つまで');const r=evaluate(parts[0],vars,rng);if(parts.length===1)return{...r,target:null,operator:null,success:null};const target=evaluate(parts[2],vars,rng);if(target.rolls.length)throw Error('目標値にダイスは使えません');const op=parts[1],v=r.total,b=target.total;return{...r,target:b,operator:op,success:op==='<='?v<=b:op==='>='?v>=b:op==='<'?v<b:op==='>'?v>b:v===b}}
export function level(result,edition){if(result.success===null)return '';if(result.operator!=='<='||result.rolls.length!==1||result.rolls[0].sides!==100||result.total!==result.rolls[0].value||edition!=='7')return result.success?'成功':'失敗';const r=result.total,s=result.target;if(r===1)return 'クリティカル';if(r===100||(s<50&&r>=96))return 'ファンブル';if(r<=Math.floor(s/5))return 'イクストリーム成功';if(r<=Math.floor(s/2))return 'ハード成功';return r<=s?'成功':'失敗'}
export function damageBonus(edition,str,siz){const sum=Number(str)+Number(siz);if(edition==='6'){if(sum<=12)return '-1D6';if(sum<=16)return '-1D4';if(sum<=24)return '0';if(sum<=32)return '1D4';return `${Math.floor((sum-41)/16)+2}D6`}if(sum<=64)return '-2';if(sum<=84)return '-1';if(sum<=124)return '0';if(sum<=164)return '1D4';return `${Math.floor((sum-205)/80)+2}D6`}

// The formula is the saved state. Only toggle an additive suffix, leaving
// hand-written expressions (e.g. DB/2) and hit checks untouched.
export function damageBonusToggle(source){
 const raw=source.trim(),f=raw.normalize('NFKC').replace(/\s+/g,'');
 const hasDB=(f.match(/[\p{L}_][\p{L}\p{N}_]*/gu)??[]).some(k=>k.toUpperCase()==='DB');
 if(/[<>=]/.test(f))return {active:hasDB,reason:'命中判定には加算できません。成功後の式に付けてください'};
 if(hasDB){
  if(/^db$/i.test(f))return {active:true,next:''};
  if(/[\p{L}\p{N}_)]\+db$/iu.test(f)){
   const plus=Math.max(raw.lastIndexOf('+'),raw.lastIndexOf('＋'));
   if(plus>=0)return {active:true,next:raw.slice(0,plus).trimEnd()};
  }
  return {active:true,reason:'式にDBが含まれています。変更するには式を直接編集してください'};
 }
 if(!f)return {active:false,reason:'先にダメージ式を入力してください'};
 if(raw.length+3>180)return {active:false,reason:'DBを含めて180文字以内で入力してください'};
 return {active:false,next:raw+'+DB'};
}
