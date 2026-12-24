import test from "node:test";
import assert from "node:assert/strict";
import {nextMonthSafe,moveMonth,writeVerified,readDraft,chooseOfflineSnapshot,invoiceEntriesForMonth} from "../client/src/lib/financeSafety.ts";
const entry=(id:number,value:number)=>({id,value});
const december={currentMonth:"Dezembro 2026",entries:[entry(1,150)],archivedMonths:["Janeiro 2027","Novembro 2026"],archivedData:{"Janeiro 2027":[entry(2,85)],"Novembro 2026":[entry(3,42)]},summaries:{"Dezembro 2026":{salary:900},"Janeiro 2027":{salary:800}},paidExpenses:{"test":true}};
test("December to January, all twelve calendar transitions",()=>{let m="Janeiro 2026"; for(let i=0;i<12;i++)m=nextMonthSafe(m);assert.equal(m,"Janeiro 2027");assert.equal(nextMonthSafe("Fevereiro 2028"),"Março 2028");assert.throws(()=>nextMonthSafe("invalido"));});
test("preserve already registered future entries, past entries, summaries and flags",()=>{const jan=moveMonth(december,nextMonthSafe(december.currentMonth));assert.deepEqual(jan.entries,[entry(2,85)]);assert.deepEqual(jan.archivedData["Dezembro 2026"],[entry(1,150)]);assert.deepEqual(jan.archivedData["Novembro 2026"],[entry(3,42)]);assert.equal(jan.archivedData["Janeiro 2027"],undefined);assert.deepEqual(jan.summaries,december.summaries);assert.deepEqual(jan.paidExpenses,december.paidExpenses);assert.deepEqual(december.entries,[entry(1,150)]);});
test("repeat month switching, edits and empty months",()=>{let state=moveMonth(december,"Janeiro 2027");state.entries.push(entry(4,23));state=moveMonth(state,"Fevereiro 2027");assert.deepEqual(state.entries,[]);state=moveMonth(state,"Janeiro 2027");assert.deepEqual(state.entries,[entry(2,85),entry(4,23)]);state=moveMonth(state,"Dezembro 2026");assert.deepEqual(state.entries,[entry(1,150)]);assert.equal(moveMonth(state,state.currentMonth),state);});
test("recover persisted draft after simulated network failure and restart",()=>{const map=new Map<string,string>();const storage={setItem:(k:string,v:string)=>{map.set(k,v)},getItem:(k:string)=>map.get(k)??null};const next=moveMonth(december,"Janeiro 2027");writeVerified(storage,"draft",next);assert.deepEqual(readDraft(storage,"draft"),next);assert.equal(readDraft(storage,"other-account"),null);map.set("corrupt","{");assert.equal(readDraft(storage,"corrupt"),null);});
test("reject disk quota and silent write failure before closing month",()=>{assert.throws(()=>writeVerified({setItem:()=>{throw Error("quota")},getItem:()=>null},"draft",december));assert.throws(()=>writeVerified({setItem:()=>{},getItem:()=>null},"draft",december));});

test("offline startup selects complete pending data before a confirmed cache",()=>{const cache={entries:[entry(1,10)]},draft={entries:[entry(1,10),entry(2,20)]};const valid=(v:unknown):v is typeof cache=>!!v&&Array.isArray((v as typeof cache).entries);assert.deepEqual(chooseOfflineSnapshot(draft,cache,null,null,valid),{source:"draft",snapshot:draft});assert.deepEqual(chooseOfflineSnapshot(null,cache,null,null,valid),{source:"cache",snapshot:cache});assert.deepEqual(chooseOfflineSnapshot(null,null,cache,null,valid),{source:"resolved",snapshot:cache});assert.equal(chooseOfflineSnapshot(null,null,null,null,valid),null);});

test("monthly invoice totals exclude previous and future billing cycles",()=>{const cycles=[{month:"Novembro 2026",entries:[entry(1,582.03)]},{month:"Janeiro 2027",entries:[entry(2,80)]}];assert.equal(invoiceEntriesForMonth(cycles,"Dezembro 2026").reduce((sum,e)=>sum+e.value,0),0);assert.equal(invoiceEntriesForMonth(cycles,"Novembro 2026")[0].value,582.03);assert.deepEqual(invoiceEntriesForMonth(cycles,"Janeiro 2027"),[entry(2,80)]);assert.deepEqual(invoiceEntriesForMonth([...cycles,{month:"Dezembro 2026",entries:[entry(3,24)]}],"Dezembro 2026"),[entry(3,24)]);});

import {recordedMonthGroups} from "../client/src/lib/financeSafety.ts";
test("November 26 purchases never appear in empty December",()=>{const purchases=[{id:1,value:71,purchaseDate:"2026-11-26"},{id:2,value:22.02,purchaseDate:"2026-11-26"},{id:3,value:489.01}];const state={currentMonth:"Novembro 2026",entries:purchases,archivedMonths:[],archivedData:{} as Record<string,typeof purchases>};const dec=moveMonth(state,"Dezembro 2026");const groups=recordedMonthGroups(dec.entries,dec.archivedData,dec.currentMonth);assert.deepEqual(invoiceEntriesForMonth(groups,"Dezembro 2026"),[]);assert.deepEqual(invoiceEntriesForMonth(groups,"Novembro 2026"),purchases);assert.deepEqual(moveMonth(dec,"Novembro 2026").entries,purchases);});

import {parseMoney,sumMoney,changeRecordedEntry,isValidMonth} from "../client/src/lib/financeSafety.ts";
test("money parser accepts decimal currency and rejects invalid and subcent input",()=>{for(const [input,value] of [["R$ 1.234,56",1234.56],["93,02",93.02],["93.02",93.02],["0",0]] as const)assert.equal(parseMoney(input),value);for(const input of ["","1e3","0xFF","Infinity","1,234","1.234,567","1,2,3","999999999999999999"])assert.ok(Number.isNaN(parseMoney(input)),input);assert.equal(sumMoney([.1,.2]),.3);assert.equal(sumMoney([71,22.02]),93.02);});
test("edit and move entries then delete without mutating prior snapshots",()=>{const original={currentMonth:"Novembro 2026",entries:[entry(1,71),entry(2,22.02)],archivedMonths:["Dezembro 2026"],archivedData:{"Dezembro 2026":[] as ReturnType<typeof entry>[]}};const moved=changeRecordedEntry(original,"Novembro 2026",1,entry(1,71),"Dezembro 2026");assert.deepEqual(moved.entries,[entry(2,22.02)]);assert.deepEqual(moved.archivedData["Dezembro 2026"],[entry(1,71)]);const edited=changeRecordedEntry(moved,"Dezembro 2026",1,entry(1,75));const deleted=changeRecordedEntry(edited,"Dezembro 2026",1,null);assert.deepEqual(deleted.archivedData["Dezembro 2026"],[]);assert.deepEqual(original.entries,[entry(1,71),entry(2,22.02)]);assert.throws(()=>changeRecordedEntry(original,"Novembro 2026",99,null));assert.throws(()=>changeRecordedEntry(original,"Novembro 2026",1,entry(2,70)));assert.throws(()=>changeRecordedEntry(original,"Novembro 2026",1,entry(1,71),"bad"));});
test("reject invalid month and cross-bucket identifier collision",()=>{assert.equal(isValidMonth("Dezembro 2026"),true);for(const m of ["","Novembro 2026 extra","Dezembro 26","Invalid 2026"])assert.throws(()=>moveMonth(december,m));const collision={...december,archivedData:{...december.archivedData,"Janeiro 2027":[entry(1,85)]}};assert.throws(()=>changeRecordedEntry(collision,"Dezembro 2026",1,entry(1,150),"Janeiro 2027"));});
test("repeat month switching 120 times across years and round totals",()=>{let state={currentMonth:"Novembro 2026",entries:[entry(1,71),entry(2,22.02),entry(3,489.01)],archivedMonths:[] as string[],archivedData:{} as Record<string,ReturnType<typeof entry>[]>};for(let i=0;i<120;i++){state=moveMonth(state,nextMonthSafe(state.currentMonth));assert.equal(state.entries.length,0);}state=moveMonth(state,"Novembro 2026");assert.equal(sumMoney(state.entries.map(x=>x.value)),582.03);assert.equal(Object.values(state.archivedData).flat().length,0);});

