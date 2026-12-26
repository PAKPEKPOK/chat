import * as db from './db.js';
import {toBackup,fromBackup,download} from './backup.js';
import {URLS,ask} from './providers.js';
const $=id=>document.getElementById(id);
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
const person=(name,desc)=>({name,desc,chat:[]});
const world=()=>({name:'Eldermere',lore:'A fantasy realm of floating isles, old magic and rival guilds. The moon cracked a century ago.',chars:[person('Narrator','You run an interactive fantasy novel. Describe scenes, voice side characters, never decide my actions. End each reply with 3 choices, each on its own line starting with "> ".'),person('Lyra','A sharp-tongued elven cartographer who owes a debt to the thieves’ guild.')]});
const old=load('cfg',{});
let cfg=load('cfg2',{keys:{openrouter:old.key||''},models:'openrouter:openrouter/free',pick:0}),busy=false,data;
const byOrder=(a,b)=>a.order-b.order;
const here=()=>data.meta.find(m=>m.id==='current')||{};
const worlds=()=>[...data.universes].sort(byOrder);
const W=()=>data.universes.find(u=>u.id===here().universeId)||worlds()[0];
const chars=()=>data.characters.filter(c=>c.universeId===W().id).sort(byOrder);
const C=()=>chars().find(c=>c.id===here().characterId)||chars()[0];
const chat=()=>data.messages.filter(m=>m.characterId===C().id);
const list=()=>cfg.models.split('\n').map(s=>s.trim()).filter(Boolean);
async function commit(ops){
  try{await db.write(ops);data=await db.loadAll()}catch(e){alert('Could not save: '+e.message);throw e}
}
const go=(universeId,characterId)=>commit([['meta',{id:'current',universeId,characterId}]]);
function fill(sel,names,i){sel.replaceChildren(...names.map((n,j)=>new Option(n,j)));sel.value=i}
function bubble(role,text){const p=document.createElement('p');p.className=role;p.textContent=text;$('log').append(p);return p}
function draw(){
  fill($('us'),worlds().map(u=>u.name),worlds().indexOf(W()));fill($('cs'),chars().map(c=>c.name),chars().indexOf(C()));
  fill($('ms'),list().map(m=>m.slice(m.indexOf(':')+1)),cfg.pick);
  $('log').textContent='';
  if(!chat().length)bubble('assistant','Type "Begin" to start, after adding a key under Keys.');
  chat().forEach((m,i)=>{
    const p=bubble(m.role,m.content);
    if(m.by){const s=document.createElement('small');s.textContent='\n'+m.by;p.append(s)}
    if(i===chat().length-1&&m.role==='assistant')m.content.split('\n').filter(l=>l.startsWith('> ')).forEach(l=>{const b=document.createElement('button');b.textContent=l.slice(2);b.onclick=()=>send(b.textContent);$('log').append(b)});
  });
  $('log').scrollTop=$('log').scrollHeight;
}
async function send(text){
  if(!text||busy)return;
  busy=true;
  const w=W(),c=C(),history=chat(),seq=(history.at(-1)?.seq??-1)+1;
  bubble('user',text);$('text').value='';
  const wait=bubble('assistant','Writing…');
  const messages=[{role:'system',content:'World: '+w.name+'\n'+w.lore+'\nYou are '+c.name+'. '+c.desc+'\nStay in character.'},...history.slice(-30).map(({role,content})=>({role,content})),{role:'user',content:text}];
  const all=list();let error='Add a model under Keys';
  for(let n=0;n<all.length;n++){
    const m=all[(cfg.pick+n)%all.length];
    try{
      const out=await ask(m,messages,cfg.keys);
      const row=(role,content,i,by='')=>['messages',{id:db.uid(),universeId:w.id,characterId:c.id,seq:seq+i,role,content,by}];
      await commit([row('user',text,0),row('assistant',out,1,m)]);
      busy=false;return draw();
    }catch(e){error=e.message}
  }
  $('text').value=text;wait.textContent='Not sent: '+error;busy=false;
}
$('send').onclick=()=>send($('text').value.trim());
$('us').onchange=async e=>{if(!busy)await go(worlds()[e.target.value].id);draw()};
$('cs').onchange=async e=>{if(!busy)await go(W().id,chars()[e.target.value].id);draw()};
$('ms').onchange=e=>{cfg.pick=+e.target.value;localStorage.setItem('cfg2',JSON.stringify(cfg))};
function edit(){$('un').value=W().name;$('ul').value=W().lore;$('cn').value=C().name;$('cd').value=C().desc;if(!$('ed').open)$('ed').showModal()}
async function keep(){await commit([['universes',{...W(),name:$('un').value,lore:$('ul').value}],['characters',{...C(),name:$('cn').value,desc:$('cd').value}]]);draw()}
const fresh=(universeId,name,desc,order)=>({id:db.uid(),universeId,name,desc,order});
$('eb').onclick=()=>{if(!busy)edit()};
$('ok').onclick=async()=>{await keep();$('ed').close()};
$('nc').onclick=async()=>{await keep();const c=fresh(W().id,'New character','',Date.now());await commit([['characters',c]]);await go(c.universeId,c.id);draw();edit()};
$('nu').onclick=async()=>{await keep();const u={id:db.uid(),name:'New world',lore:'',order:Date.now()},c=fresh(u.id,'Narrator',world().chars[0].desc,0);await commit([['universes',u],['characters',c]]);await go(u.id,c.id);draw();edit()};
const wipe=()=>chat().map(m=>['messages',m.id,true]);
$('rc').onclick=async()=>{if(confirm('Erase this chat?')){await commit(wipe());draw();$('ed').close()}};
$('dc').onclick=async()=>{if(chars().length>1&&confirm('Delete this character?')){await commit([...wipe(),['characters',C().id,true]]);draw();$('ed').close()}};
$('sb').onclick=()=>{for(const p in URLS)$(p).value=cfg.keys[p]||'';$('models').value=cfg.models;$('st').showModal()};
$('save').onclick=()=>{for(const p in URLS)cfg.keys[p]=$(p).value.trim();cfg.models=$('models').value;cfg.pick=0;localStorage.setItem('cfg2',JSON.stringify(cfg));$('st').close();draw()};
const saveBackup=()=>download('myworlds-'+Date.now()+'.json',toBackup(data));
$('bk').onclick=()=>{if(!busy)$('bd').showModal()};
$('bx').onclick=()=>$('bd').close();
$('ex').onclick=saveBackup;
$('old').onclick=()=>{const raw=localStorage.getItem('db');raw?download('myworlds-old.json',raw):alert('No old data found')};
$('im').onchange=async e=>{
  try{
    const next=fromBackup(await e.target.files[0].text());
    if(confirm('Replace all current worlds? A backup of them downloads first.')){saveBackup();await db.replaceAll(next);data=await db.loadAll();draw();$('bd').close()}
  }catch(x){alert('Import failed: '+x.message)}
  e.target.value='';
};
try{
  data=await db.migrate(localStorage.getItem('db'),{u:[world()],ui:0,ci:0});
  navigator.storage?.persist?.();
  draw();
}catch(e){$('log').textContent='Could not open your data: '+e.message+'. Your old data was not changed.';$('send').disabled=true}
