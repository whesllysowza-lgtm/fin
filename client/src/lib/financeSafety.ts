export const months = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
export function nextMonthSafe(label: string): string {
  const [month, yearText] = label.split(" ");
  const index = months.indexOf(month), year = Number(yearText);
  if(index < 0 || !Number.isInteger(year) || year < 1900 || year > 9998) throw new Error("Mês inválido");
  return `${months[(index+1)%12]} ${year+(index===11?1:0)}`;
}
export function moveMonth<T extends {id:number}, S extends {currentMonth:string;entries:T[];archivedMonths:string[];archivedData:Record<string,T[]>}>(state:S,target:string):S {
  if (!isValidMonth(target)) throw new Error("Mês inválido");
  if (target===state.currentMonth) return state;
  const duplicateActive=state.archivedData[state.currentMonth];
  if(duplicateActive && JSON.stringify(duplicateActive)!==JSON.stringify(state.entries))throw new Error("Mês ativo possui cópia arquivada divergente. Preserve o backup e resolva o conflito.");
  const archivedData={...state.archivedData,[state.currentMonth]:state.entries.slice()};
  const entries=(archivedData[target]||[]).slice();
  delete archivedData[target];
  return {...state,currentMonth:target,entries,archivedData,archivedMonths:Array.from(new Set([state.currentMonth,...state.archivedMonths,...Object.keys(archivedData)])).filter(m=>m!==target)};
}
export function writeVerified<T>(storage:Pick<Storage,"setItem"|"getItem">,key:string,value:T):void {
  const encoded=JSON.stringify(value);
  storage.setItem(key,encoded);
  if(storage.getItem(key)!==encoded) throw new Error("Falha ao conferir cópia local");
}
export function readDraft<T>(storage:Pick<Storage,"getItem">,key:string):T|null {
  try { const raw=storage.getItem(key); return raw===null?null:JSON.parse(raw) as T; } catch { return null; }
}

export function chooseOfflineSnapshot<T>(draft:T|null,cache:T|null,resolved:T|null,backup:T|null,valid:(value:T)=>boolean):{source:"draft"|"cache"|"resolved"|"backup";snapshot:T}|null {
 const choices=[["draft",draft],["cache",cache],["resolved",resolved],["backup",backup]] as const;
 for(const [source,snapshot] of choices)if(snapshot!==null&&valid(snapshot))return {source,snapshot};
 return null;
}

export function invoiceEntriesForMonth<T>(cycles:ReadonlyArray<{month:string;entries:T[]}>,month:string):T[]{return cycles.filter(group=>group.month===month).flatMap(group=>group.entries);}

export function recordedMonthGroups<T>(entries:T[],archivedData:Record<string,T[]>,currentMonth:string):{month:string;entries:T[]}[]{return [{month:currentMonth,entries},...Object.entries(archivedData).filter(([month])=>month!==currentMonth).map(([month,entries])=>({month,entries}))];}