import {financialPeriod,expenseGroups,auditPeriodIntegrity,recordedEntriesForMonth} from "../client/src/lib/financeSafety.ts";
import {togglePaidExpense,isPaidExpense} from "../client/src/lib/monthlyPaidExpenses.ts";
const buy=(id:number,value:number,person="Wesly",origin="CARTÃO",expense="FATURA")=>({id,value,person,origin,expense});
const blank=()=>({currentMonth:"Novembro 2026",entries:[] as ReturnType<typeof buy>[],archivedMonths:[] as string[],archivedData:{} as Record<string,ReturnType<typeof buy>[]>});
test("exact historical regressions 162.89 and 93.02, all views agree",()=>{for(const [rows,expected] of [[[buy(1,35.89),buy(2,33.98),buy(3,71),buy(4,22.02)],162.89],[[buy(1,71),buy(2,22.02)],93.02]] as const){let s={...blank(),entries:[...rows]};const orig=financialPeriod(s.entries,s.archivedData,s.currentMonth,s.currentMonth,"Wesly");assert.equal(orig.expenses,expected);assert.equal(orig.card,expected);assert.equal(orig.generalInvoiceTotal,expected);assert.equal(sumMoney(expenseGroups(orig.profileEntries).map(x=>x.value)),expected);s=moveMonth(s,"Dezembro 2026");const dec=financialPeriod(s.entries,s.archivedData,s.currentMonth,s.currentMonth,"Wesly");assert.deepEqual([dec.expenses,dec.card,dec.generalInvoiceTotal],[0,0,0]);assert.deepEqual(dec.profileEntries,[]);assert.equal(financialPeriod(s.entries,s.archivedData,s.currentMonth,"Novembro 2026","Wesly").expenses,expected);}});
test("different profiles and general invoice use exactly the same period",()=>{const rows=[buy(1,71),buy(2,22.02,"Pai"),buy(3,30,"Wesly","DESPESAS SIMPLES","CASA")];const w=financialPeriod(rows,{},"Novembro 2026","Novembro 2026","Wesly"),p=financialPeriod(rows,{},"Novembro 2026","Novembro 2026","Pai");assert.deepEqual([w.expenses,w.card,w.generalInvoiceTotal,w.allExpenses,w.allCard],[101,71,93.02,123.02,93.02]);assert.deepEqual([p.expenses,p.card,p.generalInvoiceTotal],[22.02,22.02,93.02]);assert.equal(sumMoney(expenseGroups(w.profileEntries).map(x=>x.value)),101);});
test("identical copies counted once but flagged, divergent records never overwritten",()=>{const row=buy(1,93.02),rows=[row,{...row}];const a=financialPeriod(rows,{},"Novembro 2026","Novembro 2026","Wesly");assert.equal(a.expenses,93.02);assert.ok(auditPeriodIntegrity(rows,{},"Novembro 2026",{}).some(x=>x.kind.includes("repetido")));assert.ok(auditPeriodIntegrity([row],{"Dezembro 2026":[row]},"Novembro 2026",{}).some(x=>x.kind.includes("outro mês")));assert.ok(auditPeriodIntegrity([row],{},"Novembro 2026",{"Novembro 2026":{expenses:0,card:0}}).some(x=>x.kind.includes("resumo")));const s={...blank(),entries:[row],archivedData:{"Novembro 2026":[buy(2,12)]}};assert.throws(()=>moveMonth(s,"Dezembro 2026"));assert.equal(s.entries[0].value,93.02);});
test("explicit month move for dated purchase, never implicit from date",()=>{let s={...blank(),entries:[{...buy(1,93.02),purchaseDate:"2026-11-26"}]};s=changeRecordedEntry(s,"Novembro 2026",1,{...s.entries[0],purchaseDate:"2026-12-09"});assert.equal(financialPeriod(s.entries,s.archivedData,s.currentMonth,"Novembro 2026","Wesly").expenses,93.02);s=changeRecordedEntry(s,"Novembro 2026",1,s.entries[0],"Dezembro 2026");assert.equal(financialPeriod(s.entries,s.archivedData,s.currentMonth,"Novembro 2026","Wesly").expenses,0);assert.equal(financialPeriod(s.entries,s.archivedData,s.currentMonth,"Dezembro 2026","Wesly").expenses,93.02);});
test("payment flags stay in reference month and do not create expense rows",()=>{let flags=togglePaidExpense({},"Novembro 2026","FATURA");assert.equal(isPaidExpense(flags,"Novembro 2026","FATURA"),true);assert.equal(isPaidExpense(flags,"Dezembro 2026","FATURA"),false);const rows=[buy(1,100)];assert.equal(financialPeriod(rows,{},"Novembro 2026","Novembro 2026","Wesly").expenses,100);flags=togglePaidExpense(flags,"Novembro 2026","FATURA");assert.equal(isPaidExpense(flags,"Novembro 2026","FATURA"),false);assert.equal(rows.length,1);});
test("three manually scheduled installments preserve independent periods, no automatic installment feature assumed",()=>{const s={...blank(),entries:[buy(1,100)],archivedData:{"Dezembro 2026":[buy(2,100)],"Janeiro 2027":[buy(3,100)]}};for(const m of ["Novembro 2026","Dezembro 2026","Janeiro 2027"])assert.equal(financialPeriod(s.entries,s.archivedData,s.currentMonth,m,"Wesly").expenses,100);assert.equal(financialPeriod(s.entries,s.archivedData,s.currentMonth,"Fevereiro 2027","Wesly").expenses,0);});
test("300 deterministic sequences with independent integer-cent oracle, edits, deletes, explicit moves, reload and restore",()=>{const months=["Novembro 2026","Dezembro 2026","Janeiro 2027","Fevereiro 2027"];for(let seed=1;seed<=300;seed++){let s=blank();const oracle=new Map<string,Map<number,number>>(months.map(m=>[m,new Map()]));let random=seed;const rnd=(n:number)=>{random=(Math.imul(random,1664525)+1013904223)>>>0;return random%n;};let id=0;for(let step=0;step<24;step++){const m=months[rnd(4)];s=moveMonth(s,m);const expected=oracle.get(m)!;const op=rnd(4);if(op===0||!expected.size){const cents=1+rnd(100000);id++;s={...s,entries:[...s.entries,buy(id,cents/100)]};expected.set(id,cents);}else{const [key,old]=Array.from(expected)[rnd(expected.size)];if(op===1){const cents=1+rnd(100000);s=changeRecordedEntry(s,m,key,buy(key,cents/100));expected.set(key,cents);}else if(op===2){s=changeRecordedEntry(s,m,key,null);expected.delete(key);}else{const dest=months[rnd(4)];s=changeRecordedEntry(s,m,key,buy(key,old/100),dest);expected.delete(key);oracle.get(dest)!.set(key,old);}}if(step%3===0){const backup=JSON.stringify(s);s=JSON.parse(backup);assert.equal(JSON.stringify(s),backup);}for(const target of months){const want=oracle.get(target)!;const total=Array.from(want.values()).reduce((a,b)=>a+b,0);const got=financialPeriod(s.entries,s.archivedData,s.currentMonth,target,"Wesly");assert.equal(Math.round(got.expenses*100),total);assert.equal(Math.round(got.card*100),total);assert.equal(got.rows.length,want.size);assert.equal(Math.round(sumMoney(expenseGroups(got.rows).map(x=>x.value))*100),total);}}}});
test("remote snapshot orientation keeps local chosen month and all incoming entries",()=>{const incoming={...blank(),entries:[buy(1,93.02)],archivedData:{"Dezembro 2026":[buy(2,12)]}};const oriented=moveMonth(incoming,"Dezembro 2026");assert.equal(oriented.currentMonth,"Dezembro 2026");assert.equal(financialPeriod(oriented.entries,oriented.archivedData,oriented.currentMonth,"Dezembro 2026","Wesly").expenses,12);assert.equal(financialPeriod(oriented.entries,oriented.archivedData,oriented.currentMonth,"Novembro 2026","Wesly").expenses,93.02);assert.equal(incoming.currentMonth,"Novembro 2026");});

