// Builds one request from a single universe's records only.
const lines=(o,keys)=>keys.filter(([k])=>o[k]).map(([k,l])=>l+': '+o[k]).join('\n');
// Secrets are left out entirely until marked as revealed.
export const profile=c=>[c.name,lines(c,[['desc','Summary'],['appearance','Appearance'],['personality','Personality'],['background','Background'],['goals','Goals'],['abilities','Abilities'],['relationship','Relationship with the player'],...(c.revealed?[['secrets','Revealed secret']]:[])])].filter(Boolean).join('\n');
export const CONTROL="Never write the player character's dialogue, actions, decisions or thoughts.";
export function buildMessages(universe,characters,speaker,history,text){
  const mine=characters.filter(c=>c.universeId===universe.id);
  const player=mine.find(c=>c.isPlayer),npcs=mine.filter(c=>!c.isPlayer&&c.id!==speaker.id);
  const system=['World: '+universe.name,lines(universe,[['genre','Genre'],['lore','Lore'],['style','Narration style'],['pacing','Pacing'],['rules','Rules'],['scene','Current scene'],['quests','Quests'],['relationships','Relationships'],['timeline','Timeline']]),
    'Player control: '+(universe.control||CONTROL),
    player&&'Player character:\n'+profile(player),
    npcs.length&&'Other characters:\n'+npcs.map(profile).join('\n\n'),
    'You are:\n'+profile(speaker)+'\nStay in character.'].filter(Boolean).join('\n\n');
  return [{role:'system',content:system},...history.slice(-30).map(({role,content})=>({role,content})),{role:'user',content:text}];
}
