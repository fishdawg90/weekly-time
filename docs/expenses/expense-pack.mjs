import {emailPack} from './email-pack.mjs?v=22';
import {ready,oracleTSV,oracleJSON,mileageTSV} from './model.mjs?v=18';
import {zip,report,safeName,blobBase64} from './pack.mjs?v=18';
// Build from an immutable snapshot. Never mutate browser data while preparing a share.
export async function buildExpensePack(group,items,state,getFile,makeEmail=emailPack){
 const records=new Map(),entries=[],evidence={},files=[];
 for(const id of new Set(items.flatMap(i=>i.attachments))){const f=await getFile(id);if(!f)throw Error('An attachment is missing. Check the group before exporting.');records.set(id,f);files.push({id:f.id,name:f.name,original:await blobBase64(f.original),edited:f.edited?await blobBase64(f.edited):null});}
 for(let n=0;n<items.length;n++){const i=items[n];evidence[i.id]=[];for(let a=0;a<i.attachments.length;a++){const f=records.get(i.attachments[a]),prefix=String(n+1).padStart(3,'0')+'-'+(a+1),path='evidence/'+prefix+'-'+safeName(f.name);entries.push({name:path,blob:f.original});evidence[i.id].push({path,label:'Original '+(a+1)});if(f.edited){const ep='evidence/'+prefix+'-enhanced.jpg';entries.push({name:ep,blob:f.edited});evidence[i.id].push({path:ep,label:'Enhanced '+(a+1)});}}}
 const portable={format:'weekly-expenses-backup',version:1,exported:new Date().toISOString(),state:{...state,groups:state.groups.filter(g=>g.id==='inbox'||g.id===group.id),items},files};
 const receipts=items.filter(i=>!i.mileage),mileage=items.filter(i=>i.mileage);
 entries.push({name:'summary.html',text:report(group,items,evidence)},{name:'summary.tsv',text:oracleTSV(items)},{name:'oracle.txt',text:receipts.length&&receipts.every(ready)?oracleTSV(items):'Complete and check receipt expenses before copying them to Oracle.'},{name:'restore.json',text:JSON.stringify(portable)},{name:'oracle-expenses.json',text:JSON.stringify(oracleJSON(items),null,2)});
 if(mileage.length)entries.push({name:'mileage-summary.tsv',text:mileageTSV(mileage)},{name:'oracle-mileage.txt',text:mileage.every(ready)?mileageTSV(mileage):'Complete and check mileage before copying to Oracle.'});
 let email,warning='';try{email=await makeEmail(group,items,id=>records.get(id));}catch(error){warning='Combined PDF unavailable: '+error.message;email=await emailPack(group,items,id=>records.get(id),async()=>null);}
 for(const f of email.files)entries.push({name:f.name,blob:f});
 entries.push({name:'email.txt',text:email.text});if(email.copyURL)entries.push({name:'oracle-copy-link.txt',text:email.copyURL});
 const blob=await zip(entries),file=new File([blob],safeName(group.name)+'-expenses.zip',{type:'application/zip'});
 return {file,email,bytes:blob.size,warning};
}
export function groupPackKey(group,items,revision){return JSON.stringify([24,group.id,group.name,group.evidenceRevision||'',items]);}
