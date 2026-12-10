import {bookmarkURL} from './oracle-bookmark.mjs?v=23';
import {sharePack} from './share.mjs?v=16';
import {emailPack} from './email-pack.mjs?v=22';
import {preparedEmailCache,unclaimedItems} from './prepared-email.mjs?v=24';
import {buildExpensePack,groupPackKey} from './expense-pack.mjs?v=24';
import {pdfViewer} from './pdf-viewer.mjs?v=3';
import {inAppBack,backTarget} from './navigation.mjs?v=3';
import {empty,uid,newItem,active,ready,missing,sums,merge,validate,oracleTSV,oracleJSON,CATEGORIES,CURRENCIES,moveItems,newMileage,mileageAmount,mileageDescription,mileageTSV,routeURL} from './model.mjs?v=18';
import {load,write,file,db} from './db.mjs?v=18';
import {zip,report,safeName,blobBase64,dataBlob} from './pack.mjs?v=18';
import {imageEditor} from './editor.mjs?v=12';
import {swipeExpense} from './swipe.mjs?v=5';
const $=id=>document.getElementById(id),el=(t,c,text)=>{const e=document.createElement(t);if(c)e.className=c;if(text!==undefined)e.textContent=text;return e;};
const preparedPacks=new Map();let prepareQueue=Promise.resolve(),exportGroupId=null,exportRun=0;
let state,groupId=null,itemId=null,filter='active',renameId=null,groupContext=null,zoom=1,urls=[],viewerURL=null,toastTimer,saveTimer,dirty=false,serial=Promise.resolve(),packURL=null,packFile=null,emailFiles=[],emailMessage='',emailPDFURL=null,installEvent;
const money=(c,n)=>new Intl.NumberFormat('en-GB',{style:'currency',currency:c}).format(n);
const amounts=items=>Object.entries(sums(items)).map(([c,n])=>money(c,n)).join(' · ');
const itemsFor=id=>active(state).filter(i=>i.groupId===id).sort((a,b)=>a.created-b.created);
const currentItem=()=>state.items.find(i=>i.id===itemId);
function toast(s,undo){clearTimeout(toastTimer);const t=$('toast');t.replaceChildren(document.createTextNode(s));if(undo){const b=el('button','toast-undo','Undo');b.onclick=action(async()=>{await undo();toast('Expense restored.');});t.append(b);}t.hidden=false;toastTimer=setTimeout(()=>t.hidden=true,undo?9000:4500);}
function fail(e){console.error(e);toast(e.message||String(e));$('save-state').textContent='Could not save — please export a backup';}
function persist(files=[]){if(files.length){const changed=new Set(files.map(f=>f.id));for(const g of state.groups)if(state.items.some(i=>i.groupId===g.id&&i.attachments.some(id=>changed.has(id))))g.evidenceRevision=uid();}serial=serial.catch(()=>{}).then(async()=>{await write(state,files);$('save-state').textContent='Saved';setTimeout(()=>{$('save-state').textContent='';},1800);});return serial;}
function action(fn){return async e=>{try{await fn(e);}catch(err){fail(err);}};}
const dialogOrder=[];
const backNav=inAppBack({hasContent:()=>!!groupId||document.querySelector('dialog[open]'),onError:fail,back:async()=>{
 const open=dialogOrder.filter(id=>$(id).open);for(const d of document.querySelectorAll('dialog[open]'))if(!open.includes(d.id))open.push(d.id);
 const target=backTarget(open,groupId);if(target.kind==='dialog'){if(target.id==='item-dialog')await closeItem();else $(target.id).close();}else if(target.kind==='group')home();
}});
for(const d of document.querySelectorAll('dialog'))new MutationObserver(()=>{const index=dialogOrder.indexOf(d.id);if(index>=0)dialogOrder.splice(index,1);if(d.open){dialogOrder.push(d.id);backNav.arm();}}).observe(d,{attributes:true,attributeFilter:['open']});
function dialog(id){$(id).showModal();backNav.arm();}
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>b.closest('dialog').close();
function revokeCards(){urls.forEach(URL.revokeObjectURL);urls=[];}
async function thumbnail(id,target){const f=await file(id);if(!f||!target.isConnected)return;if(f.original.type.startsWith('image/')){const url=URL.createObjectURL(f.edited||f.original);urls.push(url);const img=el('img','thumb');img.alt='Receipt';img.src=url;target.replaceWith(img);}else target.textContent='PDF';}
function drawHome(){
 revokeCards();
 const groups=state.groups.filter(g=>g.id!=='inbox'||itemsFor(g.id).length),target=$('groups');target.replaceChildren();let shown=0;
 for(const g of groups){
  const items=itemsFor(g.id),done=items.filter(ready).length,isReady=items.length>0&&done===items.length;
  if(filter==='active'&&g.claimed||filter==='ready'&&(g.claimed||!isReady)||filter==='claimed'&&!g.claimed)continue;
  shown++;
  const row=el('button','group-row'),info=el('div','group-info'),line=el('div','group-line'),meta=el('div','group-meta');
  line.append(el('b','',g.name),el('span','group-total',amounts(items)||'—'));
  meta.append(el('span','',items.length+' expense'+(items.length===1?'':'s')),el('span','',g.claimed?'Claimed':isReady?'Ready':items.length?items.length-done+' to complete':''));
  info.append(line,meta);row.append(info,el('span','group-chevron','›'));row.onclick=()=>showGroup(g.id);
  const wrap=el('div','group-entry');wrap.append(row);target.append(wrap);
  if(isReady&&!g.claimed){
   const actions=el('div','group-quick-actions'),send=el('button','group-send','Share PDF');send.type='button';send.setAttribute('aria-label','Share PDF for '+g.name);actions.append(send);wrap.append(actions);
   const use=email=>{if(!send.isConnected)return;send.disabled=false;send.textContent=email.files.length?'Share PDF':'Share details';send.onclick=()=>quickPDF(g.id,email);};
   const cached=emailCache.peek(g,items);if(cached)use(cached);else{send.disabled=true;send.textContent='Preparing PDF…';emailCache.get(structuredClone(g),structuredClone(items)).then(use).catch(()=>{if(!send.isConnected)return;send.disabled=false;send.textContent='Retry PDF';send.onclick=()=>{send.disabled=true;send.textContent='Preparing PDF…';emailCache.get(structuredClone(g),structuredClone(items)).then(use).catch(e=>{send.disabled=false;send.textContent='Retry PDF';toast(e.message);});};});}
   if(g.exportOpened){const claim=el('button','group-claim','Mark claimed');claim.type='button';claim.setAttribute('aria-label','Mark '+g.name+' claimed');claim.onclick=action(()=>setClaimed(g.id,true));actions.append(claim);}
  }


 }
 $('group-count').textContent=shown||'';
 $('all-groups-total').textContent='Unclaimed: '+(amounts(unclaimedItems(state))||money('GBP',0));
 if(!shown){const box=el('div','empty');box.append(el('h3','',filter==='ready'?'No groups ready':filter==='claimed'?'No claimed groups':'No groups yet'),el('p','',filter==='active'?'Create a group or add an expense.':'Choose another filter to see your groups.'));target.append(box);}
}
function drawGroup(){
 const g=state.groups.find(g=>g.id===groupId);if(!g)return home();revokeCards();
 const items=itemsFor(groupId),done=items.filter(ready).length;
 $('group-title').textContent=g.name;
 $('group-progress').textContent=items.length+' expense'+(items.length===1?'':'s')+' · '+done+' ready'+(amounts(items)?' · '+amounts(items):'')+(g.claimed?' · Claimed':'');
 $('complete-group').disabled=!items.some(i=>!ready(i));
 $('pack-group').disabled=$('move-group').disabled=!items.length;
 $('claim-group').textContent=g.claimed?'Reopen group':'Mark claimed';
 $('claim-group').disabled=!g.claimed&&(!items.length||!items.every(ready));
 $('rename-group').hidden=groupId==='inbox';
 const list=$('items');list.replaceChildren();
 for(const i of items){
  const b=el('button','expense-row'),thumb=el('span','thumb',i.mileage?'↗':i.text?'≡':'▤'),info=el('div','row-info'),value=el('div','row-amount');
  info.append(el('b','',i.description||'Untitled expense'),el('small','',[i.date||'No date',i.mileage?i.mileage.miles+' mi · 25p/mi':i.reference||'No expense type'].join(' · ')));
  value.append(el('b','',Number(i.amount)>0?money(i.currency||'GBP',Number(i.amount)):'—'),el('small','',ready(i)?'Ready':missing(i).length?missing(i).length+' missing':'Review'));
  b.append(thumb,info,value);
  const row=el('div','expense-swipe'),del=el('button','expense-delete','Delete');del.setAttribute('aria-label','Delete '+(i.description||'expense'));
  row.append(b,del);swipeExpense(row,del,action(()=>openItem(i.id)),action(()=>deleteExpense(i)));list.append(row);
  if(i.attachments[0])thumbnail(i.attachments[0],thumb).catch(fail);
 }
 if(!items.length){const box=el('div','empty');box.append(el('h3','','No expenses'),el('p','','Add a receipt or enter one manually.'));list.append(box);}
}
function home(){groupId=null;$('home').hidden=false;$('group-view').hidden=true;drawHome();scrollTo(0,0);}
function showGroup(id){groupId=id;backNav.arm();$('home').hidden=true;$('group-view').hidden=false;drawGroup();scrollTo(0,0);}
function redraw(){if(groupId)drawGroup();else drawHome();}
function fillGroups(select,id){select.replaceChildren(...state.groups.filter(g=>!g.claimed||g.id===id).map(g=>new Option(g.name,g.id)));select.value=id||'inbox';}
function capture(){fillGroups($('capture-group-select'),groupId||'inbox');dialog('capture-dialog');}
$('capture-home').onclick=$('capture-group').onclick=()=>capture();$('back-home').onclick=home;
$('group-filter').onchange=()=>{filter=$('group-filter').value;drawHome();};
$('group-more').onclick=()=>dialog('group-actions-dialog');
$('group-actions-dialog').addEventListener('click',e=>{if(e.target.closest('[data-group-action]'))$('group-actions-dialog').close();},true);
document.querySelector('.brand').onclick=e=>{e.preventDefault();home();};
function groupDialog(id=null,context=null){renameId=id;groupContext=context;$('group-dialog-title').textContent=id?'Rename group':'New group';$('group-name').value=id?state.groups.find(g=>g.id===id).name:'';dialog('group-dialog');$('group-name').focus();}
$('new-group').onclick=()=>groupDialog();$('rename-group').onclick=()=>groupDialog(groupId);
$('group-form').onsubmit=action(async e=>{e.preventDefault();const name=$('group-name').value.trim();if(!name)return;let id=renameId;if(id)state.groups.find(g=>g.id===id).name=name;else{ id=uid();state.groups.push({id,name,claimed:false,created:Date.now()});}await persist();$('group-dialog').close();if(groupContext==='item'){$('item-group').add(new Option(name,id));$('item-group').value=id;formData();await persist();requirements();toast('Moved to '+name+'.');}else showGroup(id);groupContext=null;});
$('camera-btn').onclick=()=>$('camera').click();$('photos-btn').onclick=()=>$('photos').click();$('files-btn').onclick=()=>$('files').click();
async function ingest(files,group,attach=false){const accepted=Array.from(files).filter(f=>f.type.startsWith('image/')||f.type==='application/pdf'||/\.pdf$/i.test(f.name));if(accepted.length!==files.length)toast('Only images and PDFs can be added.');if(accepted.some(f=>f.size>40*1024*1024))throw Error('Choose files smaller than 40 MB each.');if(!accepted.length)return;const writes=[],added=[];for(const f of accepted){const record={id:uid(),name:f.name||'receipt.jpg',original:f};writes.push(record);if(attach)currentItem().attachments.push(record.id);else{const i=newItem(group,record.id);state.items.push(i);added.push(i);}}if(attach){currentItem().reviewed=false;state.groups.find(g=>g.id===currentItem().groupId).claimed=false;}else state.groups.find(g=>g.id===group).claimed=false;await persist(writes);redraw();if($('capture-dialog').open)$('capture-dialog').close();if(!attach)await openItem(added[0].id);else await renderEvidence();if(accepted.length===1&&accepted[0].type.startsWith('image/'))await editImage(writes[0]);else toast(`${accepted.length} file${accepted.length>1?'s':''} saved. Details can wait.`);}
for(const id of ['camera','photos','files'])$(id).onchange=action(async e=>{await ingest(e.target.files,$('capture-group-select').value);e.target.value='';});
$('text-btn').onclick=action(async()=>{const i=newItem($('capture-group-select').value);state.items.push(i);await persist();$('capture-dialog').close();redraw();await openItem(i.id);});
$('mileage-btn').onclick=action(async()=>{const i=newMileage($('capture-group-select').value);state.items.push(i);state.groups.find(g=>g.id===i.groupId).claimed=false;await persist();$('capture-dialog').close();redraw();await openItem(i.id);});
function updateMileageUI(){const i=currentItem();if(!i?.mileage)return;const m=i.mileage,from=m.from.trim(),to=m.to.trim();$('check-route').hidden=!from||!to;if(from&&to)$('check-route').href=routeURL(from,to);$('round-miles').disabled=!mileageAmount(m.miles);}
$('round-miles').onclick=()=>{const f=$('item-form');if(!mileageAmount(f.elements.journeyMiles.value))return;f.elements.journeyMiles.value=Math.ceil(Number(f.elements.journeyMiles.value));f.dispatchEvent(new Event('input',{bubbles:true}));};
$('return-leg').onclick=action(async()=>{await flush();formData();const source=currentItem();if(missing(source).length){toast('Complete this leg before adding its return.');return;}source.reviewed=true;const i=newMileage(source.groupId,source);i.description=mileageDescription(i.mileage);state.items.push(i);state.groups.find(g=>g.id===i.groupId).claimed=false;await persist();redraw();await openItem(i.id);toast('Return leg added. Check its date and miles.');});
function formData(){const i=currentItem();if(!i)return;const form=$('item-form'),previousGroup=i.groupId;let changed=false;
 for(const k of ['date','amount','currency','reference','description','text']){let value=form.elements[k].value.trim();if(k==='currency')value=value.toUpperCase();if(String(i[k]??'')!==value)changed=true;i[k]=value;}
 if(i.mileage){const old=mileageDescription(i.mileage),m=i.mileage;
 for(const [key,name] of [['from','journeyFrom'],['to','journeyTo'],['miles','journeyMiles']]){const value=form.elements[name].value.trim();if(String(m[key])!==value)changed=true;m[key]=value;}
 i.amount=mileageAmount(m.miles);i.currency='GBP';m.ratePence=25;form.elements.amount.value=i.amount;form.elements.currency.value='GBP';
 if(!i.description||i.description===old){i.description=mileageDescription(m);form.elements.description.value=i.description;}
 updateMileageUI();}
 if(i.noReceipt!==form.elements.noReceipt.checked)changed=true;i.noReceipt=form.elements.noReceipt.checked;i.groupId=form.elements.groupId.value;
 if(changed)i.reviewed=false;if(changed||previousGroup!==i.groupId){const g=state.groups.find(g=>g.id===i.groupId);if(g)g.claimed=false;const old=state.groups.find(g=>g.id===previousGroup);if(old&&previousGroup!==i.groupId)old.claimed=false;}
}
function requirements(){const i=currentItem();if(!i)return;const m=missing(i);$('item-missing').textContent=m.length?'Draft · missing '+m.join(', '):ready(i)?'Ready to claim':i.mileage?'Check the journey, then mark done.':'Check the receipt, then mark done.';$('item-missing').classList.toggle('complete',!m.length);}
async function flush(){clearTimeout(saveTimer);if(dirty){formData();dirty=false;await persist();}await serial;}
$('item-form').oninput=()=>{dirty=true;formData();requirements();clearTimeout(saveTimer);saveTimer=setTimeout(()=>flush().catch(fail),600);};
async function openItem(id){if($('item-dialog').open)await flush();itemId=id;dirty=false;const i=currentItem();$('item-title').textContent=i.mileage?'Mileage':i.description||'Expense';$('item-dialog').classList.toggle('mileage-item',!!i.mileage);$('mileage-fields').hidden=!i.mileage;$('evidence-pane').hidden=!!i.mileage;$('return-leg').hidden=!i.mileage;const is=itemsFor(i.groupId);$('item-counter').textContent=`${state.groups.find(g=>g.id===i.groupId).name} · ${is.indexOf(i)+1} / ${is.length}`;const form=$('item-form');fillGroups($('item-group'),i.groupId);const types=i.mileage?['Mileage']:CATEGORIES;$('reference-select').replaceChildren(new Option('Choose…',''),...types.map(c=>new Option(c,c)));if(i.reference&&!types.includes(i.reference)){const old=new Option(i.reference+' · choose a supported type',i.reference);old.disabled=true;$('reference-select').add(old);}form.elements.currency.replaceChildren(...CURRENCIES.map(c=>new Option(c,c)));if(!CURRENCIES.includes(i.currency)){const old=new Option(i.currency+' · choose GBP or EUR',i.currency);old.disabled=true;form.elements.currency.add(old);}for(const k of ['date','amount','currency','reference','description','text','groupId'])form.elements[k].value=i[k]||'';form.elements.noReceipt.checked=!!i.noReceipt;form.elements.noReceipt.closest('label').hidden=!!i.mileage;form.elements.amount.readOnly=!!i.mileage;form.elements.currency.disabled=!!i.mileage;$('amount-label').textContent=i.mileage?'Amount':'Receipt amount';form.elements.amount.setAttribute('aria-label',i.mileage?'Amount':'Receipt amount');for(const [key,name] of [['from','journeyFrom'],['to','journeyTo'],['miles','journeyMiles']])form.elements[name].value=i.mileage?.[key]||'';updateMileageUI();$('item-extras').open=false;for(const d of document.querySelectorAll('.receipt-options'))d.open=false;requirements();if(!$('item-dialog').open)dialog('item-dialog');if(!i.mileage)await renderEvidence();}
async function closeItem(){await flush();pdf.close();$('item-dialog').close();redraw();}
$('new-item-group').onclick=action(async()=>{await flush();groupDialog(null,'item');});
$('close-item').onclick=action(closeItem);$('item-dialog').addEventListener('cancel',e=>{e.preventDefault();closeItem().catch(fail);});
$('item-form').onsubmit=action(async e=>{
 e.preventDefault();const button=$('finish-item');if(button.disabled)return;button.disabled=true;
 try{
  await flush();formData();const i=currentItem(),absent=missing(i);i.reviewed=absent.length===0;
  await persist();await closeItem();showGroup(i.groupId);
  toast(absent.length?'Draft saved · missing '+absent.join(', '):itemsFor(i.groupId).every(ready)?'Group ready to claim.':'Expense saved.');
 }catch(error){$('item-missing').textContent='Could not save. Please try again.';throw error;}
 finally{button.disabled=false;}
});
$('complete-group').onclick=action(async()=>{const i=itemsFor(groupId).find(i=>!ready(i));if(i)await openItem(i.id);});
async function deleteExpense(i){await flush();const reviewed=i.reviewed;i.deleted=true;i.reviewed=false;state.groups.find(g=>g.id===i.groupId).claimed=false;await persist();if(itemId===i.id&&$('item-dialog').open){pdf.close();$('item-dialog').close();}redraw();toast('Expense deleted.',async()=>{i.deleted=false;i.reviewed=reviewed;await persist();redraw();});}
$('remove-item').onclick=action(()=>deleteExpense(currentItem()));
$('attach-btn').onclick=()=>$('attach').click();$('attach').onchange=action(async e=>{await flush();await ingest(e.target.files,currentItem().groupId,true);requirements();e.target.value='';});
let evidenceRecords=[];const pdf=pdfViewer($('viewer'));let viewGeneration=0;
async function renderEvidence(){if(viewerURL)URL.revokeObjectURL(viewerURL);const i=currentItem();evidenceRecords=(await Promise.all(i.attachments.map(file))).filter(Boolean);$('evidence-select').replaceChildren(...evidenceRecords.map((f,n)=>new Option(`${n+1}. ${f.name}`,f.id)));if(i.text)$('evidence-select').add(new Option('Email / SMS text','text'));if(!$('evidence-select').options.length)$('evidence-select').add(new Option('No evidence attached','none'));await viewEvidence();}
async function viewEvidence(){const token=++viewGeneration;pdf.close();$('viewer').classList.remove('pdf-viewer');if(viewerURL)URL.revokeObjectURL(viewerURL);const id=$('evidence-select').value,f=evidenceRecords.find(f=>f.id===id),v=$('viewer');v.replaceChildren();zoom=1;$('edit-image').hidden=!f?.original.type.startsWith('image/');$('evidence-select').hidden=$('evidence-select').options.length<2;document.querySelector('.viewer-tools').hidden=$('edit-image').hidden&&$('evidence-select').hidden;v.hidden=!f&&id!=='text';$('download-evidence').hidden=!f;$('open-evidence').hidden=!f||f.original.type.startsWith('image/');$('zoom-in').hidden=$('zoom-out').hidden=!f?.original.type.startsWith('image/');if(f){viewerURL=URL.createObjectURL(f.edited||f.original);$('download-evidence').href=URL.createObjectURL(f.original);urls.push($('download-evidence').href);$('download-evidence').download=f.name;$('open-evidence').href=$('download-evidence').href;if(f.original.type.startsWith('image/')){const img=el('img');img.src=viewerURL;img.alt='Receipt evidence';v.append(img);}else{await pdf.open(f.original);if(token!==viewGeneration)return;}}else if(id==='text'){v.append(el('pre','',currentItem().text));}else{const x=el('div','empty');x.append(el('p','','No receipt attached.'));v.append(x);}}
$('evidence-select').onchange=action(viewEvidence);$('zoom-in').onclick=()=>{zoom=Math.min(4,zoom+.25);const img=$('viewer').querySelector('img');if(img)img.style.width=zoom*100+'%';};$('zoom-out').onclick=()=>{zoom=Math.max(.5,zoom-.25);const img=$('viewer').querySelector('img');if(img)img.style.width=zoom*100+'%';};
const editImage=imageEditor({dialog:$('image-dialog'),canvas:$('crop-canvas'),onError:fail,onSave:async(record,blob)=>{record.edited=blob;await flush();await persist([record]);await renderEvidence();toast('Scan saved.');}});
$('edit-image').onclick=action(async()=>{await flush();const f=evidenceRecords.find(f=>f.id===$('evidence-select').value);if(f)await editImage(f);});
$('move-group').onclick=()=>{const is=itemsFor(groupId);$('move-list').replaceChildren();for(const i of is){const label=el('label','check'),c=el('input');c.type='checkbox';c.value=i.id;c.checked=true;label.append(c,el('span','',i.description||i.date||'Receipt waiting for details'));$('move-list').append(label);}fillGroups($('move-target'),groupId==='inbox'?state.groups.find(g=>g.id!=='inbox'&&!g.claimed)?.id||'inbox':'inbox');$('move-all').checked=true;$('move-name').value='';$('move-name-label').hidden=true;$('move-target').disabled=false;dialog('move-dialog');};
$('move-all').onchange=()=>{$('move-list').querySelectorAll('input').forEach(c=>c.checked=$('move-all').checked);};
$('move-new').onclick=()=>{$('move-name-label').hidden=!$('move-name-label').hidden;$('move-target').disabled=!$('move-name-label').hidden;if(!$('move-name-label').hidden)$('move-name').focus();};
$('confirm-move').onclick=action(async()=>{const ids=[...$('move-list').querySelectorAll('input:checked')].map(c=>c.value);if(!ids.length){toast('Select at least one expense.');return;}let target=$('move-target').value;if(!$('move-name-label').hidden){const name=$('move-name').value.trim();if(!name){toast('Enter a name for the new group.');return;}target=uid();state.groups.push({id:target,name,claimed:false,created:Date.now()});}const count=moveItems(state,ids,target);await persist();$('move-dialog').close();showGroup(target);toast(`${count} expense${count===1?'':'s'} moved. Receipt details kept.`);});
async function setClaimed(id,value){const g=state.groups.find(g=>g.id===id);if(value&&(!itemsFor(id).length||!itemsFor(id).every(ready)))throw Error('Complete and review this group before marking it claimed.');g.claimed=value;await persist();redraw();if(value)toast('Marked claimed.',async()=>{g.claimed=false;await persist();redraw();});else toast('Group reopened.');if(exportGroupId===id&&$('pack-dialog').open)$('pack-claim').hidden=true;}
$('claim-group').onclick=action(()=>setClaimed(groupId,!state.groups.find(g=>g.id===groupId).claimed));

