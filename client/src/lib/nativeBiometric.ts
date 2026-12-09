import { registerPlugin } from "@capacitor/core";
export const FinanceBiometric = registerPlugin<{
 status(options?:{userId?:string}):Promise<{available:boolean;userId:string;accounts:{userId:string;email:string}[]}>;
 authenticate(options:{userId?:string;enroll:boolean;session?:string}):Promise<{session?:string}>;
 save(options:{userId:string;session:string}):Promise<void>;
 disable(options:{userId:string}):Promise<void>;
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
   else {enabledUser="";}
  }
 },
 async removeItem(key:string){
  memory.delete(key);
  // SDK session cleanup may occur on a failed restore; only explicit biometric removal disables a vault.
  if(key.endsWith("-auth-token"))enabledUser="";
 }
};

// Only set after Android Keystore biometric decryption. Never grant server access locally.
let offlineSession: {user:{id:string;email?:string;user_metadata?:Record<string,unknown>};access_token:string;refresh_token:string}|null=null;
export function unlockOffline(session:NonNullable<typeof offlineSession>){offlineSession=session;}
export function clearOfflineSession(){offlineSession=null;enabledUser="";}
export function offlineUser(){return offlineSession?.user??null;}
export async function restoreOnline(auth:{setSession:(tokens:{access_token:string;refresh_token:string})=>Promise<{data:{session:unknown};error:unknown}>}){
 if(!offlineSession)return;
 const session=offlineSession;
 setVaultUser(session.user.id);
 const result=await auth.setSession({access_token:session.access_token,refresh_token:session.refresh_token});
 if(result.error||!result.data.session||(result.data.session as {user?:{id?:string}}).user?.id!==session.user.id){setVaultUser("");throw new Error("Entre com sua senha quando houver conexão; seus registros locais foram preservados.");}
 offlineSession=null;
}
