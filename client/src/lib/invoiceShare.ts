import {schedule,type PurchaseInfo} from "./invoiceCycles.ts";
import {financialPeriod,isValidMonth,sumMoney,type RecordedEntry} from "./financeSafety.ts";
const brl=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
export type ShareEntry=RecordedEntry & PurchaseInfo & {purchaseDate?:string};
const clean=(value:string)=>value.replace(/[\r\n\t*_`~]/g," ").trim();
export function sharedPurchase(row:ShareEntry){
 const plan=schedule(row);
 const name=plan.base.trim()||row.purchaseType?.trim()||row.origin+" / "+row.expense;
 const detail=row.value<0?"Estorno":plan.mode==="parts" && plan.part>0 && plan.count>=plan.part
   ? "Parcela "+plan.part+"/"+plan.count
   : plan.mode==="monthly" ? "Assinatura mensal" : "";
 return {name:name.replace(/\s+/g," ").trim(),detail};
}
export function individualInvoiceMessage<T extends ShareEntry>(active:T[],archive:Record<string,T[]>,current:string,month:string,person:string){
 if(!person.trim()||!isValidMonth(month))throw Error("Selecione a pessoa e o mês da fatura.");
 const rows=financialPeriod(active,archive,current,month,person).profileInvoices;
 if(rows.some(row=>!Number.isFinite(row.value)||row.value===0||!Number.isSafeInteger(Math.round(row.value*100))||Math.abs(row.value*100-Math.round(row.value*100))>1e-6))throw Error("Existem valores inválidos nesta fatura.");
 const total=sumMoney(rows.map(row=>row.value));
 const items=rows.map((row,i)=>{
  const date=row.purchaseDate&&/^\d{4}-\d{2}-\d{2}$/.test(row.purchaseDate)?row.purchaseDate.split("-").reverse().join("/")+" · ":"";
  const {name,detail}=sharedPurchase(row);
  return (i+1)+". "+date+clean(name).replace(/\s+/g," ")+(detail?" · "+detail:"")+" — "+brl.format(row.value);
 });
 const message=["Olá, "+clean(person)+"!","Segue sua fatura de "+month+".","",...items,"","*Total da fatura: "+brl.format(total)+"*","Quantidade de lançamentos: "+rows.length,"","Confira os itens, por favor."].join("\n");
 return {rows,total,message};
}
export function whatsappInvoiceUrl(message:string){return "https://wa.me/?text="+encodeURIComponent(message);}
