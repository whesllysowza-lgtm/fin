export const idleLockMs=5*60*1000;
export const idleLockKey=(userId:string)=>"finance-idle-lock:"+userId;
export function idleLockDue(enabled:boolean,lastActivity:number,now:number):boolean{
 return enabled&&Number.isFinite(lastActivity)&&Number.isFinite(now)&&((now>=lastActivity&&now-lastActivity>=idleLockMs)||now<lastActivity);
}
