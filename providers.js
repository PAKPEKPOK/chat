export const URLS={openrouter:'https://openrouter.ai/api/v1/chat/completions',google:'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',groq:'https://api.groq.com/openai/v1/chat/completions'};
export async function ask(entry,messages,keys,extra={},used=()=>{}){
  const i=entry.indexOf(':'),p=entry.slice(0,i),model=entry.slice(i+1);
  if(!URLS[p]||!keys[p])throw new Error('No key or unknown provider for '+entry);
  const r=await fetch(URLS[p],{method:'POST',headers:{Authorization:'Bearer '+keys[p],'Content-Type':'application/json'},body:JSON.stringify({model,messages,...extra})});
  const d=await r.json(),x=Array.isArray(d)?d[0]:d,out=x.choices?.[0]?.message?.content;
  if(x.usage)used(x.usage,x.choices?.[0]?.finish_reason);
  if(!out)throw new Error(x.error?.message||'Empty reply');
  return out;
}