async function backupData(items=state.items,groups=state.groups){await flush();const refs=[...new Set(items.flatMap(i=>i.attachments))],files=[];for(const id of refs){const f=await file(id);if(!f)throw Error('An attachment is missing. Please export other groups and check this expense.');files.push({id:f.id,name:f.name,original:await blobBase64(f.original),edited:f.edited?await blobBase64(f.edited):null});}return {format:'weekly-expenses-backup',version:1,exported:new Date().toISOString(),state:{...state,groups,items},files};}
function download(blob,name){const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}
$('settings').onclick=action(async()=>{const t=$('trash');t.replaceChildren();for(const i of state.items.filter(i=>i.deleted)){const row=el('div','trash-row'),b=el('button','text-btn','Restore');row.append(el('span','',i.description||'Receipt without details'),b);b.onclick=action(async()=>{i.deleted=false;await persist();row.remove();redraw();toast('Expense restored.');});t.append(row);}if(!t.children.length)t.append(el('p','small muted','Nothing in deleted items.'));if(navigator.storage?.estimate){const s=await navigator.storage.estimate();$('storage-info').textContent=`About ${((s.usage||0)/1024/1024).toFixed(1)} MB stored on this device.`;}dialog('settings-dialog');});
$('persist').onclick=action(async()=>{const ok=await navigator.storage?.persist?.();toast(ok?'Storage protection enabled. Keep backups as well.':'Your browser manages storage protection. Keep a backup of your receipts.');});
$('backup').onclick=action(async()=>{toast('Preparing backup with all original evidence…');const data=await backupData();download(new Blob([JSON.stringify(data)],{type:'application/json'}),'Expenses-backup-'+new Date().toISOString().slice(0,10)+'.json');});
$('restore-btn').onclick=()=>$('restore').click();$('restore').onchange=action(async e=>{const f=e.target.files[0];if(!f)return;if(f.size>250*1024*1024)throw Error('Import a backup smaller than 250 MB. Export individual groups instead.');const b=JSON.parse(await f.text());if(b.format!=='weekly-expenses-backup'||b.version!==1||!Array.isArray(b.files))throw Error('Choose a full backup JSON or restore.json extracted from a pack.');validate(b.state);const records=[],ids=new Set();for(const x of b.files){if(!x||typeof x.id!=='string'||typeof x.name!=='string'||ids.has(x.id))throw Error('Invalid backup attachments.');ids.add(x.id);if(!await file(x.id))records.push({id:x.id,name:x.name,original:dataBlob(x.original),edited:x.edited?dataBlob(x.edited):undefined});}for(const i of b.state.items)for(const id of i.attachments)if(!ids.has(id))throw Error('Backup is missing an attachment.');const before=state.items.length;state=merge(state,b.state);await persist(records);$('settings-dialog').close();home();toast(`${state.items.length-before} expenses imported. Existing items kept.`);e.target.value='';});
const emailCache=preparedEmailCache({
 read:async id=>{const d=await db();return new Promise((resolve,reject)=>{const q=d.transaction('meta').objectStore('meta').get('prepared-email:'+id);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});},
 save:async(id,value)=>{const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('meta','readwrite');tx.objectStore('meta').put(value,'prepared-email:'+id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});},
 build:(group,items)=>emailPack(group,items,file)
});
function noteExport(id){const g=state.groups.find(g=>g.id===id);if(g.exportOpened)return;g.exportOpened=true;persist().then(()=>{if(!groupId)drawHome();}).catch(fail);}
function quickPDF(id,email){
 // Call native sharing synchronously from the group-button tap.
 let pending;if(email.files.length)pending=sharePack(email.files,undefined,email.text);else pending=(async()=>{try{if(!navigator.share)return 'download';await navigator.share({title:'Expenses',text:email.text});return 'shared';}catch(e){return e.name==='AbortError'?'cancelled':'download';}})();
 noteExport(id);
 pending.then(result=>{if(result==='download'){resetPack(id);displayEmail(email);$('pack-status').textContent=email.files.length?'File sharing is unavailable in this browser. Download the PDF and attach it in your email app.':'Sharing is unavailable here. Use the Oracle copy link or mileage text below in your email app.';}else if(result==='cancelled')toast('Sharing cancelled. Share PDF is ready to try again.');}).catch(fail);
}
function displayEmail(email){emailFiles=email.files;emailMessage=email.text;if(emailFiles.length){emailPDFURL=URL.createObjectURL(emailFiles[0]);$('download-email-pdf').href=emailPDFURL;$('download-email-pdf').download=emailFiles[0].name;$('download-email-pdf').hidden=false;$('share-pack').hidden=false;}$('oracle-copy-link').hidden=!email.copyURL;if(email.copyURL)$('oracle-copy-link').href=email.copyURL;const g=state.groups.find(g=>g.id===exportGroupId);$('pack-claim').hidden=!g||g.claimed||!itemsFor(g.id).every(ready);}
$('pack-claim').onclick=action(()=>setClaimed(exportGroupId,true));
function queuePack(id){
 const g=state.groups.find(g=>g.id===id),items=itemsFor(id),key=JSON.stringify([groupPackKey(g,items),g.evidenceRevision||'']),cached=preparedPacks.get(id);if(cached?.key===key)return cached.promise;
 const snapshot=structuredClone(state),group=structuredClone(g),list=structuredClone(items);
 const promise=prepareQueue.catch(()=>{}).then(()=>buildExpensePack(group,list,snapshot,file));prepareQueue=promise;preparedPacks.set(id,{key,promise});
 promise.catch(()=>{if(preparedPacks.get(id)?.promise===promise)preparedPacks.delete(id);});return promise;
}
function resetPack(id){
 exportGroupId=id;exportRun++;if(packURL)URL.revokeObjectURL(packURL);if(emailPDFURL)URL.revokeObjectURL(emailPDFURL);packURL=emailPDFURL=null;packFile=null;emailFiles=[];emailMessage='';
 for(const name of ['download-email-pdf','oracle-copy-link','share-pack','share-zip','download-pack','pack-claim'])$(name).hidden=true;
 const g=state.groups.find(g=>g.id===id),is=itemsFor(id),expenses=is.filter(i=>!i.mileage),mileage=is.filter(i=>i.mileage);
 $('pack-summary').textContent=`${g.name} · ${is.length} expenses · ${amounts(is)||'No amounts'} · ${is.filter(ready).length} ready`;
 $('oracle-text').value=expenses.length&&expenses.every(ready)?oracleTSV(is):'';$('copy-oracle').disabled=!$('oracle-text').value;$('oracle-text').placeholder='Complete and check all receipt expenses first.';
 $('mileage-export').hidden=!mileage.length;$('mileage-text').value=mileage.length&&mileage.every(ready)?mileageTSV(mileage):'';$('copy-mileage').disabled=!$('mileage-text').value;
 $('build-pack').hidden=false;$('build-pack').disabled=false;$('pack-status').textContent='';dialog('pack-dialog');
}
function displayPack(pack){
 packFile=pack.file;displayEmail(pack.email);packURL=URL.createObjectURL(packFile);$('download-pack').href=packURL;$('download-pack').download=packFile.name;$('download-pack').hidden=false;
 $('share-zip').hidden=false;$('build-pack').hidden=true;$('pack-status').textContent=`ZIP ready · ${(pack.bytes/1024/1024).toFixed(1)} MB. Choose Share ZIP, then your email app and recipient. The PDF contains attachments only; Oracle details and the copy link are in the ZIP and email text.${pack.warning?' '+pack.warning:''}`;
}
async function buildPack(){const run=exportRun,id=exportGroupId;$('build-pack').disabled=true;$('pack-status').textContent='Preparing your ZIP and receipt attachments…';try{const pack=await queuePack(id);if(run===exportRun)displayPack(pack);return pack;}catch(e){if(run===exportRun){$('pack-status').textContent='Could not prepare the pack: '+e.message;$('build-pack').disabled=false;}throw e;}}
$('pack-group').onclick=()=>resetPack(groupId);
$('build-pack').onclick=action(buildPack);
async function shareResult(pending){const result=await pending;if(result==='download'){$('pack-status').textContent='File sharing is unavailable here. Download the ZIP, then attach it in your email app and choose the recipient.';$('download-pack').focus();}else if(result==='shared')$('pack-status').textContent='ZIP handed to your sharing app. Choose your email app, enter the recipient and send there.';else if(result==='cancelled')$('pack-status').textContent='Sharing cancelled. Your ZIP is ready to share again.';}
$('share-zip').onclick=()=>{const pending=sharePack(packFile,undefined,emailMessage);noteExport(exportGroupId);shareResult(pending).catch(fail);};
$('download-pack').onclick=()=>noteExport(exportGroupId);
$('download-email-pdf').onclick=()=>noteExport(exportGroupId);
$('share-pack').onclick=async()=>{const pending=sharePack(emailFiles,undefined,emailMessage);noteExport(exportGroupId);const result=await pending;$('pack-status').textContent=result==='shared'?'Receipts handed to your sharing app. Choose the email recipient there.':result==='cancelled'?'Sharing cancelled.':'Download the PDF and attach it in your email app.';};
$('copy-oracle').onclick=action(async()=>{try{await navigator.clipboard.writeText($('oracle-text').value);toast('Oracle table copied.');}catch{$('oracle-text').select();toast('Select Copy to copy this table.');}});
$('copy-mileage').onclick=action(async()=>{try{await navigator.clipboard.writeText($('mileage-text').value);toast('Mileage copied.');}catch{$('mileage-text').select();toast('Select Copy to copy the mileage.');}});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;$('install').hidden=false;});$('install').onclick=action(async()=>{await installEvent?.prompt();$('install').hidden=true;});
window.addEventListener('online',()=>connection());window.addEventListener('offline',()=>connection());function connection(){$('connection').hidden=navigator.onLine;$('connection').textContent=navigator.onLine?'':'Offline';}
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});document.addEventListener('visibilitychange',()=>{if(document.hidden)flush().catch(fail);});
try{state=await load();connection();home();if(new URL(location.href).searchParams.has('capture'))capture();if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).catch(fail);const shared=new URL(location.href).searchParams.get('shared');if(shared){const i=state.items.find(i=>i.id===shared);if(i)await openItem(i.id);history.replaceState({...history.state},'',location.pathname);}const d=await db();const sharedItems=await new Promise((res,rej)=>{const q=d.transaction('meta').objectStore('meta').get('shared-error');q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);});if(sharedItems)toast('Shared content could not be saved. Please add it directly.');}catch(e){$('groups').replaceChildren(el('div','empty','Local storage is unavailable. Enable browser storage and reload before adding receipts.'));fail(e);}


$('receipt-bookmark').href=bookmarkURL;
$('receipt-bookmark').onclick=e=>{e.preventDefault();toast('Drag this button to your bookmarks bar, then run it on Oracle’s receipt or mileage entry page.');};
