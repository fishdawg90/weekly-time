// The mileage export stays separate from receipt amounts and currencies.
export function mileageCore(C){
 function parse(text){const lines=String(text).trim().replace(/^\uFEFF/,'').split(/\r?\n/),header=lines.shift().split('\t').map(C.norm),expected=['date','from','to','miles','rate (gbp/mile)','amount','currency','reference','description'];
  if(header.join('|')!==expected.join('|'))throw Error('Copy mileage from the Expenses app or emailed copy link. Receipt expenses use the Receipts tab.');
  const rows=lines.filter(l=>l.trim());if(!rows.length||rows.length>200)throw Error('Use between 1 and 200 mileage legs.');
  return rows.map((line,n)=>{const a=line.split('\t');if(a.length!==9)throw Error(`Mileage leg ${n+1} must contain nine columns.`);const [date,from,to,distance,rate,amount,currency,type,description]=a.map(s=>s.trim());
   if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!C.date(date))throw Error(`Mileage leg ${n+1}: use a valid YYYY-MM-DD start date.`);
   if(!/^\d+(?:\.\d+)?$/.test(distance)||!Number.isFinite(+distance)||+distance<=0)throw Error(`Mileage leg ${n+1}: miles must be a positive number.`);
   if(!from||!to||!type||!description)throw Error(`Mileage leg ${n+1}: From, To, Reference and Description are required.`);
   if(currency!=='GBP'||!/^\d+(?:\.\d+)?$/.test(rate)||+rate<=0||!/^\d+(?:\.\d{1,2})?$/.test(amount)||+amount<=0||Math.round(+distance*+rate*100)!==Math.round(+amount*100))throw Error(`Mileage leg ${n+1}: check its rate, GBP amount and miles in Expenses before exporting.`);
   return {evidence:String(n+1),date,from,to,distance:String(+distance),unit:'Miles',type,description,rate,amount,currency};
  });
 }
 return {parse};
}
