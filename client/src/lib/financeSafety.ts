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
 if(!/^[+-]?(?:\d+(?:[.,]\d{1,2})?|\d{1,3}(?:\.\d{3})+,\d{1,2})$/.test(raw))return NaN;
 const normal=raw.includes(",")?raw.replace(/\./g,"").replace(",","."):raw;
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
