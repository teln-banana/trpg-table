// Observers participate in presence and chat, never in publishing game state.
const observerMessages=new Set(['pulse','request','presence-check','portrait-request',
 'materials-request','npc-portrait-request','chat','chat-react','leave','link-down']);
export function maySend(role,type){
 return role!=='spectator'||observerMessages.has(type)
}
export function invitation(raw,watch=false){
 const part=raw.includes('#')?raw.split('#')[1]:raw.includes('=')?raw:'room='+raw;
 const params=new URLSearchParams(part);
 return {secret:params.get('watch')??params.get('room'),kp:params.get('kp')||'',watch:watch||params.has('watch')}
}
export function invitationURL(url,secret,kp,watch){
 const u=new URL(url);
 u.hash=(watch?'watch=':'room=')+secret+(kp?'&kp='+kp:'');
 return u.href
}
export function observerName(name,id){
 return '観戦 · '+(name.trim().slice(0,24)||id.slice(0,4))
}
