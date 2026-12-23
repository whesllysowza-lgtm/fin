import {canceled,credit,months as periodNames, isValidMonth, recordedEntriesForMonth, recordedMonthGroups,
  isRecordedCard as isCardOrigin, isRecordedInvoice as isInvoiceExpense} from "./financeSafety.ts";
import {openInvoiceMonth, registrationMonth} from "./invoiceRegistration.ts";

function normalizedLabel(value: string) {
  return value.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleUpperCase("pt-BR");
}
type Entry = PurchaseInfo & { id: number; person: string; origin: string; expense: string; value: number; purchaseDate?: string; invoiceOwnerUserId?: string | null };
export type PurchaseInfo = {
  purchaseType?: string; purchaseName?: string;
  repeatMode?: "once" | "monthly" | "parts";
  partNumber?: string; partCount?: string;
  stopBefore?: string;
};
const partSuffix = /(?:\s*[-–—]?\s*parcela\s+|\s+|^)(\d{1,3})\s*\/\s*(\d{1,3})\s*$/i;
export function schedule(row: PurchaseInfo) {
  const name = row.purchaseName?.trim() || "";
  const match = name.match(partSuffix);
  const mode = row.repeatMode || (match ? "parts" :
    /^(netflix|netflix entretenimento)$/i.test(name) || row.purchaseType === "Assinaturas" ? "monthly" : "once");
  const part = Number(row.partNumber ?? match?.[1] ?? 1);
  const count = Number(row.partCount ?? match?.[2] ?? 0);
  const base = mode === "parts" ? name.replace(partSuffix, "").trim() : name;
  return {mode, base, part, count};
}
export function scheduleError(row: PurchaseInfo & {origin:string;expense:string}) {
  if (!isCardOrigin(row.origin) || !isInvoiceExpense(row.expense)) return "";
  const {mode,part,count,base} = schedule(row);
  if (mode === "once") return "";
  if (!base) return "Informe o nome da compra que vai se repetir.";
  if (mode === "parts" && !(Number.isInteger(part) && Number.isInteger(count) && part >= 1 && count >= 2 && part <= count && count <= 999))
    return "Confira a parcela atual e o total de parcelas (2 a 999).";
  return "";
}
function monthIndex(label:string) {
  const [m,y] = label.split(" ");
  return Number(y)*12 + periodNames.indexOf(m);
}
export function seriesKey(row:Entry, month:string) {
  const {base,mode,part,count}=schedule(row);
  if(mode==="once")return JSON.stringify(["once",normalizedLabel(row.person),normalizedLabel(base),month]);
  return JSON.stringify([normalizedLabel(row.person),normalizedLabel(base).replace(/^NETFLIX ENTRETENIMENTO$/, "NETFLIX"),
    mode==="parts" ? [monthIndex(month)-part,count] : "monthly"]);
}
export function remainingParts(row:PurchaseInfo,month:string){
  const {mode,count,part}=schedule(row);
  if(mode!=="parts")return 0;
  const left=count-part;
  const stop=row.stopBefore;
  return Math.max(0,stop&&isValidMonth(stop)?Math.min(left,monthIndex(stop)-monthIndex(month)-1):left);
}
// Materialize only the requested view. Never sync generated rows as new purchases.
export function invoiceProjection(active:Entry[],archive:Record<string,Entry[]>,current:string,target:string) {
  const originals=recordedEntriesForMonth(active,archive,current,target);
  const sources=new Map<number,{month:string;row:Entry}>();
  const rows=[...originals];
  const card=(r:Entry)=>isCardOrigin(r.origin)&&isInvoiceExpense(r.expense);
  const seen=new Set(originals.filter(r=>card(r)&&!credit(r)).map(r=>seriesKey(r,target)));
  const ids=new Set(originals.map(r=>r.id));
  const groups=recordedMonthGroups(active,archive,current)
    .filter(g=>isValidMonth(g.month)&&monthIndex(g.month)<monthIndex(target))
    .sort((a,b)=>monthIndex(b.month)-monthIndex(a.month));
  for(const group of groups) {
    const delta=monthIndex(target)-monthIndex(group.month);
    const occupied=new Set(seen);
    for(const row of group.entries) {
      if(!card(row)||credit(row)||scheduleError(row)) continue;
      const {mode,base,part,count}=schedule(row);
      const key=seriesKey(row,group.month);
      if(occupied.has(key) || mode==="once") continue;
      seen.add(key);
      if(canceled(row))continue;
      if(row.stopBefore && monthIndex(target)>=monthIndex(row.stopBefore)) continue;
      if(mode==="parts" && part+delta>count) continue;
      let id=-Math.abs(row.id || 1);
      while(ids.has(id)) id = id <= Number.MIN_SAFE_INTEGER ? -1 : id-1;
      ids.add(id);
      sources.set(id,{month:group.month,row});
      const next:Entry={...row,id,repeatMode:mode};
      delete next.purchaseDate;
      if(mode==="parts") {
        next.partNumber=String(part+delta);
        next.partCount=String(count);
        next.purchaseName=base+" - Parcela "+next.partNumber+"/"+count;
      }
      rows.push(next);
    }
  }
  return {rows,sources};
}


export function invoiceContext(financial:string,now:Date) {
  return [financial,now.getFullYear(),now.getMonth(),openInvoiceMonth(now)].join(":");
}
export function displayedInvoice(financial:string,selected:string,now:Date) {
  if(isValidMonth(selected)) return selected;
  const calendar=periodNames[now.getMonth()]+" "+now.getFullYear();
  // Future financial periods must not jump back to today's open bill after reload.
  return isValidMonth(financial) && monthIndex(financial)>monthIndex(calendar) ? financial : openInvoiceMonth(now);
}
export function formDestination(enabled:boolean,form:{origin:string;expense:string;invoiceMonth?:string},financial:string,panel:string,now:Date) {
  const fallback=normalizedLabel(form.expense)==="FUTURA" ? "" : panel;
  return registrationMonth(enabled,form.origin,form.expense,form.invoiceMonth||fallback,financial,now);
}