// Validate the bucket before changing any state. Calendar months never carry entries forward.
export function isValidMonth(label: string): boolean {
 const parts=label.split(" ");return parts.length===2&&months.includes(parts[0])&&/^\d{4}$/.test(parts[1])&&Number(parts[1])>=1900;
}
export function parseMoney(input:string):number {
 const raw=input.trim().replace(/^R\$\s*/i,"").replace(/\s/g,"");
 if(/^[+-]?0\.\d{3}$/.test(raw))return NaN;
 if(!/^[+-]?(?:\d+(?:[.,]\d{1,2})?|\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?)$/.test(raw))return NaN;
 const normal=raw.includes(",")||/\.\d{3}$/.test(raw)?raw.replace(/\./g,"").replace(",","."):raw;
 const n=Number(normal);return Number.isSafeInteger(Math.round(n*100))?Math.round(n*100)/100:NaN;
}
export function sumMoney(values:readonly number[]):number {return values.reduce((cents,value)=>cents+Math.round(value*100),0)/100;}
export function changeRecordedEntry<T extends {id:number},S extends {currentMonth:string;entries:T[];archivedMonths:string[];archivedData:Record<string,T[]>}>(state:S,source:string,id:number,updated:T|null,destination=source):S {
 if(!isValidMonth(source)||!isValidMonth(destination)||!Number.isSafeInteger(id)||(updated&&updated.id!==id))throw new Error("Lançamento ou mês inválido.");
 const rows=(month:string)=>month===state.currentMonth?state.entries:(state.archivedData[month]||[]);
 const original=rows(source);if(original.filter(x=>x.id===id).length!==1)throw new Error("Lançamento não encontrado ou duplicado.");
 if(updated&&source!==destination&&rows(destination).some(x=>x.id===id))throw new Error("Lançamento já existe no mês de destino.");
 const next={...state,archivedData:{...state.archivedData},archivedMonths:[...state.archivedMonths]};
 const put=(month:string,items:T[])=>{if(month===state.currentMonth){next.entries=items;delete next.archivedData[month];}else{next.archivedData[month]=items;if(!next.archivedMonths.includes(month))next.archivedMonths.push(month);}};
 if(updated&&destination===source)put(source,original.map(x=>x.id===id?updated:x));else{put(source,original.filter(x=>x.id!==id));if(updated)put(destination,[updated,...rows(destination)]);}
 return next;
}

export type RecordedEntry={status?:string;kind?:string;id:number;person:string;origin:string;expense:string;value:number;purchaseDate?:string};
const normalized=(v:string)=>v.trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleUpperCase("pt-BR");
export const isRecordedCard=(v:string)=>["CARTAO","CARTAO DE CREDITO"].includes(normalized(v));
export const isRecordedInvoice=(v:string)=>["FATURA","FUTURA"].includes(normalized(v));
export function canceled(row:RecordedEntry){
 return ["CANCELADO","CANCELADA","CANCELED","CANCELLED","VOID","ANULADO","ANULADA"].includes(normalized(String(row.status||"")));
}
export function credit(row:RecordedEntry){
 return row.value<0 || ["REFUND","ESTORNO","REVERSAL"].includes(normalized(String(row.kind||"")));
}
// View-only values. Never write a signed copy over the original purchase.
export function netEntries<T extends RecordedEntry>(rows:readonly T[]):T[]{
 return uniqueRecordedEntries(rows).filter(row=>!canceled(row)).map(row=>credit(row)&&row.value>0?{...row,value:-row.value}:row);
}
export function csvName(value:string){
 return /^\s*[=+@-]/.test(value)?"'"+value:value;
}
export function recoverBackup(previous:Record<string,unknown>,recent:Record<string,unknown>){
 const result={...recent};
 // Only fill missing UI preferences. No prior transactions, salaries, controls or month indexes.
 for(const k of ["indicatorSettings","palette","appIcon","boldText","reminderTime","reminderDay","reminderEnabled","alertEmail"]){
   if(result[k]===undefined&&previous[k]!==undefined)result[k]=previous[k];
 }
 return result;
}
const exactEntryKey=(e:RecordedEntry)=>JSON.stringify([e.id,e.person,e.origin,e.expense,e.value,e.purchaseDate||"",e.status,e.kind]);
export function uniqueRecordedEntries<T extends RecordedEntry>(rows:readonly T[]):T[]{return Array.from(new Map(rows.map(row=>[exactEntryKey(row),row])).values());}
export function recordedEntriesForMonth<T>(active:T[],archive:Record<string,T[]>,current:string,target:string):T[]{return target===current?active:(archive[target]||[]);}
export function financialPeriod<T extends RecordedEntry>(active:T[],archive:Record<string,T[]>,current:string,target:string,person:string){
 const rows=netEntries(recordedEntriesForMonth(active,archive,current,target));
 const profileEntries=rows.filter(e=>e.person===person);
 const invoices=rows.filter(e=>isRecordedCard(e.origin)&&isRecordedInvoice(e.expense));
 const profileInvoices=invoices.filter(e=>e.person===person);
 const total=(items:readonly RecordedEntry[])=>sumMoney(items.map(e=>e.value));
 return {rows,profileEntries,invoices,profileInvoices,expenses:total(profileEntries),card:total(profileEntries.filter(e=>isRecordedCard(e.origin))),generalInvoiceTotal:total(invoices),allExpenses:total(rows),allCard:total(rows.filter(e=>isRecordedCard(e.origin)))};
}
export function expenseGroups(rows:readonly Pick<RecordedEntry,"expense"|"value">[]):{name:string;value:number}[]{
 const groups=new Map<string,number>();
 for(const row of rows)groups.set(row.expense,sumMoney([groups.get(row.expense)||0,row.value]));
 return Array.from(groups,([name,value])=>({name,value}));
}
export type IntegrityIssue={month:string;kind:string};
export function auditPeriodIntegrity(active:RecordedEntry[],archive:Record<string,RecordedEntry[]>,current:string,summaries:Record<string,{expenses:number;card:number}>):IntegrityIssue[]{
 const issues:IntegrityIssue[]=[];
 const report=(month:string,kind:string)=>issues.push({month,kind});
 if(archive[current])report(current,"mês ativo também arquivado");
 const seen=new Map<number,string>();
 for(const group of recordedMonthGroups(active,archive,current)){
  if(!isValidMonth(group.month))report(group.month,"mês inválido");
  const local=new Set<number>();
  for(const row of group.entries){
   if(!Number.isSafeInteger(row.id)||!Number.isFinite(row.value)||row.value===0||Math.abs(row.value*100-Math.round(row.value*100))>1e-6)report(group.month,"lançamento inválido");
   if(local.has(row.id))report(group.month,"identificador repetido no mês");
   const prior=seen.get(row.id);if(prior&&prior!==group.month)report(group.month,"identificador presente em outro mês");
   local.add(row.id);seen.set(row.id,group.month);
  }
  const summary=summaries[group.month];
  if(summary){const totals=financialPeriod(active,archive,current,group.month,"");if(sumMoney([summary.expenses])!==totals.allExpenses||sumMoney([summary.card])!==totals.allCard)report(group.month,"resumo diverge dos lançamentos");}
 }
 return issues;
}

