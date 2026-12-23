import {invoiceProjection,schedule,type PurchaseInfo} from "./invoiceCycles.ts";
import {isRecordedCard,isRecordedInvoice,isValidMonth,nextMonthSafe} from "./financeSafety.ts";

export type Row=PurchaseInfo & {id:number;person:string;origin:string;expense:string;value:number;purchaseDate?:string;invoiceOwnerUserId?:string|null};
export type Book={entries:Row[];archivedData:Record<string,Row[]>;currentMonth:string};
export type Control={payments:Record<string,number>;trash:{month:string;row:Row;time:string;source?:string}[];log:string[]};
export const empty=():Control=>({payments:{},trash:[],log:[]});
export const cents=(value:number)=>Math.round(value*100);
export const amount=(raw:string)=>{
 const s=raw.trim().replace(/^R\$\s*/,"");
 if(!/^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?$|^\d+\.\d{1,2}$/.test(s))return NaN;
 const n=Number(s.includes(",")||/\.\d{3}$/.test(s)?s.replaceAll(".","").replace(",","."):s);
 return Number.isSafeInteger(cents(n))?cents(n):NaN;
};
export const money=(n:number)=>(n/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export const key=(month:string,p:string)=>JSON.stringify([month,p]);
export const card=(r:Row)=>isRecordedCard(r.origin)&&isRecordedInvoice(r.expense);
export const all=(b:Book)=>({...b.archivedData,[b.currentMonth]:b.entries});
export const sum=(rows:Row[])=>rows.reduce((s,r)=>s+cents(r.value),0);
export const bill=(b:Book,m:string)=>invoiceProjection(b.entries,b.archivedData,b.currentMonth,m).rows.filter(card);
export const further=(m:string,n:number)=>{for(let i=0;i<n;i++)m=nextMonthSafe(m);return m;};
export function split(value:number,people:string[]){
 if(!Number.isSafeInteger(value)||!people.length||new Set(people).size!==people.length||value<people.length)return [];
 const order=[...people].sort((a,b)=>Number(b.toLowerCase()==="pai")-Number(a.toLowerCase()==="pai"));
 return order.map((person,i)=>({person,cost:Math.floor(value/order.length)+Number(i<value%order.length)}));
}
export function problems(b:Book){
 const seen=new Set<number>(),issues:string[]=[];
 for(const [month,rows] of Object.entries(all(b))){
  for(const r of rows){
   if(!isValidMonth(month)||!Number.isSafeInteger(r.id)||!Number.isFinite(r.value)||r.value<=0||!r.person?.trim())issues.push(month+" • lançamento inválido");
   if(seen.has(r.id))issues.push(month+" • identificador repetido "+r.id);
   seen.add(r.id);
   const plan=schedule(r);
   if(card(r)&&plan.mode==="parts"&&!(plan.part>0&&plan.part<=plan.count))issues.push(month+" • parcela inválida");
  }
 }
 return issues;
}
export function checkChange(before:Book,after:Book){
 const existing=problems(before);
 for(const issue of problems(after)){
  const i=existing.indexOf(issue);
  if(i<0)throw Error(issue);
  existing.splice(i,1);
 }
}
export function comparison(a:Book,b:Book){
 const list=(x:Book)=>Object.entries(all(x)).flatMap(([month,rows])=>rows.map(r=>JSON.stringify([month,r.id,r.person,r.expense,r.origin,r.value,r.purchaseName,r.purchaseType,r.repeatMode,r.partNumber,r.partCount,r.stopBefore,r.purchaseDate])));
 try{
 const left=list(a),right=list(b),l=new Set(left),r=new Set(right);
 return "Lançamentos exclusivos ou alterados no aparelho: "+left.filter(x=>!r.has(x)).length+". Online: "+right.filter(x=>!l.has(x)).length+". Confira também salários e pagamentos.";
 }catch{return "Não foi possível comparar todas as compras."}
}
export const norm=(v:string)=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ").trim();
export const merchant=(s:string)=>norm(schedule({purchaseName:s}).base).replace(/^netflix entretenimento$/,"netflix");
export type Candidate={title:string;cost:number;people:string[];checked:boolean;duplicate:boolean;reason:string};
export function suggest(title:string,cost:number,book:Book,month:string,people:string[]):Candidate{
 const k=merchant(title),plan=schedule({purchaseName:title});
 const matches=(r:Row)=>card(r)&&!!r.purchaseName&&merchant(r.purchaseName)===k;
 const current=bill(book,month).filter(r=>matches(r)&&(plan.mode!=="parts"||schedule(r).part===plan.part));
 const prev=Object.entries(all(book)).filter(([,rs])=>rs.some(matches)).map(([,rs])=>Array.from(new Set(rs.filter(matches).map(r=>r.person))).sort());
 const owner=prev[0]||[];
 const unique=prev.every(x=>JSON.stringify(x)===JSON.stringify(owner));
 const assigned=unique?owner.filter(p=>people.includes(p)):[];
 const duplicate=current.some(r=>cents(r.value)===cost)||(current.length>0&&sum(current)===cost);
 return {title,cost,people:assigned,checked:false,duplicate,reason:duplicate?"Já consta nesta fatura":current.length?"Nome já encontrado. Confira o valor.":assigned.length?"Sugestão pelo histórico":"Escolha o responsável"};
}
function cells(line:string,sep:string){
 let quoted=false,s="",parts:string[]=[];
 for(let i=0;i<line.length;i++){
  const c=line[i];
  if(c==='"'){if(quoted&&line[i+1]==='"'){s+='"';i++}else quoted=!quoted;}
  else if(c===sep&&!quoted){parts.push(s.trim());s=""}else s+=c;
 }
 return [...parts,s.trim()];
}
export function readLines(lines:string[],isPdf:boolean){
 const header=lines.findIndex(l=>/title|descri[cç][aã]o|estabelecimento/i.test(l)&&/amount|valor/i.test(l));
 const sep=lines[header]?.includes(";")?";":",";
 const cols=cells(lines[header]||"",sep).map(norm);
 let out:{title:string;cost:number}[]=[],skipped=0;
 if(!isPdf&&header<0)throw Error("CSV sem colunas title e amount ou descrição e valor.");
 for(const line of lines.slice(header+1)){
  if(!line.trim())continue;
  let t="",v="";
  if(isPdf){
   const m=line.trim().match(/^(?:(?:\d{2}\s+[A-Z]{3}|\d{2}\/\d{2}(?:\/\d{4})?)\s+)?(.+?)\s+(?:R\$\s*)?(-?[\d.]+(?:,\d{1,2})?)$/i);
   if(!m){skipped++;continue}
   t=m[1].trim();v=m[2];
  }else{
   const f=cells(line,sep);
   t=f[cols.findIndex(c=>/title|descricao|estabelecimento/.test(c))]||"";
   v=f[cols.findIndex(c=>/amount|valor/.test(c))]||"";
  }
  const cost=amount(v);
  if(!(cost>0)||!t||t.length>80||/^(total|subtotal|saldo|pagamento|estorno|limite|vencimento|resumo|crédito|[-=+@])/i.test(t)||/-\s*R\$/.test(t)){skipped++;continue}
  out.push({title:t,cost});
 }
 if(!out.length||out.length>400)throw Error("Use um CSV Nubank ou PDF com texto, com até 400 compras.");
 return {out,skipped};
}
export async function readInvoice(file:File){
 if(file.size>8*1024*1024)throw Error("Limite de 8 MB.");
 if(/\.csv$/i.test(file.name))return readLines((await file.text()).split(/\r?\n/),false);
 if(!/\.pdf$/i.test(file.name))throw Error("Escolha PDF ou CSV.");
 const {getDocumentProxy}=await import("unpdf");
 const doc=await getDocumentProxy(new Uint8Array(await file.arrayBuffer()),{isEvalSupported:false});
 const lines:string[]=[];
 try{
 if(doc.numPages>40)throw Error("Limite de 40 páginas.");
 for(let i=1;i<=doc.numPages;i++){
  const content=await (await doc.getPage(i)).getTextContent();
  const groups=new Map<number,{x:number;s:string}[]>();
  for(const item of content.items){
   if(!("str" in item)||!item.str.trim())continue;
   const y=Math.round(item.transform[5]),x=item.transform[4];
   const row=groups.get(y)||[];row.push({x,s:item.str.trim()});groups.set(y,row);
  }
  for(const [,g] of Array.from(groups).sort((a,b)=>b[0]-a[0]))lines.push(g.sort((a,b)=>a.x-b.x).map(p=>p.s).join(" "));
 }
 return readLines(lines,true);
 }finally{await doc.destroy()}
}
