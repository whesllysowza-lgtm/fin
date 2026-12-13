import {sumMoney,type RecordedEntry} from "./financeSafety.ts";
type PosterEntry=RecordedEntry&{purchaseDate?:string};
const currency=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
const clean=(s:string)=>s.replace(/\s+/g," ").trim();
export function invoicePosterData(person:string,month:string,rows:readonly PosterEntry[]){
 if(!person.trim()||!rows.length||rows.some(r=>r.person!==person||!Number.isFinite(r.value)||r.value<=0))throw Error("Fatura individual inválida.");
 return {person:clean(person),month,items:rows.map((r,i)=>({label:(i+1)+". "+clean(r.origin)+" / "+clean(r.expense),date:r.purchaseDate&&/^\d{4}-\d{2}-\d{2}$/.test(r.purchaseDate)?r.purchaseDate.split("-").reverse().join("/"):"",value:currency.format(r.value)})),total:currency.format(sumMoney(rows.map(r=>r.value)))};
}
export async function renderInvoicePoster(person:string,month:string,rows:readonly PosterEntry[]):Promise<Blob>{
 const data=invoicePosterData(person,month,rows);
 const canvas=document.createElement("canvas");canvas.width=1080;
 const ctx=canvas.getContext("2d");if(!ctx)throw Error("Imagem indisponível.");
 const wrap=(text:string,width:number,font:string)=>{
  ctx.font=font;const lines:string[]=[];let line="";
  for(const ch of Array.from(text)){if(line&&ctx.measureText(line+ch).width>width){lines.push(line.trim());line="";}line+=ch;}
  if(line)lines.push(line.trim());return lines;
 };
 const name=wrap(data.person,900,"bold 64px Arial");
 const items=data.items.map(r=>({...r,lines:wrap(r.label,620,"34px Arial")}));
 const rowHeight=(r:typeof items[number])=>Math.max(100,r.lines.length*43+(r.date?42:0)+30);
 const top=280+name.length*76;
 const height=top+190+items.reduce((n,r)=>n+rowHeight(r),0)+130;
 if(height>16000)throw Error("Fatura extensa demais para uma imagem. Use a mensagem de texto para enviar todos os itens.");
 canvas.height=height;
 const bg=ctx.createLinearGradient(0,0,1080,height);bg.addColorStop(0,"#180a2d");bg.addColorStop(.5,"#090510");bg.addColorStop(1,"#210c39");ctx.fillStyle=bg;ctx.fillRect(0,0,1080,height);
 const box=(x:number,y:number,w:number,h:number,r:number,fill:string,stroke?:string)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=3;ctx.stroke();}};
 box(30,30,1020,height-60,32,"#10091c","#9254dd");
 const text=(s:string,x:number,y:number,font:string,color="#ffffff",align:CanvasTextAlign="left")=>{ctx.font=font;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="middle";ctx.fillText(s,x,y);};
 text("FINANÇAS PREMIUM",80,95,"bold 29px Arial","#c6a4ff");
 text("FATURA INDIVIDUAL",80,160,"bold 48px Arial");
 text(data.month,80,220,"36px Arial","#d2b9f7");
 name.forEach((line,i)=>text(line,80,285+i*76,"bold 64px Arial"));
 box(80,top,920,130,24,"#52258d","#b47dff");
 text("TOTAL DA FATURA",112,top+34,"bold 25px Arial","#e1ccff");
 text(data.total,112,top+86,"bold 56px Arial");
 let y=top+175;
 for(const row of items){
  const h=rowHeight(row);box(80,y,920,h-12,14,"#1b1228");
  row.lines.forEach((line,i)=>text(line,104,y+30+i*43,"34px Arial"));
  if(row.date)text(row.date,104,y+30+row.lines.length*43,"26px Arial","#c6b8d9");
  text(row.value,975,y+32,"bold 33px Arial","#ffffff","right");y+=h;
 }
 text(data.items.length+" lançamento(s) • Total registrado",80,height-88,"26px Arial","#c6b8d9");
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("Não foi possível gerar a imagem.")),"image/png"));
}
