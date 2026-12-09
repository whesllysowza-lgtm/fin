import { registerPlugin } from "@capacitor/core";
import { createBiometricSessionStorage } from "./biometricSessionStorage";
export const FinanceBiometric = registerPlugin<{
 status(options?:{userId?:string}):Promise<{available:boolean;userId:string;accounts:{userId:string;email:string}[]}>;
 authenticate(options:{userId?:string;enroll:boolean;session?:string}):Promise<{session?:string}>;
 save(options:{userId:string;session:string}):Promise<void>;
 disable(options:{userId:string}):Promise<void>;
 lock():Promise<void>;
}>("FinanceBiometric");
const vaultStorage=createBiometricSessionStorage((userId,session)=>FinanceBiometric.save({userId,session}));
export const setVaultUser=vaultStorage.setVaultUser;
export const nativeSessionStorage=vaultStorage.storage;

// Only set after Android Keystore biometric decryption. Never grant server access locally.
let offlineSession: {user:{id:string;email?:string;user_metadata?:Record<string,unknown>};access_token:string;refresh_token:string}|null=null;
export function unlockOffline(session:NonNullable<typeof offlineSession>){offlineSession=session;}
export function clearOfflineSession(){offlineSession=null;setVaultUser("");}
export function offlineUser(){return offlineSession?.user??null;}
export async function restoreOnline(auth:{setSession:(tokens:{access_token:string;refresh_token:string})=>Promise<{data:{session:unknown};error:unknown}>}){
 if(!offlineSession)return;
 const session=offlineSession;
 setVaultUser(session.user.id);
 const result=await auth.setSession({access_token:session.access_token,refresh_token:session.refresh_token});
 if(result.error||!result.data.session||(result.data.session as {user?:{id?:string}}).user?.id!==session.user.id){setVaultUser("");throw new Error("Entre com sua senha quando houver conexão; seus registros locais foram preservados.");}
 offlineSession=null;
}