// Scoped to the authenticated finance_state row (RLS user_id = auth.uid()).
// Legacy rows lack individual owner IDs: their existing profile label is interpreted
// only inside that verified account, never across accounts.
type InvoiceOwnershipEntry = RecordedEntry & {
 invoiceOwnerUserId?: string | null;
 status?: string;
 kind?: string;
};
export function bindInvoiceOwner<T extends RecordedEntry & {invoiceOwnerUserId?:string|null}>(entry:T,accountId:string,previous?:T):T {
 const samePerson=previous && previous.person===entry.person;
 const owner=samePerson && previous.invoiceOwnerUserId!==undefined
   ? previous.invoiceOwnerUserId
   : normalized(entry.person)==="WESLY" ? accountId : null;
 return {...entry,invoiceOwnerUserId:owner};
}
function weslyOwnedExpenseTotal(active:readonly InvoiceOwnershipEntry[],archive:Record<string,InvoiceOwnershipEntry[]>,current:string,target:string,accountId:string|null,includes:(entry:InvoiceOwnershipEntry)=>boolean):number {
 if(!accountId || !isValidMonth(current) || !isValidMonth(target))return 0;
 const rows=target===current?active:(archive[target]||[]);
 const byId=new Map<number,InvoiceOwnershipEntry>();
 const conflicts=new Set<number>();
 const key=(e:InvoiceOwnershipEntry)=>JSON.stringify([e.id,e.person,e.origin,e.expense,e.value,e.purchaseDate||"",e.invoiceOwnerUserId,e.status,e.kind]);
 for(const row of rows){
   if(!Number.isSafeInteger(row.id))continue;
   const prior=byId.get(row.id);
   if(prior && key(prior)!==key(row))conflicts.add(row.id);
   else if(!prior)byId.set(row.id,row);
 }
 const amounts:number[]=[];
 for(const row of Array.from(byId.values())){
   if(conflicts.has(row.id)||!includes(row))continue;
   const belongs=row.invoiceOwnerUserId===undefined?normalized(row.person)==="WESLY":row.invoiceOwnerUserId===accountId;
   if(!belongs || !Number.isFinite(row.value))continue;
   if(!canceled(row))amounts.push(credit(row)?-Math.abs(row.value):row.value);
 }
 return sumMoney(amounts);
}


