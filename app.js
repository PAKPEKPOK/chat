import * as db from './db.js?v=5';
import {toBackup,fromBackup,download} from './backup.js?v=5';
import {URLS,ask} from './providers.js?v=5';
import {buildMessages,CONTROL} from './context.js?v=5';
import {openMemory} from './memory.js?v=5';
const $=id=>document.getElementById(id);
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
const person=(name,desc)=>({name,desc,chat:[]});
const world=()=>({name:'Eldermere',lore:'A fantasy realm of floating isles, old magic and rival guilds. The moon cracked a century ago.',chars:[person('Narrator','You run an interactive fantasy novel. Describe scenes, voice side characters, never decide my actions. End each reply with 3 choices, each on its own line starting with "> ".'),person('Lyra','A sharp-tongued elven cartographer who owes a debt to the thieves’ guild.')]});
const old=load('cfg',{});
let cfg=load('cfg2',{keys:{openrouter:old.key||''},models:'openrouter:openrouter/free',pick:0}),busy=false,data;
import {openAssistant} from './assistant.js?v=5';
const byOrder=(a,b)=>a.order-b.order;
const here=()=>data.meta.find(m=>m.id==='current')||{};
const worlds=()=>[...data.universes].sort(byOrder);
const W=()=>data.universes.find(u=>u.id===here().universeId)||worlds()[0];
const all_=id=>data.characters.filter(c=>c.universeId===id).sort(byOrder);
const chars=()=>all_(W().id).filter(c=>!c.isPlayer);
const C=()=>chars().find(c=>c.id===here().characterId)||chars()[0];
const chat=()=>data.messages.filter(m=>m.characterId===C().id);
const list=()=>cfg.models.split('\n').map(s=>s.trim()).filter(s=>s&&!/astra/i.test(s));
async function commit(ops){
  try{await db.write(ops);data=await db.loadAll()}catch(e){alert('Could not save: '+e.message);throw e}
}
const go=(universeId,characterId)=>commit([['meta',{id:'current',universeId,characterId}]]);
function fill(sel,names,i){sel.replaceChildren(...names.map((n,j)=>new Option(n,j)));sel.value=i}
function bubble(role,text){const p=document.createElement('p');p.className=role;p.textContent=text;$('log').append(p);return p}
function draw(){
  fill($('cs'),chars().map(c=>c.name),chars().indexOf(C()));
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
  busy=true;$('back').disabled=true;
  const w=W(),c=C(),history=chat(),seq=(history.at(-1)?.seq??-1)+1;
  bubble('user',text);$('text').value='';
  const wait=bubble('assistant','Writing…');
  const messages=buildMessages(w,data.characters,c,history,text);
  const all=list();let error='Add a model under Keys';
  for(let n=0;n<all.length;n++){
    const m=all[(cfg.pick+n)%all.length];
    try{
      const out=await ask(m,messages,cfg.keys);
      const row=(role,content,i,by='')=>['messages',{id:db.uid(),universeId:w.id,characterId:c.id,seq:seq+i,role,content,by}];
      await commit([row('user',text,0),row('assistant',out,1,m),['universes',{...w,lastPlayed:Date.now()}]]);
      busy=false;$('back').disabled=false;return draw();
    }catch(e){error=e.message}
  }
  $('text').value=text;wait.textContent='Not sent: '+error;busy=false;$('back').disabled=false;
}
$('send').onclick=()=>send($('text').value.trim());
$('cs').onchange=async e=>{if(!busy)await go(W().id,chars()[e.target.value].id);draw()};
$('ms').onchange=e=>{cfg.pick=+e.target.value;localStorage.setItem('cfg2',JSON.stringify(cfg))};
// One form for universes and characters. Every field except the name is optional.
function form(title,fields,value,extra=[]){
  $('ft').textContent=title;
  const inputs=fields.map(([key,label,type])=>{
    const l=document.createElement('label'),i=document.createElement(type==='area'?'textarea':'input');
    if(type==='check'){i.type='checkbox';i.checked=!!value[key];l.append(i,' '+label)}else{i.value=value[key]||'';if(key==='name')i.required=true;l.append(label,i)}
    return [key,i,l];
  });
  $('ff').replaceChildren(...inputs.map(x=>x[2]));
  $('fx').replaceChildren(...extra.map(([label,run])=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{$('fd').close();run()};return b}));
  $('fd').returnValue='';$('fd').showModal();
  return new Promise(ok=>$('fd').onclose=()=>ok($('fd').returnValue==='ok'?{...value,...Object.fromEntries(inputs.map(([k,i])=>[k,i.type==='checkbox'?i.checked:i.value]))}:null));
}
const WORLD=[['name','Name'],['genre','Genre'],['description','Short description','area'],['lore','Lore','area'],['scene','Current scene','area'],['quests','Quests','area'],['relationships','Relationships','area'],['timeline','Timeline','area'],['style','Narration style'],['pacing','Pacing'],['rules','Rules','area'],['control','Player-character control','area']];
const PERSON=[['name','Name'],['desc','Summary or instructions','area'],['appearance','Appearance','area'],['personality','Personality','area'],['background','Background','area'],['goals','Goals','area'],['abilities','Abilities','area'],['relationship','Relationship state','area'],['secrets','Secrets (hidden from the AI)','area'],['revealed','Secrets have been revealed','check']];
const fresh=(universeId,name,desc,order=Date.now())=>({id:db.uid(),universeId,name,desc,order});
async function editWorld(u){
  const v=await form('Universe',WORLD,{control:CONTROL,...u});
  if(v){await commit([['universes',v]]);show()}
}
async function editPerson(c,title){
  const canDelete=data.characters.some(x=>x.id===c.id)&&(c.isPlayer||chars().length>1);
  const msgs=()=>data.messages.filter(m=>m.characterId===c.id).map(m=>['messages',m.id,true]);
  const v=await form(title,PERSON,c,canDelete?[['Restart chat',async()=>{if(confirm('Erase this chat?')){await commit(msgs());draw()}}],['Delete',async()=>{if(confirm('Delete '+c.name+' and their chat?')){await commit([...msgs(),['characters',c.id,true]]);draw()}}]]:[['Restart chat',async()=>{if(confirm('Erase this chat?')){await commit(msgs());draw()}}]]);
  if(v){await commit([['characters',v]]);if(!v.isPlayer)await go(v.universeId,v.id);draw()}
}
async function duplicate(u){
  const id=db.uid(),map=new Map();
  const people=all_(u.id).map(c=>{const n=db.uid();map.set(c.id,n);return ['characters',{...c,id:n,universeId:id}]});
  const msgs=data.messages.filter(m=>m.universeId===u.id).map(m=>['messages',{...m,id:db.uid(),universeId:id,characterId:map.get(m.characterId)}]);
  const memories=(u.memories||[]).map(m=>({...m,id:db.uid(),characterId:map.get(m.characterId)||''}));
  await commit([['universes',{...u,memories,summarised:{},assistant:undefined,id,name:u.name+' (copy)',order:Date.now()}],...people,...msgs]);show();
}
async function remove(u){
  if(data.universes.length<2)return alert('Keep at least one universe. Create another first.');
  if(!confirm('Permanently delete '+u.name+', its characters and chats? Archive is the safer choice.'))return;
  await commit([['universes',u.id,true],...all_(u.id).map(c=>['characters',c.id,true]),...data.messages.filter(m=>m.universeId===u.id).map(m=>['messages',m.id,true])]);show();
}
let archived=false;
const el=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e};
function show(){
  $('story').hidden=true;$('lib').hidden=false;
  $('arch').textContent=archived?'Show active':'Show archived';
  const cards=worlds().filter(u=>!!u.archived===archived).sort((a,b)=>(b.lastPlayed||0)-(a.lastPlayed||0)).map(u=>{
    const card=el('article',''),row=el('div','');row.className='row';
    const player=all_(u.id).find(c=>c.isPlayer);
    const button=(label,run)=>{const b=el('button',label);b.onclick=run;row.append(b)};
    button('Continue',async()=>{await go(u.id,u.id===here().universeId?here().characterId:undefined);$('lib').hidden=true;$('story').hidden=false;history.pushState(1,'');draw()});
    button('Assistant',()=>assist(u.id));button('Edit',()=>editWorld(u));button('Duplicate',()=>duplicate(u));
    button(u.archived?'Restore':'Archive',async()=>{await commit([['universes',{...u,archived:!u.archived}]]);show()});
    button('Delete',()=>remove(u));
    card.append(el('h3',u.name),el('small',[u.genre,player&&'Playing '+player.name,u.lastPlayed?'Last played '+new Date(u.lastPlayed).toLocaleDateString():'Not played yet'].filter(Boolean).join(', ')),el('p',u.description||u.lore||''),row);
    return card;
  });
  $('cards').replaceChildren(...(cards.length?cards:[el('p',archived?'Nothing archived.':'No universes yet. Tap New universe.')]));
}
async function askAny(messages){
  let error=new Error('Add a model under Keys');
  const all=list();
  for(let n=0;n<all.length;n++){try{return await ask(all[(cfg.pick+n)%all.length],messages,cfg.keys)}catch(e){error=e}}
  throw error;
}
$('mem').onclick=()=>{if(!busy)openMemory({universe:W,speaker:C(),people:all_(W().id),history:chat(),ask:askAny,save:u=>commit([['universes',u]])})};
const ASTRA='openrouter:openai/gpt-6.3-astra';
const helper=()=>({model:cfg.assistant??ASTRA,cap:+cfg.cap||8000});
let note='';
// One chosen model, one attempt: a paid request is never retried or swapped on its own.
async function askAssistant(messages){
  const {model,cap}=helper();note='';
  if(!model)return askAny(messages);
  if(!cfg.keys[model.split(':')[0]])throw new Error('Add the key for '+model+' under Keys');
  if(!/(:free|\/free)$/.test(model)){
    const tokens=Math.ceil(JSON.stringify(messages).length/4);
    const cost=/gpt-6\.3-astra/.test(model)?'Estimated input $'+(tokens*8/1e6).toFixed(3)+', output up to $'+(cap*40/1e6).toFixed(2)+'.':'Check this model\'s price.';
    if(!confirm('Paid request to '+model+'\nAbout '+tokens+' tokens in, at most '+cap+' out.\n'+cost))throw new Error('Cancelled');
  }
  try{
    return await ask(model,messages,cfg.keys,{max_tokens:cap},(u,why)=>{note='Used '+u.prompt_tokens+' tokens in, '+u.completion_tokens+' out'+(u.cost!=null?', cost $'+Number(u.cost).toFixed(3):'')+(why==='length'?'. The reply hit the output limit':'')+'.'});
  }catch(e){throw new Error(e.message+(note?' ('+note+')':''))}
}
function assist(id){
  const record=()=>id?data.universes.find(u=>u.id===id):data.meta.find(m=>m.id==='brainstorm')||{id:'brainstorm'};
  openAssistant({world:!!id,record,ask:askAssistant,note:()=>note,label:()=>helper().model||'Roleplay models',narrator:world().chars[0].desc,write:commit,closed:show,
    people:()=>id?all_(id):[],
    messages:()=>all_(id).flatMap(c=>data.messages.filter(m=>m.universeId===id&&m.characterId===c.id))});
}
$('brain').onclick=()=>assist();
window.onpopstate=()=>{if(busy)history.pushState(1,'');else show()};
$('arch').onclick=()=>{archived=!archived;show()};
$('back').onclick=()=>history.back();
$('nu').onclick=async()=>{const u={id:db.uid(),name:'',order:Date.now()},v=await form('New universe',WORLD,{control:CONTROL,...u});if(v){await commit([['universes',v],['characters',fresh(v.id,'Narrator',world().chars[0].desc,0)]]);archived=false;show()}};
$('eu').onclick=()=>{if(!busy)form('Universe',WORLD,{control:CONTROL,...W()}).then(async v=>{if(v){await commit([['universes',v]]);draw()}})};
$('ec').onclick=()=>{if(!busy)editPerson(C(),'Character')};
$('nc').onclick=()=>{if(!busy)editPerson(fresh(W().id,'',''),'New character')};
$('pc').onclick=()=>{if(!busy)editPerson(all_(W().id).find(c=>c.isPlayer)||{...fresh(W().id,'',''),isPlayer:true},'My character')};
$('sb').onclick=()=>{for(const p in URLS)$(p).value=cfg.keys[p]||'';$('models').value=cfg.models;$('amodel').value=helper().model;$('cap').value=helper().cap;$('st').showModal()};
$('save').onclick=()=>{for(const p in URLS)cfg.keys[p]=$(p).value.trim();cfg.models=$('models').value;cfg.assistant=$('amodel').value.trim();cfg.cap=Math.min(32000,Math.max(500,+$('cap').value||8000));cfg.pick=0;localStorage.setItem('cfg2',JSON.stringify(cfg));$('st').close();draw()};
const saveBackup=()=>download('myworlds-'+Date.now()+'.json',toBackup(data));
$('bk').onclick=()=>{if(!busy)$('bd').showModal()};
$('bx').onclick=()=>$('bd').close();
$('ex').onclick=saveBackup;
$('old').onclick=()=>{const raw=localStorage.getItem('db');raw?download('myworlds-old.json',raw):alert('No old data found')};
$('im').onchange=async e=>{
  try{
    const next=fromBackup(await e.target.files[0].text());
    if(confirm('Replace all current worlds? A backup of them downloads first.')){saveBackup();await db.replaceAll(next);data=await db.loadAll();show();$('bd').close()}
  }catch(x){alert('Import failed: '+x.message)}
  e.target.value='';
};
try{
  data=await db.migrate(localStorage.getItem('db'),{u:[world()],ui:0,ci:0});
  navigator.storage?.persist?.();
  show();
}catch(e){$('cards').textContent='Could not open your data: '+e.message+'. Your old data was not changed.';$('nu').disabled=true}
