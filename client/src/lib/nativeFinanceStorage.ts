import {Capacitor,registerPlugin} from "@capacitor/core";
import {createProtectedFinanceStore,fromBase64,hasEncryptedFinanceData,type FinanceStore} from "./protectedFinanceStorage";
const vault=registerPlugin<{getStorageKey(options:{existingCiphertext:boolean}):Promise<{key:string}>}>("FinanceStorage");
let protectedStore:FinanceStore|null=null;
export async function prepareFinanceStorage(){
 if(!Capacitor.isNativePlatform())return;
 const raw=window.localStorage;
 const result=await vault.getStorageKey({existingCiphertext:hasEncryptedFinanceData(raw)});
 const key=fromBase64(result.key);
 try{const adapter=createProtectedFinanceStore(raw,key);adapter.migrate();protectedStore=adapter.store;}finally{key.fill(0);}
}
function current():FinanceStore{
 if(!Capacitor.isNativePlatform())return window.localStorage;
 if(!protectedStore)throw new Error("Armazenamento financeiro protegido indisponível.");
 return protectedStore;
}
export const financeStorage:FinanceStore={
 getItem(key){return current().getItem(key);},
 setItem(key,value){current().setItem(key,value);},
 removeItem(key){current().removeItem(key);}
};
