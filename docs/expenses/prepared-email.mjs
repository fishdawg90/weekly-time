import {active} from './model.mjs?v=18';
// Claiming a group or saving another group does not change its PDF contents.
export const emailKey=(group,items)=>JSON.stringify([24,group.id,group.name,group.evidenceRevision||'',items]);
export const unclaimedItems=state=>{const claimed=new Set(state.groups.filter(g=>g.claimed).map(g=>g.id));return active(state).filter(i=>!claimed.has(i.groupId));};
export function preparedEmailCache({read,save,build}){
 const memory=new Map();let queue=Promise.resolve();
 function peek(group,items){const e=memory.get(group.id);return e?.key===emailKey(group,items)?e.value:null;}
 function get(group,items){const key=emailKey(group,items),old=memory.get(group.id);if(old?.key===key)return old.promise;
  const entry={key,value:null};memory.set(group.id,entry);
  entry.promise=(async()=>{let stored;try{stored=await read(group.id);}catch{}let email=stored?.key===key?stored.email:null;
   if(!email){const job=queue.catch(()=>{}).then(()=>build(group,items));queue=job;email=await job;if(memory.get(group.id)===entry)try{await save(group.id,{key,email});}catch{}}
   entry.value=email;return email;
  })();entry.promise.catch(()=>{if(memory.get(group.id)===entry)memory.delete(group.id);});return entry.promise;
 }
 return {peek,get};
}