import {weslyInvoiceExpenseTotal,bindInvoiceOwner} from "../client/src/lib/financeSafety.ts";
test("DESPESAS only Wesly's invoice origin, other metrics remain independent",()=>{
 const rows=[buy(1,582.03),buy(2,886.82,"Cristiano"),buy(3,893,"Wesly","DESPESAS SIMPLES","CASA")];
 const p=financialPeriod(rows,{},"Novembro 2026","Novembro 2026","Wesly");
 assert.equal(weslyInvoiceExpenseTotal(rows,{},"Novembro 2026","Novembro 2026","account-w"),582.03);
 assert.deepEqual([p.expenses,p.card,p.generalInvoiceTotal,sumMoney([2000,-p.expenses])],[1475.03,582.03,1468.85,524.97]);
});
test("DESPESAS account UUID overrides display name and excludes foreign owners",()=>{
 const rows=[bindInvoiceOwner(buy(1,71),"account-w"),{...buy(2,22.02,"Nome alterado"),invoiceOwnerUserId:"account-w"},{...buy(3,900),invoiceOwnerUserId:"account-other"},bindInvoiceOwner(buy(4,150,"Pai"),"account-w"),{...buy(5,99),invoiceOwnerUserId:null}];
 assert.equal(weslyInvoiceExpenseTotal(rows,{},"Novembro 2026","Novembro 2026","account-w"),93.02);
 assert.equal(weslyInvoiceExpenseTotal(rows,{},"Novembro 2026","Novembro 2026",null),0);
 assert.equal(bindInvoiceOwner({...rows[0],person:"Pai"},"account-w",rows[0]).invoiceOwnerUserId,null);
 assert.equal(bindInvoiceOwner({...rows[0],value:80},"account-w",rows[0]).invoiceOwnerUserId,"account-w");
});
test("DESPESAS monthly competence, edits, deletion and year transition",()=>{
 let s={...blank(),entries:[buy(1,71),buy(2,22.02),buy(3,300,"Pai")],archivedData:{"Dezembro 2026":[buy(4,100)],"Janeiro 2027":[buy(5,100)]}};
 const calc=()=>weslyInvoiceExpenseTotal(s.entries,s.archivedData,s.currentMonth,s.currentMonth,"account-w");
 assert.equal(calc(),93.02);
 s=moveMonth(s,"Dezembro 2026");assert.equal(calc(),100);
 s=moveMonth(s,"Janeiro 2027");assert.equal(calc(),100);
 s=moveMonth(s,"Fevereiro 2027");assert.equal(calc(),0);
 s=moveMonth(s,"Novembro 2026");assert.equal(calc(),93.02);
 s=changeRecordedEntry(s,"Novembro 2026",1,buy(1,80));assert.equal(calc(),102.02);
 s=changeRecordedEntry(s,"Novembro 2026",2,null);assert.equal(calc(),80);
 s={...s,entries:[...s.entries,buy(6,10)]};assert.equal(calc(),90);
});
test("DESPESAS deduplicates identifiers and handles explicit cancellation and reversal fixtures",()=>{
 const a=buy(1,100),rows=[a,{...a},{...buy(2,60),status:"cancelado"},{...buy(3,20),kind:"estorno"},buy(4,-5),buy(5,999,"Pai"),buy(6,10),buy(6,11)];
 assert.equal(weslyInvoiceExpenseTotal(rows,{},"Novembro 2026","Novembro 2026","account-w"),75);
 assert.equal(weslyInvoiceExpenseTotal(rows,{},"Novembro 2026","Dezembro 2026","account-w"),0);
});

import {reconcileDerivedSummaries} from "../client/src/lib/financeSafety.ts";
test("repair historical June and July totals, never change purchases or salaries",()=>{
 const input={currentMonth:"Novembro 2026",entries:[buy(1,582.03)],archivedData:{"Junho 2026":[buy(2,229.65),buy(3,87.61,"Pai"),buy(4,753,"Wesly","DESPESAS SIMPLES","CASA")],"Julho 2026":[buy(5,25.5)],"Dezembro 2026":[]},summaries:{"Junho 2026":{salary:1540,expenses:982.65,card:229.65},"Julho 2026":{salary:1540,expenses:0,card:0},"Novembro 2026":{salary:1640,expenses:582.03,card:582.03},"Dezembro 2026":{salary:0,expenses:0,card:0},"Agosto 2026":{salary:1000,expenses:123,card:45}},paidExpenses:{"Julho 2026::FATURA":true}};
 const before=JSON.stringify(input);
 const fixed=reconcileDerivedSummaries(input);
 assert.deepEqual(fixed.summaries["Junho 2026"],{salary:1540,expenses:1070.26,card:317.26});
 assert.deepEqual(fixed.summaries["Julho 2026"],{salary:1540,expenses:25.5,card:25.5});
 assert.equal(fixed.entries,input.entries);assert.equal(fixed.archivedData,input.archivedData);assert.equal(fixed.paidExpenses,input.paidExpenses);
 assert.equal(fixed.summaries["Agosto 2026"],input.summaries["Agosto 2026"]);
 assert.equal(JSON.stringify(input),before);assert.equal(reconcileDerivedSummaries(fixed),fixed);
 assert.equal(auditPeriodIntegrity(fixed.entries,fixed.archivedData,fixed.currentMonth,fixed.summaries).length,0);
 assert.equal(weslyInvoiceExpenseTotal(fixed.entries,fixed.archivedData,fixed.currentMonth,"Novembro 2026","account-w"),582.03);
});
test("do not repair ambiguous original records or malformed snapshots",()=>{
 const base={currentMonth:"Novembro 2026",entries:[buy(1,93.02)],archivedData:{} as Record<string,ReturnType<typeof buy>[]>,summaries:{"Novembro 2026":{salary:100,expenses:0,card:0}}};
 for(const bad of [{...base,entries:[buy(1,93.02),buy(1,99)]},{...base,archivedData:{"Dezembro 2026":[buy(1,93.02)]}},{...base,archivedData:{"Novembro 2026":[buy(2,10)]}},{...base,entries:[buy(1,-10)]},{...base,entries:[{...buy(1,10),status:"cancelado"}]},{...base,archivedData:{"Julho 2026":null}}])assert.equal(reconcileDerivedSummaries(bad),bad);
});
test("reconcile is idempotent through edit, month rotation, JSON restore and repeated sync",()=>{
 let s={...blank(),entries:[buy(1,71),buy(2,22.02)],archivedData:{"Dezembro 2026":[] as ReturnType<typeof buy>[],"Janeiro 2027":[buy(3,100)]} as Record<string,ReturnType<typeof buy>[]>,summaries:{"Novembro 2026":{salary:1640,expenses:0,card:0},"Dezembro 2026":{salary:0,expenses:0,card:0},"Janeiro 2027":{salary:0,expenses:0,card:0}}};
 for(let i=0;i<100;i++){s=moveMonth(s,["Dezembro 2026","Janeiro 2027","Novembro 2026"][i%3]);s=reconcileDerivedSummaries(JSON.parse(JSON.stringify(s)) as typeof s);assert.equal(reconcileDerivedSummaries(s),s);assert.equal(s.summaries["Novembro 2026"].expenses,93.02);assert.equal(s.summaries["Dezembro 2026"].expenses,0);assert.equal(s.summaries["Janeiro 2027"].expenses,100);}
 s=changeRecordedEntry(s,"Novembro 2026",1,buy(1,80));s=reconcileDerivedSummaries(s);assert.equal(s.summaries["Novembro 2026"].expenses,102.02);
 s=changeRecordedEntry(s,"Novembro 2026",2,null);s=reconcileDerivedSummaries(s);assert.equal(s.summaries["Novembro 2026"].expenses,80);
});

