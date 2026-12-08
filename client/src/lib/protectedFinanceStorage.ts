import { gcm } from "@noble/ciphers/aes.js";

type Store = Pick<Storage,"getItem"|"setItem"|"removeItem"|"key"|"length">;
export type FinanceStore = Pick<Store,"getItem"|"setItem"|"removeItem">;
export const encryptedPrefix="fpenc:v1:";
const isEnvelope=(value:string)=>value.startsWith("fpenc:");
export function isSensitiveKey(key:string):boolean{
 return /^finance-(?:json-backups|offline-cache|offline-base|json-backup-resolved|state-draft(?:-saved-at)?|month-checkpoint|edit-checkpoint):/.test(key)||key.startsWith("wesly-");
}
const encoder=new TextEncoder(),decoder=new TextDecoder("utf-8",{fatal:true});
function b64(bytes:Uint8Array):string{
 let result="";for(let i=0;i<bytes.length;i+=8192)result+=String.fromCharCode(...Array.from(bytes.subarray(i,i+8192)));
 return btoa(result);
}
export function fromBase64(value:string):Uint8Array{
 const decoded=atob(value);return Uint8Array.from(decoded,c=>c.charCodeAt(0));
}
function keys(store:Store):string[]{
 const result:string[]=[];for(let i=0;i<store.length;i++){const key=store.key(i);if(key!==null&&isSensitiveKey(key))result.push(key);}return result;
}
export function hasEncryptedFinanceData(store:Store):boolean{return keys(store).some(k=>isEnvelope(store.getItem(k)||""));}
export function createProtectedFinanceStore(raw:Store,key:Uint8Array){
 if(key.length!==32)throw new Error("Chave de armazenamento inválida.");
 const secret=new Uint8Array(key);
 const aad=(name:string)=>encoder.encode("financas-premium/local/v1/"+name);
 const open=(name:string,value:string)=>{
  if(!isEnvelope(value))return value;
  if(!value.startsWith(encryptedPrefix))throw new Error("Formato de armazenamento desconhecido.");
  const bytes=fromBase64(value.slice(encryptedPrefix.length));
  if(bytes.length<28)throw new Error("Registro criptografado incompleto.");
  return decoder.decode(gcm(secret,bytes.subarray(0,12),aad(name)).decrypt(bytes.subarray(12)));
 };
 const seal=(name:string,value:string)=>{
  const nonce=crypto.getRandomValues(new Uint8Array(12));
  const encrypted=gcm(secret,nonce,aad(name)).encrypt(encoder.encode(value));
  const combined=new Uint8Array(nonce.length+encrypted.length);
  combined.set(nonce);combined.set(encrypted,nonce.length);
  return encryptedPrefix+b64(combined);
 };
 const store:FinanceStore={
  getItem(name){const value=raw.getItem(name);return value===null||!isSensitiveKey(name)?value:open(name,value);},
  setItem(name,value){
   if(!isSensitiveKey(name)){raw.setItem(name,value);return;}
   // Never overwrite a damaged encrypted value with a blank/default snapshot.
   const old=raw.getItem(name);if(old!==null&&isEnvelope(old))open(name,old);
   const encoded=seal(name,value);
   if(open(name,encoded)!==value)throw new Error("Falha na conferência da criptografia.");
   // Storage.setItem is atomic on failure; no remove-then-write.
   raw.setItem(name,encoded);
   if(store.getItem(name)!==value)throw new Error("Falha ao conferir registro protegido.");
  },
  removeItem(name){raw.removeItem(name);}
 };
 function migrate():number{
  const names=keys(raw);
  // Preflight every existing record before altering any of them.
  for(const name of names){const value=raw.getItem(name);if(value!==null&&isEnvelope(value))open(name,value);}
  let changed=0;
  for(const name of names){
   const value=raw.getItem(name);
   if(value!==null&&!isEnvelope(value)){store.setItem(name,value);changed++;}
  }
  return changed;
 }
 return {store,migrate};
}
