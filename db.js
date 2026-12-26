export const STORES=['universes','characters','messages','meta'];
export const uid=()=>crypto.randomUUID();
const done=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
let handle;
function open(){
  return handle??=new Promise((ok,no)=>{
    const r=indexedDB.open('myworlds',1);
    r.onupgradeneeded=()=>STORES.forEach(s=>r.result.createObjectStore(s,{keyPath:'id'}));
    r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);
  });
}
// One transaction: either every change is saved or none is.
export async function write(ops,clear=false){
  const tx=(await open()).transaction(STORES,'readwrite');
  return new Promise((ok,no)=>{
    tx.oncomplete=()=>ok();tx.onabort=()=>no(tx.error||new Error('Save failed'));
    if(clear)STORES.forEach(s=>tx.objectStore(s).clear());
    ops.forEach(([s,v,del])=>del?tx.objectStore(s).delete(v):tx.objectStore(s).put(v));
  });
}
export async function loadAll(){
  const tx=(await open()).transaction(STORES),data={};
  await Promise.all(STORES.map(async s=>data[s]=await done(tx.objectStore(s).getAll())));
  data.messages.sort((a,b)=>a.seq-b.seq);
  return data;
}
export const replaceAll=data=>write(STORES.flatMap(s=>data[s].map(v=>[s,v])),true);
export function fromLegacy(old){
  const data={universes:[],characters:[],messages:[],meta:[]};
  old.u.forEach((w,i)=>{
    const universeId=uid();
    data.universes.push({id:universeId,name:w.name,lore:w.lore,order:i});
    w.chars.forEach((c,j)=>{
      const characterId=uid();
      data.characters.push({id:characterId,universeId,name:c.name,desc:c.desc,order:j});
      c.chat.forEach((m,seq)=>data.messages.push({id:uid(),universeId,characterId,seq,role:m.role,content:m.content,by:m.by||''}));
      if(i===old.ui&&j===old.ci)data.meta.push({id:'current',universeId,characterId});
    });
  });
  return data;
}
const print=d=>JSON.stringify(STORES.map(s=>d[s].map(v=>JSON.stringify(v,Object.keys(v).sort())).sort()));
// Runs once. The old localStorage data is only read, never changed.
export async function migrate(raw,seed){
  const current=await loadAll();
  if(current.universes.length)return current;
  const data=fromLegacy(raw?JSON.parse(raw):seed);
  await replaceAll(data);
  const saved=await loadAll();
  if(print(saved)!==print(data)){await write([],true);throw new Error('Migration check failed')}
  return saved;
}
