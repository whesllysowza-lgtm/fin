import {isValidMonth,nextMonthSafe,isRecordedCard,isRecordedInvoice,recordedEntriesForMonth} from "./financeSafety.ts";
const months=["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
export const invoicePreferenceKey=(uid:string)=>"finance-invoice-month-mode:"+uid;
export function invoiceMode(storage:{getItem(key:string):string|null},uid:string|null){
 return !!uid&&storage.getItem(invoicePreferenceKey(uid))==="true";
}
export function openInvoiceMonth(now:Date,closingDay=3){
 const current=months[now.getMonth()]+" "+now.getFullYear();
 // On the closing day retain the current invoice; advance on the following day.
 return now.getDate()>closingDay?nextMonthSafe(current):current;
}
export function registrationMonth(enabled:boolean,origin:string,expense:string,selected:string,financialMonth:string,now:Date){
 if(!enabled||!isRecordedCard(origin)||!isRecordedInvoice(expense))return financialMonth;
 const open=openInvoiceMonth(now);
 const destination=selected||(expense.trim().toUpperCase()==="FUTURA"?nextMonthSafe(open):open);
 if(!isValidMonth(destination))throw Error("Escolha um mês de fatura válido.");
 return destination;
}
export function invoiceMonthOptions(now:Date,financialMonth:string,selected:string){
 let month=openInvoiceMonth(now);const options=[financialMonth,selected].filter(isValidMonth);
 for(let i=0;i<24;i++){options.push(month);month=nextMonthSafe(month);}
 return Array.from(new Set(options));
}
export function insertRegistration<T extends {id:number}>(active:T[],archive:Record<string,T[]>,current:string,destination:string,entry:T){
 if(!isValidMonth(destination)||!isValidMonth(current))throw Error("Mês inválido");
 if([active,...Object.values(archive)].some(rows=>rows.some(row=>row.id===entry.id)))throw Error("Identificador em conflito");
 return [entry,...recordedEntriesForMonth(active,archive,current,destination)];
}

export const invoiceAccountField="finance_invoice_month_mode";
export const invoicePendingKey=(uid:string)=>invoicePreferenceKey(uid)+":pending";
export type InvoicePreferenceStorage={getItem(key:string):string|null;setItem(key:string,value:string):void;removeItem(key:string):void};
export function invoicePreferenceDecision(storage:InvoicePreferenceStorage,uid:string,cloud:unknown){
 const pending=storage.getItem(invoicePendingKey(uid));
 if(pending==="true"||pending==="false")return {enabled:pending==="true",upload:pending==="true"};
 if(typeof cloud==="boolean")return {enabled:cloud,upload:undefined};
 // A missing cloud preference is not an explicit false. Only migrate an existing opt-in.
 const local=invoiceMode(storage,uid);
 return {enabled:local,upload:local?true:undefined};
}
