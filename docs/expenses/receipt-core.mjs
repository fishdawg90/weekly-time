// Kept self-contained so the exact same parser is bundled into the bookmark.
export function receiptCore(){
 const norm=s=>String(s??'').trim().replace(/\s+/g,' ').toLowerCase();
 const months=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
 function date(s){
  s=String(s||'').trim();let m=s.match(/^(\d{4})-(\d{2})-(\d{2})$/),y,mo,d;
  if(m)[,y,mo,d]=m;else{m=s.match(/^(\d{1,2})[-\/]([a-z]{3}|\d{1,2})[-\/](\d{4})$/i);if(!m)return '';d=m[1];mo=/^\d/.test(m[2])?+m[2]:months.indexOf(m[2].toUpperCase())+1;y=m[3];}
  const x=new Date(Date.UTC(+y,+mo-1,+d));return x.getUTCFullYear()===+y&&x.getUTCMonth()===+mo-1&&x.getUTCDate()===+d?`${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`:'';
 }
 function oracleDate(s){const [y,m,d]=s.split('-');return `${d}-${months[+m-1]}-${y}`;}
 function amount(s){s=String(s??'').trim();if(!/^\d+(?:\.\d{1,2})?$/.test(s)||+s<=0||!Number.isFinite(+s))throw Error('Receipt amounts must be positive numbers with at most two decimal places.');return (+s).toFixed(2);}
 function parse(text){
  text=text.trim().replace(/^\uFEFF/,'');if(!text)throw Error('Paste the expense text from your copy link first.');let rows;
  if(text[0]==='{'){let j;try{j=JSON.parse(text);}catch{throw Error('Invalid expense JSON.');}if(j.format!=='weekly-expenses-oracle'||j.version!==1||!Array.isArray(j.expenses)||j.ready===false)throw Error('Use a completed receipt-expenses export.');rows=j.expenses;}
  else{const lines=text.split(/\r?\n/),h=lines.shift().split('\t').map(norm),modern=['evidence','date','receipt amount','expense type','justification','receipt currency'],old=['evidence','date','amount','currency','reference','description'];
   if(h.includes('miles')||h.includes('from'))throw Error('This is mileage data. Use receipt expenses for this bookmark. Mileage will have a separate helper.');
   const legacy=h.join('|')===old.join('|');if(!legacy&&h.join('|')!==modern.join('|'))throw Error('Unrecognised columns. Copy expenses from the expense app or its emailed copy link.');
   rows=lines.filter(l=>l.trim()).map((l,i)=>{const a=l.split('\t');if(a.length!==6)throw Error(`Entry ${i+1} must contain six columns.`);return {evidence:a[0],date:a[1],receiptAmount:a[2],expenseType:a[legacy?4:3],justification:a[legacy?5:4],receiptCurrency:a[legacy?3:5]};});
  }
  if(!rows.length||rows.length>200)throw Error('Use between 1 and 200 receipt expenses.');
  const aliases={'train':'Rail travel','taxi':'Ground Transportation','meals':'Travel Meals'};
  return rows.map((r,i)=>{const d=date(r.date);if(!d||!/^\d{4}-\d{2}-\d{2}$/.test(r.date))throw Error(`Entry ${i+1}: date must be a valid YYYY-MM-DD date.`);const t=String(r.expenseType||'').trim(),j=String(r.justification||'').trim(),c=String(r.receiptCurrency||'').trim().toUpperCase();if(!t||!j||!/^[A-Z]{3}$/.test(c))throw Error(`Entry ${i+1}: expense type, justification and three-letter currency are required.`);return {evidence:String(r.evidence||i+1),date:d,amount:amount(r.receiptAmount),type:aliases[norm(t)]||t,description:j,currency:c};});
 }
 function plan(items,rows,equal,blank){const used=new Set(),matches=[],writes=[];for(const item of items){const n=rows.findIndex((r,i)=>!used.has(i)&&equal(r,item));if(n>=0){used.add(n);matches.push({item,index:n});}else writes.push({item});}const free=rows.map((r,i)=>({r,i})).filter(({r,i})=>!used.has(i)&&blank(r));if(free.length<writes.length)throw Error(`Need ${writes.length} blank rows; found ${free.length}. Add more rows in Oracle, then preview again.`);writes.forEach((w,i)=>w.index=free[i].i);return {matches,writes};}
 return {norm,date,oracleDate,amount,parse,plan};
}
