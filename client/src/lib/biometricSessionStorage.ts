// No persistent plaintext credentials. A different account never modifies a vault.
export function createBiometricSessionStorage(save:(userId:string,session:string)=>Promise<void>){
 let enabledUser="";
 const memory=new Map<string,string>();
 return {
  setVaultUser(user:string){enabledUser=user;},
  storage:{
   async getItem(key:string){return memory.get(key)??null;},
   async setItem(key:string,value:string){
    if(key.endsWith("-auth-token")&&enabledUser){
     const session=JSON.parse(value);
     const user=enabledUser;
     if(session?.user?.id===user)await save(user,value);
     else enabledUser="";
    }
    memory.set(key,value);
   },
   async removeItem(key:string){
    memory.delete(key);
    if(key.endsWith("-auth-token"))enabledUser="";
   }
  }
 };
}
