import test from "node:test";
import assert from "node:assert/strict";
import {nextMonthSafe,moveMonth,writeVerified,readDraft,invoiceEntriesForMonth,recordedMonthGroups} from "../client/src/lib/financeSafety.ts";
const entry=(id:number,value:number)=>({id,value});
const december={currentMonth:"Dezembro 2026",entries:[entry(1,150)],archivedMonths:["Janeiro 2027","Novembro 2026"],archivedData:{"Janeiro 2027":[entry(2,85)],"Novembro 2026":[entry(3,42)]},summaries:{"Dezembro 2026":{salary:900},"Janeiro 2027":{salary:800}},paidExpenses:{"test":true}};
test("December to January, all twelve calendar transitions",()=>{let m="Janeiro 2026"; for(let i=0;i<12;i++)m=nextMonthSafe(m);assert.equal(m,"Janeiro 2027");assert.equal(nextMonthSafe("Fevereiro 2028"),"Março 2028");assert.throws(()=>nextMonthSafe("invalido"));});
test("preserve already registered future entries, past entries, summaries and flags",()=>{const jan=moveMonth(december,nextMonthSafe(december.currentMonth));assert.deepEqual(jan.entries,[entry(2,85)]);assert.deepEqual(jan.archivedData["Dezembro 2026"],[entry(1,150)]);assert.deepEqual(jan.archivedData["Novembro 2026"],[entry(3,42)]);assert.equal(jan.archivedData["Janeiro 2027"],undefined);assert.deepEqual(jan.summaries,december.summaries);assert.deepEqual(jan.paidExpenses,december.paidExpenses);assert.deepEqual(december.entries,[entry(1,150)]);});
test("repeat month switching, edits and empty months",()=>{let state=moveMonth(december,"Janeiro 2027");state.entries.push(entry(4,23));state=moveMonth(state,"Fevereiro 2027");assert.deepEqual(state.entries,[]);state=moveMonth(state,"Janeiro 2027");assert.deepEqual(state.entries,[entry(2,85),entry(4,23)]);state=moveMonth(state,"Dezembro 2026");assert.deepEqual(state.entries,[entry(1,150)]);assert.equal(moveMonth(state,state.currentMonth),state);});
test("recover persisted draft after simulated network failure and restart",()=>{const map=new Map<string,string>();const storage={setItem:(k:string,v:string)=>{map.set(k,v)},getItem:(k:string)=>map.get(k)??null};const next=moveMonth(december,"Janeiro 2027");writeVerified(storage,"draft",next);assert.deepEqual(readDraft(storage,"draft"),next);assert.equal(readDraft(storage,"other-account"),null);map.set("corrupt","{");assert.equal(readDraft(storage,"corrupt"),null);});
test("reject disk quota and silent write failure before closing month",()=>{assert.throws(()=>writeVerified({setItem:()=>{throw Error("quota")},getItem:()=>null},"draft",december));assert.throws(()=>writeVerified({setItem:()=>{},getItem:()=>null},"draft",december));});

test("monthly invoice totals exclude previous and future billing cycles",()=>{const cycles=[{month:"Novembro 2026",entries:[entry(1,582.03)]},{month:"Janeiro 2027",entries:[entry(2,80)]}];assert.equal(invoiceEntriesForMonth(cycles,"Dezembro 2026").reduce((sum,e)=>sum+e.value,0),0);assert.equal(invoiceEntriesForMonth(cycles,"Novembro 2026")[0].value,582.03);assert.deepEqual(invoiceEntriesForMonth(cycles,"Janeiro 2027"),[entry(2,80)]);const legitimate=[...cycles,{month:"Dezembro 2026",entries:[entry(3,24)]}];assert.deepEqual(invoiceEntriesForMonth(legitimate,"Dezembro 2026"),[entry(3,24)]);});

test("late November purchases remain in November when December opens",()=>{
 const purchases=[{id:1,value:71,purchaseDate:"2026-11-26"},{id:2,value:22.02,purchaseDate:"2026-11-26"},{id:3,value:489.01}];
 const state={currentMonth:"Novembro 2026",entries:purchases,archivedMonths:[],archivedData:{} as Record<string,typeof purchases>};
 const dec=moveMonth(state,"Dezembro 2026");
 const groups=recordedMonthGroups(dec.entries,dec.archivedData,dec.currentMonth);
 assert.deepEqual(invoiceEntriesForMonth(groups,"Dezembro 2026"),[]);
 assert.deepEqual(invoiceEntriesForMonth(groups,"Novembro 2026"),purchases);
 const nov=moveMonth(dec,"Novembro 2026");
 assert.deepEqual(nov.entries,purchases);
 assert.deepEqual(invoiceEntriesForMonth(recordedMonthGroups(nov.entries,nov.archivedData,nov.currentMonth),"Dezembro 2026"),[]);
});
