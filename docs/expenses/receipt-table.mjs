// Self-contained DOM adapter, bundled into the bookmark. No Oracle IDs required.
export function receiptTableCore(kind='receipt'){
 const norm=s=>String(s??'').trim().replace(/\s+/g,' ').toLowerCase();
 const visible=e=>!!e&&e.getClientRects().length>0;
 const editable=e=>!!e&&e.matches('input,select,textarea')&&!e.readOnly&&!(e.tagName==='INPUT'&&['hidden','checkbox','radio','button','submit','reset','image','file','password','range','color'].includes(e.type));
 const cells=r=>Array.from(r?.cells||[]);
 const controls=cell=>cell?[...cell.querySelectorAll('input,select,textarea')].filter(e=>editable(e)&&visible(e)):[];
 const cellOf=(row,e)=>cells(row).findIndex(c=>c.contains(e));
 const spec=(row,e)=>{const cell=cellOf(row,e);return {cell,control:controls(cells(row)[cell]).indexOf(e)};};
 function get(l,row,key){const s=l.map[key];return s===undefined?null:controls(cells(row)[s.cell])[s.control]||null;}
 const text=e=>e&&e.tagName!=='SELECT';
 function signature(l,row){return Object.fromEntries(Object.keys(l.map).map(k=>[k,get(l,row,k)?.tagName]));}
 function restore(table,map,shape){const l={table,map,shape,rows:[]};l.rows=[...table.rows].filter(row=>row.closest('table')===table&&Object.keys(map).every(k=>get(l,row,k)?.tagName===shape[k]));return l.rows.length?l:null;}
 function fromFields(fields){
  const required=kind==='mileage'?['date','type','description','unit','distance']:['date','amount','type','description'];
  if(!required.every(k=>fields[k]))throw Error(kind==='mileage'?'Select Start Date, Expense Type, Justification, Unit of Measure and Trip Distance.':'Select Date, Receipt Amount, Expense Type and Justification.');
  if(!text(fields.date)||fields.type.tagName!=='SELECT'||!text(fields.description)||(kind==='mileage'?fields.unit.tagName!=='SELECT'||!text(fields.distance):!text(fields.amount)))throw Error('Choose the text boxes and dropdowns for this mode, all on one row.');
  if(new Set(Object.values(fields)).size!==Object.keys(fields).length)throw Error('Choose a different box for each field.');
  for(let row=fields.date.closest('tr');row;row=row.parentElement?.closest('tr')){
   if(!Object.values(fields).every(e=>row.contains(e)))continue;
   const table=row.closest('table'),map=Object.fromEntries(Object.entries(fields).map(([k,e])=>[k,spec(row,e)]));
   // Prevent treating an outer page-layout row containing multiple expense rows as one expense.
   if(Object.values(fields).some(e=>{for(let r=e.closest('tr');r&&r!==row;r=r.parentElement?.closest('tr'))if(controls(r).length>=4&&r.querySelector('select'))return true;return false;}))continue;
   const candidate={table,map},shape=signature(candidate,row);return restore(table,map,shape);
  }
  throw Error('Those boxes are not in the same expense row. Map all fields on one row.');
 }
 function currency(e){if(!e)return false;const meta=norm([e.name,e.id,e.getAttribute('aria-label'),e.title].join(' '));if(/currency/.test(meta))return true;return e.tagName==='SELECT'&&[...e.options].some(o=>/^(GBP|EUR|USD)$/.test(o.value)||/^(GBP|EUR|USD)(?:\s|$)/i.test(o.textContent.trim()));}
 function fromAnchor(input){
  if(!editable(input)||!text(input))throw Error('Click inside a Date text box. Calendar buttons are ignored.');
  for(let row=input.closest('tr');row;row=row.parentElement?.closest('tr')){
   const cs=cells(row),dateCell=cellOf(row,input);if(dateCell<0)continue;
   const cc=cs.map(c=>controls(c));if(cc.some(a=>a.length>1))continue;
   const list=cc.map(a=>a[0]).filter(Boolean),at=list.indexOf(input);if(at<0||list.length<4||list.length>5)continue;
   if(kind==='mileage'){
    const rest=list.slice(at);if(rest.length!==5||rest[1].tagName!=='SELECT'||!text(rest[2])||rest[3].tagName!=='SELECT'||!text(rest[4]))continue;
    const l=fromFields({date:rest[0],type:rest[1],description:rest[2],unit:rest[3],distance:rest[4]});if(l)return l;continue;
   }
   const after=list.slice(at+1),types=after.filter(e=>e.tagName==='SELECT'&&!currency(e));if(types.length!==1)continue;
   const type=types[0],typeAt=after.indexOf(type),amounts=after.slice(0,typeAt).filter(e=>text(e)&&!currency(e)),descs=after.slice(typeAt+1).filter(e=>text(e)&&!currency(e));
   if(amounts.length!==1||descs.length!==1)continue;
   const fields={date:input,amount:amounts[0],type,description:descs[0]},other=list.filter(e=>!Object.values(fields).includes(e));if(other.length){if(other.length!==1||!currency(other[0]))continue;fields.currency=other[0];}
   const l=fromFields(fields);if(l)return l;
  }
  throw Error('Could not safely infer all fields from that row. Use the manual mapping button and select all fields on the same row.');
 }
 function layout(table){
  for(const row of table.rows){const map={};let offset=0;for(const c of cells(row)){const s=norm(c.textContent).replace(/\*/g,'').trim();let key;if(kind==='mileage'&&/^start date$/.test(s))key='date';else if(kind==='mileage'&&/^unit of measure$/.test(s))key='unit';else if(kind==='mileage'&&/^trip distance$/.test(s))key='distance';else if(/^date$/.test(s))key='date';else if(/^receipt amount$/.test(s))key='amount';else if(/^expense type$/.test(s))key='type';else if(/^justification$/.test(s))key='description';else if(/^(receipt currency|currency)$/.test(s))key='currency';if(key)map[key]={cell:offset,control:0};offset+=c.colSpan||1;}
   const required=kind==='mileage'?['date','type','description','unit','distance']:['date','amount','type','description'];if(!required.every(k=>k in map))continue;
   for(const r of table.rows){const l={table,map},fields=Object.fromEntries(Object.keys(map).map(k=>[k,get(l,r,k)]));if(!required.every(k=>fields[k])||fields.type?.tagName!=='SELECT')continue;if(!fields.currency)delete fields.currency;try{return fromFields(fields);}catch{}}
  }return null;
 }
 return {visible,editable,cells,controls,get,signature,restore,fromFields,fromAnchor,layout};
}