import {weslySimpleExpenseTotal} from "../client/src/lib/financeSafety.ts";
test("dashboard Wesly screenshot regression: simple expenses 893, card 582.03, shared invoice 1468.85",()=>{
 const rows=[buy(1,85,"Wesly","DESPESAS SIMPLES","ACADEMIA"),buy(2,28,"Wesly","DESPESAS SIMPLES","ÁGUA"),buy(3,595,"Wesly","CONTA SIMPLES","CASA"),buy(4,85,"Wesly","DESPESAS SIMPLES","INTERNET"),buy(5,100,"Wesly","DESPESAS SIMPLES","PAI"),buy(6,582.03),buy(7,886.82,"Pai"),buy(8,99,"Pai","CONTA SIMPLES","CASA")];
 const p=financialPeriod(rows,{},"Novembro 2026","Novembro 2026","Wesly");
 assert.equal(weslySimpleExpenseTotal(rows,{},"Novembro 2026","Novembro 2026","account-w"),893);
 assert.deepEqual([p.expenses,p.card,p.generalInvoiceTotal,sumMoney([1640,-p.expenses])],[1475.03,582.03,1468.85,164.97]);
 assert.equal(weslySimpleExpenseTotal(rows,{},"Novembro 2026","Dezembro 2026","account-w"),0);
});
test("dashboard simple expenses isolate owner, deduplicate, ignore canceled entries and net refunds",()=>{
 const a=bindInvoiceOwner(buy(1,100,"Wesly","CONTA SIMPLES","CASA"),"account-w");
 const rows=[a,{...a},{...a,id:2,value:20,kind:"estorno"},{...a,id:3,value:50,status:"cancelado"},{...a,id:4,value:900,invoiceOwnerUserId:"account-other"},buy(5,582.03),buy(6,99,"Pai","CONTA SIMPLES","CASA")];
 assert.equal(weslySimpleExpenseTotal(rows,{},"Novembro 2026","Novembro 2026","account-w"),80);
});
test("dashboard simple expenses update on edits and deletion without monthly carryover",()=>{
 let s={...blank(),entries:[buy(1,893,"Wesly","CONTA SIMPLES","CASA"),buy(2,582.03)]};
 const calc=()=>weslySimpleExpenseTotal(s.entries,s.archivedData,s.currentMonth,s.currentMonth,"account-w");
 assert.equal(calc(),893);s=moveMonth(s,"Dezembro 2026");assert.equal(calc(),0);s=moveMonth(s,"Janeiro 2027");assert.equal(calc(),0);s=moveMonth(s,"Novembro 2026");assert.equal(calc(),893);
 s=changeRecordedEntry(s,"Novembro 2026",1,buy(1,900,"Wesly","CONTA SIMPLES","CASA"));assert.equal(calc(),900);
 s=changeRecordedEntry(s,"Novembro 2026",1,null);assert.equal(calc(),0);assert.equal(financialPeriod(s.entries,s.archivedData,s.currentMonth,s.currentMonth,"Wesly").card,582.03);
});

import {createBiometricSessionStorage} from "../client/src/lib/biometricSessionStorage.ts";
import {readFileSync} from "node:fs";
test("biometric session storage preserves both accounts through 100 switches",async()=>{
 const vaults=new Map<string,string>();
 const {storage,setVaultUser}=createBiometricSessionStorage(async(id,session)=>{vaults.set(id,session);});
 const key="sb-test-auth-token";
 const token=(id:string,n:number)=>JSON.stringify({user:{id},access_token:"access"+n,refresh_token:"refresh"+n});
 for(let i=0;i<100;i++){
  const a=token("A",i),b=token("B",i);
  setVaultUser("A");await storage.setItem(key,a);
  await storage.removeItem(key);
  await storage.setItem(key,b);assert.equal(vaults.get("A"),a);
  setVaultUser("B");await storage.setItem(key,b);
  await storage.removeItem(key);assert.equal(await storage.getItem(key),null);
  assert.equal(vaults.get("A"),a);assert.equal(vaults.get("B"),b);
 }
});
test("foreign account session cannot replace authorized account vault",async()=>{
 const writes:string[]=[];
 const {storage,setVaultUser}=createBiometricSessionStorage(async(id)=>{writes.push(id);});
 const key="sb-test-auth-token";
 setVaultUser("A");
 await storage.setItem(key,JSON.stringify({user:{id:"B"}}));
 await storage.setItem(key,JSON.stringify({user:{id:"A"}}));
 assert.deepEqual(writes,[]);
 setVaultUser("A");await storage.setItem(key,JSON.stringify({user:{id:"A"}}));
 assert.deepEqual(writes,["A"]);
});
test("biometric integration: explicit account selection and local lock, no global vault deletion",()=>{
 const source=(path:string)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
 const gate=source("client/src/components/AuthGate.tsx"),home=source("client/src/pages/Home.tsx"),settings=source("client/src/components/PasskeySettings.tsx"),native=source("android/app/src/main/java/com/financas/controle/FinanceBiometricPlugin.java");
 assert.ok(gate.includes("authenticate({enroll:false,userId:digitalUser})"));
 assert.ok(gate.includes("session.user?.id!==status.userId"));
 assert.ok(gate.includes("await FinanceBiometric.lock()"));
 assert.ok(!home.includes("FinanceBiometric.disable("));
 assert.ok(settings.includes("FinanceBiometric.disable({userId})"));
 assert.ok(native.includes('PREFIX+user+"_"'));
 assert.ok(native.includes('user.equals(new JSONObject(session).getJSONObject("user").getString("id"))'));
 assert.ok(native.includes("saveSession(user,call.getString"));
});

test("balance ring uses a single scalable SVG for arc, percentage and label",()=>{
 const component=readFileSync(new URL("../client/src/components/AuroraInsights.tsx",import.meta.url),"utf8");
 const css=readFileSync(new URL("../client/src/aurora.css",import.meta.url),"utf8");
 const ring=component.slice(component.indexOf("export function AuroraBalanceRing"),component.indexOf("export default function AuroraInsights"));
 assert.match(ring,/viewBox="0 0 100 100"/);
 assert.match(ring,/<g transform="rotate\(-90 50 50\)">/);
 assert.match(ring,/<text x="50" y="48" textAnchor="middle" className="aurora-ring-value">/);
 assert.match(ring,/<text x="50" y="64" textAnchor="middle" className="aurora-ring-label">disponível<\/text>/);
 assert.ok(!ring.includes("<b>")&&!ring.includes("<small>"));
 assert.match(css,/\.aurora-ring > svg \{[^}]*transform: none/);
 assert.match(css,/\.aurora-ring-value \{[^}]*stroke: none/);
 // The original financial formula remains unchanged.
 assert.ok(ring.includes("Math.max(0, Math.min(100, leftover / salary * 100))"));
});

import {invoicePreferenceKey,invoiceMode,openInvoiceMonth,registrationMonth,insertRegistration} from "../client/src/lib/invoiceRegistration.ts";
test("invoice preference is disabled by default and isolated by account",()=>{
 const prefs=new Map<string,string>();const storage={getItem:(k:string)=>prefs.get(k)??null};
 assert.equal(invoiceMode(storage,"A"),false);
 prefs.set(invoicePreferenceKey("A"),"true");
 assert.equal(invoiceMode(storage,"A"),true);assert.equal(invoiceMode(storage,"B"),false);assert.equal(invoiceMode(storage,null),false);
});
test("invoice cycle day 3 and year transition; manual installment month overrides default",()=>{
 const now=new Date(2026,11,9,12);
 assert.equal(openInvoiceMonth(now),"Janeiro 2027");
 assert.equal(openInvoiceMonth(new Date(2027,0,3,12)),"Janeiro 2027");
 assert.equal(openInvoiceMonth(new Date(2027,0,4,12)),"Fevereiro 2027");
 assert.equal(registrationMonth(true,"CARTÃO","FATURA","","Dezembro 2026",now),"Janeiro 2027");
 assert.equal(registrationMonth(true,"CARTÃO","FUTURA","","Dezembro 2026",now),"Fevereiro 2027");
 assert.equal(registrationMonth(true,"CARTÃO","FATURA","Março 2027","Dezembro 2026",now),"Março 2027");
 assert.equal(registrationMonth(false,"CARTÃO","FATURA","","Dezembro 2026",now),"Dezembro 2026");
 assert.equal(registrationMonth(true,"CONTA SIMPLES","CASA","","Dezembro 2026",now),"Dezembro 2026");
 assert.throws(()=>registrationMonth(true,"CARTÃO","FATURA","invalid","Dezembro 2026",now));
});
test("future installment insertion preserves current and destination records with no duplicate IDs",()=>{
 const current=[entry(1,90)],archive={"Janeiro 2027":[entry(2,50)]};
 const jan=insertRegistration(current,archive,"Dezembro 2026","Janeiro 2027",entry(3,100));
 assert.deepEqual(jan,[entry(3,100),entry(2,50)]);
 assert.deepEqual(current,[entry(1,90)]);assert.deepEqual(archive["Janeiro 2027"],[entry(2,50)]);
 assert.throws(()=>insertRegistration(current,archive,"Dezembro 2026","Janeiro 2027",entry(1,100)));
});

