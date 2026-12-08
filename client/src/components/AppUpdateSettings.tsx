import {registerPlugin} from "@capacitor/core";
import {useState,useEffect} from "react";
import {RefreshCw,Download} from "lucide-react";
type Update={installed:string;available:boolean;version?:string};
const updater=registerPlugin<{check():Promise<Update>;install():Promise<{permissionRequired?:boolean}>}>("FinanceUpdate");
export default function AppUpdateSettings(){
 const [info,setInfo]=useState<Update|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 async function check(){setBusy(true);setNotice("");try{const r=await updater.check();setInfo(r);setNotice(r.available?"Nova versão disponível.":"Nenhuma atualização de distribuição disponível.");}catch(e){setNotice(e instanceof Error?e.message:"Falha na consulta.");}finally{setBusy(false);}}
 useEffect(()=>{void check()},[]);
 async function install(){setBusy(true);setNotice("");try{const r=await updater.install();setNotice(r.permissionRequired?"Autorize a instalação por este aplicativo nas configurações do Android e toque novamente em Atualizar.":"Confirme a atualização na janela do Android.");}catch(e){setNotice(e instanceof Error?e.message:"Não foi possível atualizar.");}finally{setBusy(false);}}
 return <section className="premium-passkey-settings"><RefreshCw size={26}/><h3>Atualização do aplicativo</h3><p>Versão instalada: {info?.installed||"Consultando..."}</p>{info?.available&&<p>Nova versão: {info.version}</p>}<button className="premium-passkey-button" disabled={busy} onClick={()=>void check()}><RefreshCw size={18}/> Verificar atualizações</button>{info?.available&&<button className="premium-passkey-button" disabled={busy} onClick={()=>void install()}><Download size={18}/> Atualizar aplicativo</button>}<p role="status">{notice}</p><small>A atualização exige a mesma assinatura digital da versão instalada. Seus dados não serão apagados.</small></section>;
}