// Separate the two indicators; never infer a billing month from the purchase date.
export function weslyInvoiceExpenseTotal(active:readonly InvoiceOwnershipEntry[],archive:Record<string,InvoiceOwnershipEntry[]>,current:string,target:string,accountId:string|null):number {
 return weslyOwnedExpenseTotal(active,archive,current,target,accountId,row=>isRecordedCard(row.origin)&&isRecordedInvoice(row.expense));
}
export function weslySimpleExpenseTotal(active:readonly InvoiceOwnershipEntry[],archive:Record<string,InvoiceOwnershipEntry[]>,current:string,target:string,accountId:string|null):number {
 return weslyOwnedExpenseTotal(active,archive,current,target,accountId,row=>["CONTA SIMPLES","DESPESAS SIMPLES"].includes(normalized(row.origin))&&!isRecordedInvoice(row.expense));
}

// Only repair proven derived totals. Never change entries, salaries, dates,
// payment flags or summaries without a known, valid period bucket.
export function reconcileDerivedSummaries<S extends object>(snapshot:S):S {
 const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
 const source=snapshot as Record<string,unknown>;
 const {entries,archivedData,currentMonth,summaries}=source;
 if(typeof currentMonth!=="string"||!isValidMonth(currentMonth)||!Array.isArray(entries)||!record(archivedData)||!record(summaries)||Object.prototype.hasOwnProperty.call(archivedData,currentMonth))return snapshot;
 const buckets=[{month:currentMonth,rows:entries},...Object.entries(archivedData).map(([month,rows])=>({month,rows}))];
 const seen=new Set<number>();
 // Any ambiguous original record stops automatic reconciliation. The
 // independent integrity auditor still reports the conflict.
 for(const {month,rows} of buckets){
  if(!isValidMonth(month)||!Array.isArray(rows))return snapshot;
  for(const row of rows){
   if(!record(row)||typeof row.id!=="number"||!Number.isSafeInteger(row.id)||seen.has(row.id)||typeof row.value!=="number"||!Number.isFinite(row.value)||row.value<=0||Math.abs(row.value*100-Math.round(row.value*100))>1e-6||typeof row.person!=="string"||typeof row.origin!=="string"||typeof row.expense!=="string"||row.status!==undefined||row.kind!==undefined)return snapshot;
   seen.add(row.id);
  }
 }
 let result:Record<string,unknown>|null=null;
 for(const {month,rows} of buckets){
  const old=summaries[month];
  if(!record(old)||typeof old.salary!=="number"||!Number.isFinite(old.salary))continue;
  const totals=financialPeriod(rows as RecordedEntry[],{},month,month,"");
  if(!Number.isSafeInteger(Math.round(totals.allExpenses*100))||!Number.isSafeInteger(Math.round(totals.allCard*100)))continue;
  if(old.expenses===totals.allExpenses&&old.card===totals.allCard)continue;
  if(!result)result={...summaries};
  result[month]={...old,expenses:totals.allExpenses,card:totals.allCard};
 }
 return result?{...snapshot,summaries:result}:snapshot;
}