test("sync queue drains after automatic and manual writes and retains conflict guards",()=>{
 const home=readFileSync(new URL("../client/src/pages/Home.tsx",import.meta.url),"utf8");
 assert.ok(home.includes("if(writeInFlightRef.current){queuedSyncRef.current=true;return;}"));
 assert.ok(home.includes("drainQueuedSync(userId)"));
 assert.equal(home.split("drainQueuedSync(userId)").length-1,2);
 assert.ok(home.includes("userIdRef.current===uid&&localDirtyRef.current&&!pendingSyncConflictRef.current&&!writeInFlightRef.current&&!persistTimerRef.current&&navigator.onLine"));
 assert.ok(home.includes("window.setInterval(retry,10000)"));
 assert.ok(home.includes('.eq("user_id",userId).in("month",months)'));
 assert.ok(home.includes('updateQuery.eq("source_updated_at", currentVersion)'));
 assert.equal(syncStatus({online:true,conflict:false,backupPending:true,busy:false,pending:false,failed:false,verifiedAt:60000,now:120000}).label,"Backup mensal pendente");
});

test("invoice panel can show January or February without changing December balance",()=>{
 const rows=[buy(1,893,"Wesly","DESPESAS SIMPLES","CASA")];
 const archive={"Janeiro 2027":[buy(2,100),buy(3,50,"Pai")],"Fevereiro 2027":[buy(4,75,"Wesly","CARTÃO","FUTURA"),buy(5,25,"Vanessa","CARTÃO","FUTURA")]};
 const dec=financialPeriod(rows,archive,"Dezembro 2026","Dezembro 2026","Wesly");
 const jan=financialPeriod(rows,archive,"Dezembro 2026","Janeiro 2027","Wesly");
 const feb=financialPeriod(rows,archive,"Dezembro 2026","Fevereiro 2027","Wesly");
 assert.equal(1640-dec.expenses,747);assert.equal(dec.card,0);
 assert.deepEqual([jan.card,jan.generalInvoiceTotal],[100,150]);
 assert.deepEqual([feb.card,feb.generalInvoiceTotal],[75,100]);
 const home=readFileSync(new URL("../client/src/pages/Home.tsx",import.meta.url),"utf8");
 assert.ok(home.includes("useInvoiceMonth?policy.personalInvoice:dashboardRead.card"));
 assert.ok(home.includes("useInvoiceMonth?policy.familyInvoice:dashboardRead.generalInvoiceTotal"));
 assert.ok(home.includes("const leftover = dashboardRead.balance"));
 assert.ok(home.includes("if(separateInvoice)setPanelInvoiceMonth(entryMonth)"));
});

test("payment list uses the selected invoice period without moving ordinary expenses",()=>{
 const home=readFileSync(new URL("../client/src/pages/Home.tsx",import.meta.url),"utf8");
 assert.ok(home.includes("invoiceCycles={visibleWeslyInvoiceCycles} currentInvoiceMonth={invoiceMonth}"));
 assert.ok(home.includes("group.month === currentInvoiceMonth && getInvoicePaidStatus"));
 assert.ok(home.includes("useInvoiceMonth?(policy.personalInvoice!==0?"));
 assert.ok(home.includes("togglePaidExpenseState(current, invoiceMonth, \"FATURA\")"));
 const rows=[buy(1,893,"Wesly","DESPESAS SIMPLES","CASA")];
 const archive={"Janeiro 2027":[buy(2,490.13),buy(3,468.02,"Pai")]};
 const jan=financialPeriod(rows,archive,"Dezembro 2026","Janeiro 2027","Wesly");
 assert.equal(jan.card,490.13);assert.equal(sumMoney([1640,-893,-jan.card]),256.87);
 assert.equal(financialPeriod(rows,archive,"Dezembro 2026","Dezembro 2026","Wesly").card,0);
});

