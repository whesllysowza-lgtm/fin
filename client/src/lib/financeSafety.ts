export const months = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
export function nextMonthSafe(label: string): string {
  const [month, yearText] = label.split(" ");
  const index = months.indexOf(month), year = Number(yearText);
  if(index < 0 || !Number.isInteger(year) || year < 1900 || year > 9998) throw new Error("Mês inválido");
  return `${months[(index+1)%12]} ${year+(index===11?1:0)}`;
}
export function moveMonth<T extends {id:number}, S extends {currentMonth:string;entries:T[];archivedMonths:string[];archivedData:Record<string,T[]>}>(state:S,target:string):S {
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

export function invoiceEntriesForMonth<T>(cycles:ReadonlyArray<{month:string;entries:T[]}>,month:string):T[]{return cycles.filter(group=>group.month===month).flatMap(group=>group.entries);}

/** Month assignment is the persisted bucket, never a purchase date or current clock. */
export function recordedMonthGroups<T>(entries:T[],archivedData:Record<string,T[]>,currentMonth:string):{month:string;entries:T[]}[]{
  return [{month:currentMonth,entries},...Object.entries(archivedData).filter(([month])=>month!==currentMonth).map(([month,entries])=>({month,entries}))];
}
