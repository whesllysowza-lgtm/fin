import test from "node:test";
import assert from "node:assert/strict";
import {createProtectedFinanceStore,hasEncryptedFinanceData,encryptedPrefix,isSensitiveKey} from "../client/src/lib/protectedFinanceStorage.ts";
import {idleLockDue,idleLockMs} from "../client/src/lib/idleLock.ts";
class Memory{
 data=new Map<string,string>();fail=false;
 get length(){return this.data.size;}
 key(i:number){return Array.from(this.data.keys())[i]??null;}
 getItem(k:string){return this.data.get(k)??null;}
 setItem(k:string,v:string){if(this.fail)throw new Error("quota");this.data.set(k,v);}
 removeItem(k:string){this.data.delete(k);}
}
const key=()=>crypto.getRandomValues(new Uint8Array(32));
const draft="finance-state-draft:account-a",backup="finance-json-backups:account-a";
const snapshot=JSON.stringify({currentMonth:"Novembro 2026",entries:[{id:1,value:93.02}],archivedData:{"Dezembro 2026":[]}});
test("migrate exact financial data and legacy records, preserve unrelated preferences",()=>{
 const raw=new Memory(),k=key();raw.setItem(draft,snapshot);raw.setItem(backup,JSON.stringify([snapshot]));raw.setItem("wesly-current-entries","[]");raw.setItem("finance-theme-mode","dark");
 const p=createProtectedFinanceStore(raw,k);assert.equal(p.migrate(),3);assert.equal(p.store.getItem(draft),snapshot);assert.equal(p.store.getItem(backup),JSON.stringify([snapshot]));assert.equal(raw.getItem("finance-theme-mode"),"dark");assert.ok(raw.getItem(draft)?.startsWith(encryptedPrefix));assert.ok(!raw.getItem(draft)?.includes("93.02"));assert.ok(hasEncryptedFinanceData(raw));assert.equal(p.migrate(),0);
 const restart=createProtectedFinanceStore(raw,k);assert.equal(restart.migrate(),0);assert.equal(restart.store.getItem(draft),snapshot);
});
test("authenticated encryption rejects altered records and swapped account keys",()=>{
 const raw=new Memory(),k=key();const p=createProtectedFinanceStore(raw,k);p.store.setItem(draft,snapshot);const cipher=raw.getItem(draft)!;
 raw.setItem("finance-state-draft:account-b",cipher);assert.throws(()=>p.store.getItem("finance-state-draft:account-b"));raw.removeItem("finance-state-draft:account-b");
 const other=createProtectedFinanceStore(raw,key());assert.throws(()=>other.migrate());assert.equal(raw.getItem(draft),cipher);
 const wrong=cipher.slice(0,encryptedPrefix.length)+(cipher[encryptedPrefix.length]==="A"?"B":"A")+cipher.slice(encryptedPrefix.length+1);raw.setItem(draft,wrong);assert.throws(()=>p.store.getItem(draft));assert.throws(()=>p.store.setItem(draft,"{}"));assert.equal(raw.getItem(draft),wrong);
});
test("repeated writes use distinct ciphertext, exact unicode and empty values",()=>{
 const raw=new Memory(),p=createProtectedFinanceStore(raw,key());const value="João — R$ 93,02 💰";
 p.store.setItem(draft,value);const first=raw.getItem(draft);p.store.setItem(draft,value);assert.notEqual(raw.getItem(draft),first);assert.equal(p.store.getItem(draft),value);p.store.setItem(draft,"");assert.equal(p.store.getItem(draft),"");p.store.removeItem(draft);assert.equal(p.store.getItem(draft),null);
});
test("quota failure does not remove original or replace an encrypted draft",()=>{
 const raw=new Memory(),p=createProtectedFinanceStore(raw,key());raw.setItem(draft,snapshot);raw.fail=true;assert.throws(()=>p.migrate());assert.equal(raw.getItem(draft),snapshot);raw.fail=false;p.migrate();const encrypted=raw.getItem(draft);raw.fail=true;assert.throws(()=>p.store.setItem(draft,"{}"));assert.equal(raw.getItem(draft),encrypted);assert.equal(p.store.getItem(draft),snapshot);
});
test("migration preflight detects invalid encrypted key without altering plaintext",()=>{
 const raw=new Memory(),p=createProtectedFinanceStore(raw,key());raw.setItem(backup,snapshot);raw.setItem(draft,encryptedPrefix+"bad");assert.throws(()=>p.migrate());assert.equal(raw.getItem(backup),snapshot);
});
test("sensitive paths cover current drafts, checkpoints and historical copies",()=>{
 for(const k of [draft,backup,"finance-offline-cache:u","finance-offline-base:u","finance-json-backup-resolved:u","finance-state-draft-saved-at:u","finance-month-checkpoint:u:Novembro 2026","finance-edit-checkpoint:u","wesly-monthly-summaries"])assert.ok(isSensitiveKey(k),k);
 assert.equal(isSensitiveKey("finance-theme-mode"),false);
});
test("optional lock activates at five minutes and handles backward clock change",()=>{
 assert.equal(idleLockDue(false,0,idleLockMs+1),false);assert.equal(idleLockDue(true,100,100+idleLockMs-1),false);assert.equal(idleLockDue(true,100,100+idleLockMs),true);assert.equal(idleLockDue(true,100,99),true);
});