import {financePolicy,financialInsights} from "../client/src/lib/financePolicy.ts";
test("central policy: 2400 independent scenarios across 12 month boundaries and profiles",()=>{
 let seed=81;const rnd=(n:number)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
 const months=["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
 for(let i=0;i<2400;i++){
  const month=months[i%12]+" 2026",next=nextMonthSafe(month),simple=rnd(150000),personal=rnd(120000),family=rnd(120000),old=rnd(80000),salary=164000;
  const entries=[buy(1,simple/100,"Wesly","CONTA SIMPLES","CASA"),buy(2,old/100)];
  const archivedData={[next]:[buy(3,personal/100),buy(4,family/100,"Pai")]};
  const data={accountId:"test-account",person:"Wesly",salaryPerson:"Wesly",currentMonth:month,entries,archivedData,summaries:{[month]:{salary:salary/100,expenses:(simple+old)/100,card:old/100}},paidExpenses:{[next+"::FATURA"]:i%2===0},balanceInvoiceMonth:next};
  const p=financePolicy(data,month);
  assert.equal(Math.round(p.balance*100),salary-simple-personal);assert.equal(Math.round(p.familyInvoice*100),personal+family);
  assert.equal(Math.round(p.personalInvoice*100),personal);assert.equal(p.invoicePaid,i%2===0);
  assert.equal(Math.round(financePolicy({...data,balanceInvoiceMonth:undefined},month).balance*100),salary-simple-old);
  assert.equal(Math.round(financePolicy({...data,person:"Pai"},month).personalInvoice*100),family);
  assert.equal(p.invoiceMonth,next);
 }
});

import {syncStatus,type SyncStatusInput} from "../client/src/lib/syncStatus.ts";
test("sync indicator never claims confirmation without successful receipt",()=>{
 const base:SyncStatusInput={online:true,conflict:false,backupPending:false,busy:false,pending:false,failed:false,verifiedAt:null,now:120000};
 assert.equal(syncStatus(base).tone,"amber");
 const verified={...base,verifiedAt:60000};
 assert.deepEqual(syncStatus(verified),{label:"Conectado · sincronizado há 1 min",tone:"green"});
 for(const change of [{online:false},{conflict:true},{backupPending:true},{busy:true},{pending:true},{failed:true}])assert.notEqual(syncStatus({...verified,...change}).tone,"green");
 assert.equal(syncStatus({...verified,now:3660000}).label,"Conectado · sincronizado há 1 h");
});

test("automatic sync confirms clean startup, retries backup and preserves conflict guards",()=>{
 const home=readFileSync(new URL("../client/src/pages/Home.tsx",import.meta.url),"utf8");
 assert.ok(home.includes("if(!syncReceipt||syncReceipt.uid!==userIdRef.current)void syncNow()"));
 assert.ok(home.includes("if(localDirtyRef.current||backupPending){void syncNow();return;}"));
 assert.ok(home.includes("if(!navigator.onLine||pendingSyncConflictRef.current||writeInFlightRef.current||persistTimerRef.current)return;"));
 assert.ok(home.includes('retry();\n    window.addEventListener("online",retry)'));
});

import {invoicePreferenceDecision,invoicePendingKey} from "../client/src/lib/invoiceRegistration.ts";
test("account invoice preference migrates legacy opt-in without overwriting existing cloud choice",()=>{
 const prefs=new Map<string,string>();
 const storage={getItem:(k:string)=>prefs.get(k)??null,setItem:(k:string,v:string)=>{prefs.set(k,v)},removeItem:(k:string)=>{prefs.delete(k)}};
 assert.deepEqual(invoicePreferenceDecision(storage,"A",undefined),{enabled:false,upload:undefined});
 prefs.set(invoicePreferenceKey("A"),"true");
 assert.deepEqual(invoicePreferenceDecision(storage,"A",undefined),{enabled:true,upload:true});
 assert.deepEqual(invoicePreferenceDecision(storage,"A",false),{enabled:false,upload:undefined});
 assert.deepEqual(invoicePreferenceDecision(storage,"B",true),{enabled:true,upload:undefined});
 assert.deepEqual(invoicePreferenceDecision(storage,"B",undefined),{enabled:false,upload:undefined});
 prefs.set(invoicePendingKey("A"),"false");
 assert.deepEqual(invoicePreferenceDecision(storage,"A",true),{enabled:false,upload:false});
 assert.deepEqual(invoicePreferenceDecision(storage,"B",true),{enabled:true,upload:undefined});
});
test("account preference sync verifies authenticated identity and server value",()=>{
 const home=readFileSync(new URL("../client/src/pages/Home.tsx",import.meta.url),"utf8");
 assert.ok(home.includes("supabase.auth.updateUser({data:{[invoiceAccountField]:decision.upload}})"));
 assert.ok(home.includes("verified.data.user?.id!==uid"));
 assert.ok(home.includes("verified.data.user.user_metadata?.[invoiceAccountField]!==decision.upload"));
 assert.ok(home.includes("localStorage.getItem(invoicePendingKey(uid))!==pendingAtStart"));
});

import {individualInvoiceMessage,whatsappInvoiceUrl} from "../client/src/lib/invoiceShare.ts";
test("WhatsApp invoice includes only selected person and period, with cent-exact total",()=>{
 const rows=[{id:1,person:"Vanessa",origin:"CARTÃO",expense:"FATURA",value:10.15,purchaseDate:"2026-12-10"},{id:2,person:"Vanessa",origin:"CARTÃO",expense:"FATURA",value:20.25},{id:3,person:"Wesly",origin:"CARTÃO",expense:"FATURA",value:500},{id:4,person:"Vanessa",origin:"PIX",expense:"Alimentação",value:700}];
 const result=individualInvoiceMessage([],{"Janeiro 2027":rows,"Novembro 2026":[{...rows[0],id:5,value:900}]},"Dezembro 2026","Janeiro 2027","Vanessa");
 assert.equal(result.total,30.4);assert.equal(result.rows.length,2);
 assert.ok(result.message.includes("10/12/2026"));assert.ok(result.message.includes("30,40"));assert.ok(!result.message.includes("Wesly"));assert.ok(!result.message.includes("700"));assert.ok(!result.message.includes("900"));
 assert.equal(decodeURIComponent(whatsappInvoiceUrl(result.message).split("text=")[1]),result.message);
 assert.equal(individualInvoiceMessage(rows,{},"Dezembro 2026","Dezembro 2026","Cristiane").rows.length,0);
});

import {invoicePosterData} from "../client/src/lib/invoicePoster.ts";
test("individual poster never includes another person and keeps every recorded item",()=>{
 const rows=[{id:1,person:"Vanessa",origin:"CARTÃO",expense:"FATURA",value:85,purchaseDate:"2026-12-10"},{id:2,person:"Vanessa",origin:"CARTÃO",expense:"FATURA",value:49.9},{id:3,person:"Vanessa",origin:"CARTÃO",expense:"FATURA",value:35.5}];
 const poster=invoicePosterData("Vanessa","Janeiro 2027",rows);
 assert.equal(poster.person,"Vanessa");assert.equal(poster.month,"Janeiro 2027");
 assert.equal(poster.items.length,3);assert.ok(poster.total.includes("170,40"));assert.equal(poster.items[0].date,"10/12/2026");
 assert.throws(()=>invoicePosterData("Vanessa","Janeiro 2027",[...rows,{...rows[0],id:4,person:"Pai"}]));
 assert.throws(()=>invoicePosterData("Vanessa","Janeiro 2027",[]));
 const long=Array.from({length:100},(_,i)=>({...rows[0],id:i+1,value:0.01}));
 assert.equal(invoicePosterData("Vanessa","Janeiro 2027",long).items.length,100);
 assert.ok(invoicePosterData("Vanessa","Janeiro 2027",long).total.includes("1,00"));
});

import {editViewportGeometry, focusedFieldScrollDelta} from "../client/src/lib/editViewport.ts";
test("edit dialog adapts to reduced visual viewport and reveals the focused amount",()=>{
 assert.deepEqual(editViewportGeometry(780,320,0),{height:320,top:0});
 assert.deepEqual(editViewportGeometry(320,320,0),{height:320,top:0});
 assert.deepEqual(editViewportGeometry(780,260,22),{height:260,top:22});
 assert.deepEqual(editViewportGeometry(780),{height:780,top:0});
 assert.equal(focusedFieldScrollDelta(210,254,55,184),70);
 assert.equal(focusedFieldScrollDelta(30,74,55,184),-25);
 assert.equal(focusedFieldScrollDelta(80,124,55,184),0);
 assert.equal(focusedFieldScrollDelta(90,260,55,184),35);
});
test("Android entry amount editor never opens the system keyboard; browser keeps conventional input",()=>{
 const home=readFileSync(new URL("../client/src/pages/Home.tsx",import.meta.url),"utf8");
 const css=readFileSync(new URL("../client/src/index.css",import.meta.url),"utf8");
 const manifest=readFileSync(new URL("../android/app/src/main/AndroidManifest.xml",import.meta.url),"utf8");
 const activity=readFileSync(new URL("../android/app/src/main/java/com/financas/controle/MainActivity.java",import.meta.url),"utf8");
 const pad=readFileSync(new URL("../client/src/components/EntryAmountPad.tsx",import.meta.url),"utf8");
 assert.ok(home.includes("if (nativeEntryEditor || !editing"));
 assert.ok(home.includes("nativeEntryEditor && amountPadOpen ? <EntryAmountPad"));
 assert.ok(home.includes('nativeEntryEditor && <div className="edit-entry-value-wrap"'));
 assert.ok(home.includes('!nativeEntryEditor && <label className="field-label">VALOR<input'));
 assert.ok(!/<(?:input|textarea)\b|contentEditable/.test(pad));
 assert.match(css,/\.edit-entry-fields\s*\{[^}]*overflow-y:\s*auto/);
 assert.match(manifest,/android:windowSoftInputMode="adjustPan"/);
 assert.ok(activity.includes("SOFT_INPUT_ADJUST_PAN"));
 assert.ok(!activity.includes("SOFT_INPUT_ADJUST_RESIZE"));
});
import {startAmountPad,pressAmountPad} from "../client/src/lib/entryAmountPad.ts";
test("entry amount keypad: replacing, editing cents, backspace, clearing and exact parsing",()=>{
 const old=startAmountPad(10.9);
 assert.deepEqual(old,{text:"10,90",replace:true});
 const amount=["2","0",",","5","1","9"].reduce(pressAmountPad,old);
 assert.deepEqual(amount,{text:"20,51",replace:false});
 assert.equal(parseMoney(amount.text),20.51);
 const corrected=pressAmountPad(pressAmountPad(amount,"backspace"),"0");
 assert.equal(parseMoney(corrected.text),20.5);
 assert.deepEqual(pressAmountPad(old,"backspace"),{text:"10,9",replace:false});
 assert.deepEqual(pressAmountPad(old,"clear"),{text:"",replace:false});
 assert.equal(parseMoney(["0",",","0","1"].reduce(pressAmountPad,old).text),0.01);
 assert.equal(parseMoney(["0","0","8"].reduce(pressAmountPad,old).text),8);
 assert.equal(parseMoney(startAmountPad(1234.56).text),1234.56);
 assert.deepEqual(old,{text:"10,90",replace:true});
});


import {displayedInvoice,formDestination,invoiceProjection,invoiceContext,scheduleError} from "../client/src/lib/invoiceCycles.ts";

test("Invoice follows closing day, panel selection, restart and financial month",()=>{
  const dec="Dezembro 2026", jan="Janeiro 2027", feb="Fevereiro 2027";
  const now=new Date(2026,11,23,12);
  const card={origin:"Cartão",expense:"Fatura"};
  assert.equal(displayedInvoice(dec,"",now),jan);
  assert.equal(displayedInvoice(feb,"",now),feb);
  assert.equal(displayedInvoice(dec,feb,now),feb);
  assert.equal(formDestination(true,card,dec,feb,now),feb);
  assert.equal(formDestination(true,{...card,invoiceMonth:jan},dec,feb,now),jan);
  assert.equal(formDestination(false,card,dec,feb,now),dec);
  assert.equal(formDestination(true,{origin:"Conta simples",expense:"Casa"},dec,feb,now),dec);
  assert.equal(formDestination(true,{...card,expense:"FUTURA"},dec,jan,now),feb);
  const last=new Date(2027,0,3,23,59), first=new Date(2027,0,4,0,0);
  assert.equal(displayedInvoice(jan,"",last),jan);
  assert.equal(displayedInvoice(jan,"",first),feb);
  assert.notEqual(invoiceContext(jan,last),invoiceContext(jan,first));
  assert.equal(formDestination(true,{...card,invoiceMonth:jan},jan,feb,first),jan);
});

test("12 monthly installments from January stop in December with month switches, reload and a shared subscription",()=>{
  const dec="Dezembro 2026",jan="Janeiro 2027";
  const base={person:"A",origin:"Cartão",expense:"Fatura"};
  const purchase={...base,id:1,value:45,purchaseName:"Loja - Parcela 1/12"};
  const subscription={...base,id:2,value:12.95,purchaseName:"Netflix Entretenimento"};
  const originals=[purchase,subscription,{...subscription,id:3,person:"B"},
    {...base,id:4,value:71,purchaseName:"Última - Parcela 2/2"}];
  const initial={currentMonth:dec,entries:[] as typeof originals,archivedData:{[jan]:originals} as Record<string,typeof originals>,archivedMonths:[jan]};
  let state=initial;
  const before=JSON.stringify(state);
  let label=jan;
  for(let i=1;i<=13;i++){
    state=moveMonth(state,label);
    state=JSON.parse(JSON.stringify(state));
    const projected=invoiceProjection(state.entries,state.archivedData,state.currentMonth,label).rows;
    assert.equal(projected.filter(r=>r.purchaseName?.startsWith("Netflix")).length,2);
    assert.equal(projected.filter(r=>r.id===4).length,i===1?1:0);
    const parts=projected.filter(r=>r.purchaseName?.startsWith("Loja"));
    assert.equal(parts.length,i<=12?1:0);
    if(i<=12){assert.equal(parts[0].value,45);assert.equal(parts[0].purchaseName,"Loja - Parcela "+i+"/12");}
    assert.deepEqual(projected,invoiceProjection(state.entries,state.archivedData,state.currentMonth,label).rows);
    label=nextMonthSafe(label);
  }
  state=moveMonth(state,dec);
  assert.equal(invoiceProjection(state.entries,state.archivedData,dec,dec).rows.length,0);
  assert.deepEqual(state.archivedData[jan],originals);
  assert.equal(JSON.stringify(initial),before);
  assert.equal(Object.values(state.archivedData).flat().length,4);
  assert.ok(scheduleError({...base,purchaseName:"Loja",repeatMode:"parts",partNumber:"13",partCount:"12"}));
});

test("Identical amounts stay separate by person, saved installments supersede projections, cancellation is per person",()=>{
  const jan="Janeiro 2027",feb="Fevereiro 2027";
  const row={person:"A",id:11,value:25,origin:"Cartão",expense:"Fatura",purchaseName:"Loja - Parcela 3/10"};
  const manual={...row,id:20,purchaseName:"Loja - Parcela 4/10"};
  const rows=invoiceProjection([row,{...row,id:12,person:"B"},{...row,id:13,person:"C",stopBefore:feb}],{[feb]:[manual]},jan,feb).rows;
  assert.deepEqual(rows.map(x=>x.person),["A","B"]);
  assert.equal(rows[0].id,20);
  assert.equal(rows[1].purchaseName,manual.purchaseName);
});

import {split,amount,readLines,suggest,checkChange,bill,sum,further} from "../client/src/lib/financeCenter.ts";
test("Split shares reconcile in cents, including future installments",()=>{
 for(let i=3;i<2000;i++){
 const shares=split(i,["A","Pai","B"]);
 assert.equal(shares.reduce((s,x)=>s+x.cost,0),i);
 }
 assert.equal(split(25000,["A","Pai","B"]).find(s=>s.person==="Pai")?.cost,8334);
 assert.deepEqual(split(1,["A","B"]),[]);
 const currentMonth="Dezembro 2026",entries=split(25000,["A","Pai","B"]).map((s,id)=>({id:id+1,person:s.person,value:s.cost/100,origin:"Cartão",expense:"Fatura",purchaseName:"Loja - Parcela 3/10"}));
 const book={entries,currentMonth,archivedData:{}};
 for(let i=0;i<8;i++)assert.equal(sum(bill(book,further(currentMonth,i))),25000);
 assert.equal(sum(bill(book,further(currentMonth,8))),0);
 assert(suggest("Loja - Parcela 4/10",25000,book,"Janeiro 2027",["A","Pai","B"]).duplicate);
 assert.throws(()=>checkChange(book,{...book,entries:[...entries,entries[0]]}));
});
test("Local import reads decimal comma and quoted CSV and excludes credits",()=>{
 assert.equal(amount("1.234,56"),123456);
 assert.equal(amount("42.09"),4209);
 assert(Number.isNaN(amount("-12,00")));
 assert.deepEqual(readLines(['date,title,amount','2027-01-02,"Nome, Loja",25.90','2027-01-03,Estorno,-25.90'],false).out,[{title:"Nome, Loja",cost:2590}]);
 assert.equal(readLines(["title amount","Netflix Entretenimento 25,9","Total 25,9"],true).out.length,1);
});

test("Purchase names and installment numbers survive both share formats",()=>{
 const month="Janeiro 2027";
 const base={person:"A",origin:"CARTÃO",expense:"FATURA"};
 const rows=[{...base,id:1,purchaseName:"Loja Azul - Parcela 5/10",value:45},{...base,id:2,purchaseName:"Netflix Entretenimento",value:12.95},{...base,id:3,purchaseType:"Mercado",value:4},{...base,id:4,person:"B",purchaseName:"Outra pessoa",value:50}];
 const result=individualInvoiceMessage(rows,{},month,month,"A");
 const poster=invoicePosterData("A",month,result.rows);
 assert.deepEqual(poster.items.map(x=>x.label),["1. Loja Azul","2. Netflix Entretenimento","3. Mercado"]);
 assert.equal(poster.items[0].detail,"Parcela 5/10");
 assert.equal(poster.items[1].detail,"Assinatura mensal");
 assert.equal(result.total,61.95);
 assert.ok(result.message.includes("Loja Azul · Parcela 5/10"));
 assert.ok(result.message.includes("Netflix Entretenimento · Assinatura mensal"));
 assert.ok(!result.message.includes("Outra pessoa"));
 const next=invoiceProjection(rows,{},month,"Fevereiro 2027").rows;
 assert.equal(invoicePosterData("A","Fevereiro 2027",next).items[0].detail,"Parcela 6/10");
});

import {categoryGuard,renameControl,profileInUse,key as personKey,empty as emptyControl} from "../client/src/lib/financeCenter.ts";
import {remainingParts,seriesKey as cycleKey} from "../client/src/lib/invoiceCycles.ts";
import {recoverBackup,csvName} from "../client/src/lib/financeSafety.ts";

test("Rename carries every individual payment and trash entry without merging profiles",()=>{
 const a="Janeiro 2027",b="Fevereiro 2027";
 const ctrl=emptyControl();
 ctrl.payments={[personKey(a,"Vanessa")]:3000,[personKey(b,"Vanessa")]:1295,[personKey(a,"Pai")]:750};
 ctrl.trash=[{month:a,row:buy(9,30,"Vanessa"),time:"2027-01-01"}];
 const renamed=renameControl(ctrl,"Vanessa","Vane");
 assert.deepEqual(renamed.payments,{[personKey(a,"Vane")]:3000,[personKey(b,"Vane")]:1295,[personKey(a,"Pai")]:750});
 assert.equal(renamed.trash[0].row.person,"Vane");assert.equal(ctrl.trash[0].row.person,"Vanessa");
 assert.throws(()=>renameControl(ctrl,"Vanessa","Pai"));
 assert.ok(profileInUse(blank(),ctrl,"Vanessa"));
 assert.ok(profileInUse({...blank(),archivedData:{[a]:[buy(8,7,"Pai")]}},undefined,"Pai"));
});
test("Reject duplicate names, removal of salary owner and changes to accounting labels",()=>{
 assert.ok(categoryGuard("people",["Wesly","Vanessa"],1," wésly "));
 assert.ok(categoryGuard("people",["Titular","Vanessa"],0));
 assert.ok(categoryGuard("origins",["Cartão"],0,"Crédito"));
 assert.ok(categoryGuard("expenses",["Fatura"],0,"Casa"));
 assert.equal(categoryGuard("people",["Wesly","Vanessa"],1,"Vane"),"");
 assert.equal(categoryGuard("expenses",["Casa"],0,"Água"),"");
});
test("An incomplete backup never copies financial rows or salaries between months",()=>{
 const jan="Janeiro 2027",feb="Fevereiro 2027",rows=[buy(1,45)];
 const old={currentMonth:jan,entries:rows,summaries:{[jan]:{salary:2000}},reminderDay:2,control:{payments:{old:20}}};
 const fresh={currentMonth:feb,entries:[],archivedData:{[jan]:rows}};
 const copy=recoverBackup(old,fresh);
 assert.deepEqual(copy,{...fresh,reminderDay:2});
 assert.deepEqual(recoverBackup(old,{entries:[],archivedData:{[jan]:[]}}).archivedData,{[jan]:[]});
 assert.equal(recoverBackup(old,{currentMonth:feb}).entries,undefined);
});
test("Canceled, refunded and signed entries agree across panel, hub, text and poster",()=>{
 const month="Janeiro 2027",entries=[buy(1,45),{...buy(2,20),status:"CANCELADO"},{...buy(3,10),kind:"ESTORNO"}];
 const book={currentMonth:month,entries,archivedData:{}};
 const before=JSON.stringify(book);
 const policy=financePolicy({...book,person:"Wesly",accountId:"t",salaryPerson:"Wesly",summaries:{},paidExpenses:{}},month);
 assert.equal(policy.personalInvoice,35);assert.equal(policy.familyInvoice,35);
 assert.equal(sum(bill(book,month)),3500);
 const msg=individualInvoiceMessage(entries,{},month,month,"Wesly");
 assert.equal(msg.total,35);assert.equal(msg.rows.length,2);assert.match(msg.message,/Estorno/);
 assert.match(invoicePosterData("Wesly",month,msg.rows).total,/35,00/);
 assert.equal(financialPeriod([...entries,buy(4,-5)],{},month,month,"Wesly").card,30);
 assert.equal(JSON.stringify(book),before);
});
test("Only installments before the stop month remain due",()=>{
 const row={...buy(1,45),purchaseName:"Loja - Parcela 1/10",stopBefore:"Março 2027"};
 const book={entries:[row],archivedData:{},currentMonth:"Janeiro 2027"};
 assert.equal(remainingParts(row,book.currentMonth),1);
 const feb=bill(book,"Fevereiro 2027");assert.equal(feb.length,1);
 assert.equal(remainingParts(feb[0],"Fevereiro 2027"),0);
 assert.equal(bill(book,"Março 2027").length,0);
 assert.equal(remainingParts({...row,stopBefore:undefined},book.currentMonth),9);
});
test("One-off charge does not hide a subscription with the same name",()=>{
 const jan="Janeiro 2027",feb="Fevereiro 2027";
 const monthly={...buy(1,45),purchaseName:"Clube",repeatMode:"monthly" as const};
 const single={...monthly,id:2,value:20,repeatMode:"once" as const};
 assert.notEqual(cycleKey(monthly,feb),cycleKey(single,feb));
 const book={entries:[monthly],archivedData:{[feb]:[single]},currentMonth:jan};
 assert.equal(sum(bill(book,feb)),6500);assert.equal(sum(bill(book,"Março 2027")),4500);
 for(const change of [{status:"cancelado"},{kind:"estorno"}]){
   assert.equal(bill({...book,entries:[{...monthly,...change}],archivedData:{}},feb).length,0);
 }
});
test("Import keeps Total Express, skips totals, and export protects literal names",()=>{
 const data=readLines(["Descrição;Valor","Total Express;33,00","Total da fatura;33,00","Total;33,00"],false);
 assert.deepEqual(data.out,[{title:"Total Express",cost:3300}]);
 for(const v of ["+Loja","=Loja","@Loja","-Loja"])assert.equal(csvName(v),"'"+v);
 assert.equal(csvName("Loja"),"Loja");
});
test("Expense input and central amounts use the same decimal and thousands separators",()=>{
 for(const [s,c] of [["1.000",100000],["R$ 1.000,50",100050],["45.10",4510],["45,10",4510]] as const){
  assert.equal(amount(s),c);assert.equal(Math.round(parseMoney(s)*100),c);
 }
 for(const s of ["0.001","1,234","1.1234"]){assert.ok(Number.isNaN(amount(s)));assert.ok(Number.isNaN(parseMoney(s)))}
});

test("Visão financeira: December bills and the selected January invoice appear once for Wesly",()=>{
 const dec="Dezembro 2026",jan="Janeiro 2027";
 const bills=[595,100,85,85,28].map((v,i)=>buy(i,v,"Wesly","DESPESAS SIMPLES",["CASA","PAI","ACADEMIA","INTERNET","ÁGUA"][i]));
 const charges=[123.62,12.95,83.33,71,174.90,150].map((v,i)=>buy(10+i,v));
 const input={accountId:"test",person:"Wesly",salaryPerson:"Wesly",currentMonth:dec,entries:[...bills,buy(9,33)],archivedData:{[jan]:[...charges,buy(16,42,"Pai")]},summaries:{},paidExpenses:{},balanceInvoiceMonth:jan};
 const before=JSON.stringify(input);
 const view=financialInsights(financePolicy(input,dec));
 assert.equal(view.invoiceMonth,jan);
 assert.equal(view.rows.length,11);
 assert.equal(view.rows.filter(x=>x.billed).length,6);
 assert.equal(view.groups.find(x=>x.name==="FATURA")?.value,615.80);
 assert.equal(view.chartTotal,1508.80);
 assert.equal(financialInsights(financePolicy({...input,person:"Pai"},dec)).chartTotal,42);
 assert.equal(financialInsights(financePolicy({...input,balanceInvoiceMonth:undefined},dec)).chartTotal,926);
 assert.equal(financialInsights(financePolicy({...input,balanceInvoiceMonth:"Fevereiro 2027"},dec)).chartTotal,893);
 assert.equal(JSON.stringify(input),before);
});

test("Visão financeira: small net invoice stays visible with many categories and credits",()=>{
 const month="Janeiro 2027";
 const simple=Array.from({length:8},(_,i)=>buy(i,10,"Wesly","CONTA SIMPLES","Conta "+i));
 const card=buy(10,6,"Wesly","Cartão","Futura");
 const input={accountId:"test",person:"Wesly",salaryPerson:"Wesly",currentMonth:month,entries:[...simple,card,card,{...buy(11,5),kind:"ESTORNO"},{...buy(12,15),status:"CANCELADO"}],archivedData:{},summaries:{},paidExpenses:{},balanceInvoiceMonth:month};
 const view=financialInsights(financePolicy(input,month));
 assert.equal(view.groups.length,6);
 assert.equal(view.groups.find(x=>x.name==="FATURA")?.value,1);
 assert.equal(view.chartTotal,81);
 assert.equal(view.rows.length,10);
 assert.equal(view.rows[0].entry.value,-5);
});
