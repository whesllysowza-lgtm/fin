import { registerPlugin } from "@capacitor/core";
export const FinanceBiometric = registerPlugin<{
 status():Promise<{available:boolean;userId:string}>;
 authenticate(options:{userId?:string;enroll:boolean;session?:string}):Promise<{session?:string}>;
 save(options:{userId:string;session:string}):Promise<void>;
 disable():Promise<void>;
}>("FinanceBiometric");
let enabledUser="";
export function setVaultUser(user:string){enabledUser=user;}
export const nativeSessionStorage={
 memory:new Map<string,string>(),
 async getItem(key:string){return this.memory.get(key)??null;},
 async setItem(key:string,value:string){
  this.memory.set(key,value);
  if(key.endsWith("-auth-token")&&enabledUser){
   const s=JSON.parse(value);
   if(s.user?.id===enabledUser)await FinanceBiometric.save({userId:enabledUser,session:value});
   else {enabledUser="";await FinanceBiometric.disable();}
  }
 },
 async removeItem(key:string){
  const existed=this.memory.delete(key);
  if(existed&&key.endsWith("-auth-token")){enabledUser="";await FinanceBiometric.disable();}
 }
};
