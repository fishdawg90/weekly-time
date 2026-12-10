import {bookmarkURL} from './oracle-bookmark.mjs?v=23';
import {readCopyLink} from './copy-data.mjs?v=16';
const $=id=>document.getElementById(id);let data;
async function copy(kind){const text=data[kind];$('text').value=text;try{await navigator.clipboard.writeText(text);$('status').textContent=(kind==='expenses'?'Expense':'Mileage')+' text copied. Paste it into your Oracle bookmarklet.';}catch{$('status').textContent='Tap Copy '+kind+' to copy, or use the manual text below.';}}
try{data=await readCopyLink(location.hash);if(!data.expenses&&!data.mileage)throw Error('This pack has no completed Oracle data. Complete and review its expenses, then create a new pack.');$('controls').hidden=false;for(const kind of ['expenses','mileage']){$(kind).hidden=!data[kind];$(kind).onclick=()=>copy(kind);}$('text').value=data.expenses||data.mileage;$('status').textContent='Choose the text to copy.';await copy(data.expenses?'expenses':'mileage');}catch(e){$('status').textContent=e.message||'Could not open this copy link. Create a new export in Expenses.';}


$('receipt-bookmark').href=bookmarkURL;
$('receipt-bookmark').onclick=e=>{e.preventDefault();$('status').textContent='Drag this link to your bookmarks bar, then click the saved bookmark on Oracle’s receipt or mileage entry page.';};
