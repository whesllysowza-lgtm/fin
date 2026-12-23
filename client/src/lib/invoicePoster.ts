import {sharedPurchase,type ShareEntry as PosterEntry} from "./invoiceShare.ts";
import {netEntries,sumMoney} from "./financeSafety.ts";

const currency=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
const clean=(s:string)=>s.replace(/\s+/g," ").trim();
export function invoicePosterData(person:string,month:string,rows:readonly PosterEntry[]){
 rows=netEntries(rows);
 if(!person.trim()||!rows.length||rows.some(r=>r.person!==person||!Number.isFinite(r.value)||r.value===0))throw Error("Fatura individual inválida.");
 return {person:clean(person),month,items:rows.map((r,i)=>({label:(i+1)+". "+sharedPurchase(r).name,detail:sharedPurchase(r).detail,date:r.purchaseDate&&/^\d{4}-\d{2}-\d{2}$/.test(r.purchaseDate)?r.purchaseDate.split("-").reverse().join("/"):"",value:currency.format(r.value)})),total:currency.format(sumMoney(rows.map(r=>r.value)))};
}
export async function renderInvoicePoster(person:string,month:string,rows:readonly PosterEntry[]):Promise<Blob>{
 const data=invoicePosterData(person,month,rows);
 const canvas=document.createElement("canvas");canvas.width=1080;
 const ctx=canvas.getContext("2d");if(!ctx)throw Error("Imagem indisponível.");
 const font=(size:number,bold=false)=>(bold?"bold ":"")+size+"px Arial, sans-serif";
 const wrap=(value:string,width:number,style:string)=>{
  ctx.font=style;const lines:string[]=[];let line="";
  for(const word of value.split(/\s+/)){const candidate=line?line+" "+word:word;if(ctx.measureText(candidate).width<=width){line=candidate;continue;}if(line){lines.push(line);line="";}for(const ch of Array.from(word)){if(line&&ctx.measureText(line+ch).width>width){lines.push(line);line="";}line+=ch;}}
  if(line)lines.push(line);return lines;
 };
 const nameSize=80;
 const name=wrap(data.person,600,font(nameSize,true));
 // Use the same baseline as the final render, including descenders such as y and g.
 ctx.textBaseline="middle";
 const bounds=name.map(v=>ctx.measureText(v));
 const nameY:number[]=[];
 let bottom=385;
 for(const m of bounds){
   const center=bottom+Math.max(42,m.actualBoundingBoxAscent||0);
   nameY.push(center);
   bottom=center+Math.max(46,m.actualBoundingBoxDescent||0)+18;
 }
 const pillY=Math.ceil(bottom+24);
 const logoY=Math.round((385+pillY+108-222)/2);
 const items=data.items.map(r=>({...r,lines:wrap(r.label,812,font(36,true))}));
 const rowHeight=(r:typeof items[number])=>r.lines.length*46+76;
 const start=pillY+200;
 const end=start+items.reduce((n,r)=>n+rowHeight(r),0);
 const height=Math.max(1350,end+258);
 if(height>16000)throw Error("Fatura extensa demais para uma imagem. Use a mensagem de texto para enviar todos os itens.");
 canvas.height=height;
 const linear=(x:number,y:number,x2:number,y2:number,stops:[number,string][])=>{const g=ctx.createLinearGradient(x,y,x2,y2);stops.forEach(([p,c])=>g.addColorStop(p,c));return g;};
 const rounded=(x:number,y:number,w:number,h:number,r:number,fill:string|CanvasGradient|null,stroke?:string|CanvasGradient,sw=3,glow=0)=>{
  ctx.save();ctx.beginPath();ctx.roundRect(x,y,w,h,r);if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=sw;ctx.shadowColor="#08756f";ctx.shadowBlur=glow;ctx.stroke();}ctx.restore();
 };
 const text=(value:string,x:number,y:number,size:number,bold=false,color="#ffffff",align:CanvasTextAlign="left",max?:number)=>{ctx.font=font(size,bold);ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="middle";if(max)ctx.fillText(value,x,y,max);else ctx.fillText(value,x,y);};
 const line=(x:number,y:number,x2:number,y2:number,color:string|CanvasGradient,sw=2)=>{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.lineWidth=sw;ctx.strokeStyle=color;ctx.stroke();};
 ctx.fillStyle="#0f191f";ctx.fillRect(0,0,1080,height);
 rounded(28,62,1024,height-124,52,"#17262e","#31474f",3);
 text("FATURA INDIVIDUAL",540,190,72,true,"#ffffff","center",930);
 const accent=linear(115,270,965,270,[[0,"#6adace"],[.5,"#27575a"],[1,"#6adace"]]);
 line(112,270,222,270,accent,3);line(858,270,968,270,accent,3);
 text(data.month,540,270,39,false,"#c5d8de","center",590);
 const logo=new Image();
 logo.src="/icons/premium-mobile.jpg?v=26";
 try {
   await logo.decode();
   ctx.save();ctx.beginPath();ctx.roundRect(78,logoY,222,222,54);ctx.clip();
   try {ctx.drawImage(logo,78,logoY,222,222);} finally {ctx.restore();}
 } catch {
   rounded(78,logoY,222,222,54,"#075761");
   text(Array.from(data.person)[0]||"F",189,logoY+111,94,true,"#fff","center");
 }
 line(347,385,347,start-50,linear(347,385,347,start-50,[[0,"#508384"],[1,"#29464d"]]),3);
 name.forEach((v,i)=>text(v,393,nameY[i],nameSize,true,"#fff","left",600));
 rounded(385,pillY,600,108,54,linear(385,pillY,985,pillY+108,[[0,"#086c69"],[.5,"#08756f"],[1,"#086c69"]]),"#38948b",3);
 text("Total: "+data.total,685,pillY+54,57,true,"#fff","center",548);
 const cardIcon=(x:number,y:number)=>{rounded(x,y,57,40,8,null,"#fff",3);line(x+3,y+13,x+54,y+13,"#fff",3);line(x+10,y+29,x+22,y+29,"#fff",3);};
 let y=start;
 for(const item of items){
  const h=rowHeight(item);cardIcon(89,y+6);
  item.lines.forEach((v,i)=>text(v,170,y+26+i*46,36,true,"#fff","left",812));
  const valueY=y+item.lines.length*46+24;
  const caption=[item.detail,item.date].filter(Boolean).join(" · ");
  if(caption)text(caption,170,valueY,29,false,"#9edfd5","left",510);
  text(item.value,1003,valueY,36,true,"#fff","right",300);
  line(89,y+h-12,1003,y+h-12,linear(89,y+h-12,1003,y+h-12,[[0,"#31474f"],[.5,"#48636b"],[1,"#31474f"]]),2);y+=h;
 }
 const footerY=height-235;
 rounded(52,footerY,976,143,32,linear(32,footerY,1048,footerY+143,[[0,"#102029"],[.5,"#102029"],[1,"#102029"]]),"#31474f",2);
 text("FINANÇAS PREMIUM",540,footerY+46,33,true,"#fff","center");
 text(data.items.length+" lançamento(s) • Total da fatura registrada",540,footerY+95,26,false,"#c5d8de","center",930);
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("Não foi possível gerar a imagem.")),"image/png"));
}
