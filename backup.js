// Only these fields are ever exported or imported, so API keys cannot slip in.
const FIELDS={universes:['id','name','lore','order','genre','description','archived','lastPlayed','style','pacing','rules','control','scene','quests','relationships','timeline','memories','summarised','assistant'],characters:['id','universeId','name','desc','order','isPlayer','appearance','personality','background','goals','secrets','revealed','abilities','relationship'],messages:['id','universeId','characterId','seq','role','content','by'],meta:['id','universeId','characterId','assistant']};
const pick=data=>Object.fromEntries(Object.entries(FIELDS).map(([s,f])=>[s,data[s].map(v=>Object.fromEntries(f.filter(k=>v[k]!==undefined).map(k=>[k,v[k]])))]));
export const toBackup=data=>JSON.stringify({app:'myworlds',version:1,exportedAt:new Date().toISOString(),data:pick(data)},null,1);
export function fromBackup(text){
  const b=JSON.parse(text);
  if(b.app!=='myworlds'||b.version!==1||!Object.keys(FIELDS).every(s=>Array.isArray(b.data?.[s])))throw new Error('Not a My Worlds backup');
  const d=pick(b.data),worlds=new Set(d.universes.map(u=>u.id)),chars=new Map(d.characters.map(c=>[c.id,c.universeId]));
  const ok=worlds.size&&d.universes.every(u=>u.id&&typeof u.name==='string')&&d.characters.every(c=>c.id&&worlds.has(c.universeId))&&[...worlds].every(w=>d.characters.some(c=>c.universeId===w&&!c.isPlayer))&&[...worlds].every(w=>d.characters.some(c=>c.universeId===w))&&d.messages.every(m=>m.id&&chars.get(m.characterId)===m.universeId&&typeof m.content==='string'&&['user','assistant'].includes(m.role))&&d.meta.every(m=>m.id);
  if(!ok)throw new Error('Backup is damaged');
  return d;
}
export function download(name,text){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
