import {imagePDF} from './pdf-writer.mjs?v=16';
const WIDTH=1240,HEIGHT=1754,MARGIN=80;
function sheet(){const canvas=document.createElement('canvas');canvas.width=WIDTH;canvas.height=HEIGHT;const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,WIDTH,HEIGHT);ctx.fillStyle='#24272c';ctx.font='26px system-ui';return {canvas,ctx,links:[]};}
async function raster(page){const blob=await new Promise((res,rej)=>page.canvas.toBlob(b=>b?res(b):rej(Error('Could not create PDF page.')),'image/jpeg',.94));const bytes=new Uint8Array(await blob.arrayBuffer());page.canvas.width=1;return {bytes,width:WIDTH,height:HEIGHT,links:page.links};}
export async function combinedPDF(group,items,getFile,copyURL){
 const pages=[];
 async function receiptPage(source){
  const p=sheet(),width=source.width,height=source.height,scale=Math.min((WIDTH-MARGIN*2)/width,(HEIGHT-MARGIN*2)/height);
  p.ctx.drawImage(source,(WIDTH-width*scale)/2,(HEIGHT-height*scale)/2,width*scale,height*scale);pages.push(await raster(p));
 }
 for(let n=0;n<items.length;n++)for(let a=0;a<items[n].attachments.length;a++){
  const f=await getFile(items[n].attachments[a]);if(!f)throw Error('A receipt is missing for expense '+(n+1));const source=f.edited||f.original;
  if(source.type==='application/pdf'||/\.pdf$/i.test(f.name)){
   const pdf=await import('./vendor/pdfjs/pdf.mjs');pdf.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdfjs/pdf.worker.mjs',import.meta.url).href;
   const task=pdf.getDocument({data:new Uint8Array(await source.arrayBuffer()),standardFontDataUrl:new URL('./vendor/pdfjs/standard_fonts/',import.meta.url).href,wasmUrl:new URL('./vendor/pdfjs/wasm/',import.meta.url).href,isEvalSupported:false,disableWorkerRendering:true});task.onPassword=()=>task.destroy();
   try{const doc=await task.promise;for(let k=1;k<=doc.numPages;k++){const p=await doc.getPage(k),natural=p.getViewport({scale:1}),viewport=p.getViewport({scale:Math.min(3,2400/Math.max(natural.width,natural.height))}),canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);const ctx=canvas.getContext('2d');await p.render({canvasContext:ctx,viewport,background:'rgb(255,255,255)'}).promise;await receiptPage(canvas,n,a,` · Page ${k}/${doc.numPages}`);canvas.width=1;p.cleanup();}}catch{throw Error('Could not combine PDF receipt '+f.name+'. If it is password-protected, add an unlocked copy.');}finally{await task.destroy();}
  }else if(source.type.startsWith('image/')){const bitmap=await createImageBitmap(source,{imageOrientation:'from-image'});try{await receiptPage(bitmap,n,a);}finally{bitmap.close();}}
  else throw Error('Unsupported receipt: '+f.name);
 }
 return pages.length?imagePDF(pages):null;
}

