export type SyncStatusInput={online:boolean;conflict:boolean;backupPending:boolean;busy:boolean;pending:boolean;failed:boolean;verifiedAt:number|null;now:number};
export function syncStatus(s:SyncStatusInput):{label:string;tone:"green"|"amber"|"red"|"gray"}{
 if(!s.online)return {label:s.pending||s.backupPending?"Offline · alterações pendentes":"Offline · dados locais",tone:"gray"};
 if(s.conflict)return {label:"Conflito · cópias preservadas",tone:"red"};
 if(s.busy)return {label:s.backupPending?"Conferindo backup mensal…":"Sincronizando…",tone:"amber"};
 if(s.failed)return {label:s.backupPending?"Erro no backup mensal":"Erro na sincronização",tone:"red"};
 if(s.backupPending)return {label:"Backup mensal pendente",tone:"amber"};
 if(s.pending)return {label:"Salvo no aparelho · pendente",tone:"amber"};
 if(s.verifiedAt===null)return {label:"Conectado · não conferido",tone:"amber"};
 const minutes=Math.max(0,Math.floor((s.now-s.verifiedAt)/60000));
 const elapsed=minutes===0?"agora":minutes<60?"há "+minutes+" min":minutes<1440?"há "+Math.floor(minutes/60)+" h":"há "+Math.floor(minutes/1440)+" d";
 return {label:"Conectado · sincronizado "+elapsed,tone:"green"};
}
