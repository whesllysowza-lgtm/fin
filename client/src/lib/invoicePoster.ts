import {sharedPurchase,type ShareEntry as PosterEntry} from "./invoiceShare.ts";
import {sumMoney} from "./financeSafety.ts";

const currency=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
const clean=(s:string)=>s.replace(/\s+/g," ").trim();
export function invoicePosterData(person:string,month:string,rows:readonly PosterEntry[]){
 if(!person.trim()||!rows.length||rows.some(r=>r.person!==person||!Number.isFinite(r.value)||r.value<=0))throw Error("Fatura individual inválida.");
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
 const name=wrap(data.person,620,font(86,true));
 const items=data.items.map(r=>({...r,lines:wrap(r.label,812,font(36,true))}));
 const rowHeight=(r:typeof items[number])=>r.lines.length*46+76;
 const pillY=385+name.length*98;
 const start=Math.max(730,pillY+154);
 const end=start+items.reduce((n,r)=>n+rowHeight(r),0);
 const height=Math.max(1350,end+225);
 if(height>16000)throw Error("Fatura extensa demais para uma imagem. Use a mensagem de texto para enviar todos os itens.");
 canvas.height=height;
 const linear=(x:number,y:number,x2:number,y2:number,stops:[number,string][])=>{const g=ctx.createLinearGradient(x,y,x2,y2);stops.forEach(([p,c])=>g.addColorStop(p,c));return g;};
 const rounded=(x:number,y:number,w:number,h:number,r:number,fill:string|CanvasGradient|null,stroke?:string|CanvasGradient,sw=3,glow=0)=>{
  ctx.save();ctx.beginPath();ctx.roundRect(x,y,w,h,r);if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=sw;ctx.shadowColor="#cb00ff";ctx.shadowBlur=glow;ctx.stroke();}ctx.restore();
 };
 const text=(value:string,x:number,y:number,size:number,bold=false,color="#ffffff",align:CanvasTextAlign="left",max?:number)=>{ctx.font=font(size,bold);ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="middle";if(max)ctx.fillText(value,x,y,max);else ctx.fillText(value,x,y);};
 const line=(x:number,y:number,x2:number,y2:number,color:string|CanvasGradient,sw=2)=>{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.lineWidth=sw;ctx.strokeStyle=color;ctx.stroke();};
 // Dark backdrop with curved purple ribbons, like the approved individual mockup.
 ctx.fillStyle="#050208";ctx.fillRect(0,0,1080,height);
 const ribbon=(x:number,y:number,flip:boolean)=>{
  ctx.save();ctx.translate(x,y);if(flip)ctx.scale(-1,-1);
  ctx.beginPath();ctx.moveTo(-120,-80);ctx.bezierCurveTo(70,40,450,-280,620,-140);ctx.lineTo(620,260);ctx.bezierCurveTo(420,80,120,300,-120,100);ctx.closePath();
  ctx.fillStyle=linear(0,-100,430,250,[[0,"#080311"],[.45,"#28004e"],[.73,"#7000ae"],[1,"#100320"]]);ctx.fill();ctx.strokeStyle="#8300cb";ctx.shadowBlur=24;ctx.shadowColor="#8000ff";ctx.stroke();ctx.restore();
 };
 ribbon(750,145,false);ribbon(150,height-145,true);
 rounded(17,62,1046,height-124,78,null,linear(0,60,1080,height-60,[[0,"#f030ff"],[.5,"#7400ff"],[1,"#ee2dff"]]),4,24);
 text("FATURA INDIVIDUAL",540,190,72,true,"#ffffff","center",930);
 const accent=linear(115,270,965,270,[[0,"#e000ff"],[.5,"#3f0068"],[1,"#e000ff"]]);
 line(112,270,222,270,accent,3);line(858,270,968,270,accent,3);
 text(data.month,540,270,39,false,"#ceb3eb","center",590);
 // Avatar and vertical separator on the left; each invoice belongs to one person.
 const ay=560;
 ctx.save();ctx.beginPath();ctx.arc(190,ay,123,0,Math.PI*2);
 const avatarBg=ctx.createRadialGradient(190,ay,14,190,ay,123);avatarBg.addColorStop(0,"#471b68");avatarBg.addColorStop(1,"#160326");ctx.fillStyle=avatarBg;ctx.fill();ctx.strokeStyle="#e526ff";ctx.lineWidth=4;ctx.shadowColor="#c900ff";ctx.shadowBlur=20;ctx.stroke();ctx.restore();
 ctx.fillStyle=linear(190,ay-78,190,ay+78,[[0,"#f2d6ff"],[1,"#a15be9"]]);ctx.beginPath();ctx.arc(190,ay-32,38,0,Math.PI*2);ctx.fill();
 ctx.beginPath();ctx.moveTo(118,ay+72);ctx.quadraticCurveTo(124,ay+15,190,ay+15);ctx.quadraticCurveTo(256,ay+15,262,ay+72);ctx.quadraticCurveTo(262,ay+84,250,ay+84);ctx.lineTo(130,ay+84);ctx.quadraticCurveTo(118,ay+84,118,ay+72);ctx.fill();
 line(347,385,347,start-50,linear(347,385,347,start-50,[[0,"#ab24f6"],[1,"#400070"]]),3);
 name.forEach((v,i)=>text(v,393,437+i*98,86,true,"#fff","left",600));
 rounded(385,pillY,600,108,54,linear(385,pillY,985,pillY+108,[[0,"#b800e8"],[.5,"#8500c9"],[1,"#42007d"]]),"#c529ff",3,10);
 text("Total: "+data.total,685,pillY+54,57,true,"#fff","center",548);
 const cardIcon=(x:number,y:number)=>{rounded(x,y,57,40,8,null,"#fff",3);line(x+3,y+13,x+54,y+13,"#fff",3);line(x+10,y+29,x+22,y+29,"#fff",3);};
 let y=start;
 for(const item of items){
  const h=rowHeight(item);cardIcon(89,y+6);
  item.lines.forEach((v,i)=>text(v,170,y+26+i*46,36,true,"#fff","left",812));
  const valueY=y+item.lines.length*46+24;
  const caption=[item.detail,item.date].filter(Boolean).join(" · ");
  if(caption)text(caption,170,valueY,29,false,"#d7afea","left",510);
  text(item.value,1003,valueY,36,true,"#fff","right",300);
  line(89,y+h-12,1003,y+h-12,linear(89,y+h-12,1003,y+h-12,[[0,"#341747"],[.5,"#b862e9"],[1,"#341747"]]),2);y+=h;
 }
 const footerY=height-205;
 rounded(32,footerY,1016,143,64,linear(32,footerY,1048,footerY+143,[[0,"#230831"],[.5,"#12031e"],[1,"#290444"]]),"#7125a0",2);
 text("FINANÇAS PREMIUM",540,footerY+46,33,true,"#fff","center");
 text(data.items.length+" lançamento(s) • Total da fatura registrada",540,footerY+95,26,false,"#dfc4f5","center",930);
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("Não foi possível gerar a imagem.")),"image/png"));
}
