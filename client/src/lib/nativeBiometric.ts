import { registerPlugin } from "@capacitor/core";
export const FinanceBiometric = registerPlugin<{
 status():Promise<{available:boolean;userId:string}>;
 authenticate(options:{userId?:string;enroll:boolean;session?:string}):Promise<{session?:string}>;
 save(options:{userId:string;session:string}):Promise<void>;
 disable():Promise<void>;
}>("FinanceBiometric");
let enabledUser="";
export function setVaultUser(user:string){enabledUser=user;}
const memory=new Map<string,string>();
export const nativeSessionStorage={
 async getItem(key:string){return memory.get(key)??null;},
 async setItem(key:string,value:string){
  memory.set(key,value);
  if(key.endsWith("-auth-token")&&enabledUser){
   const s=JSON.parse(value);
   if(s.user?.id===enabledUser)await FinanceBiometric.save({userId:enabledUser,session:value});
   else {enabledUser="";await FinanceBiometric.disable();}
  }
 },
 async removeItem(key:string){
  memory.delete(key);
  // SDK session cleanup may occur on a failed restore; only explicit account logout disables the vault.
  if(key.endsWith("-auth-token"))enabledUser="";
 }
};
