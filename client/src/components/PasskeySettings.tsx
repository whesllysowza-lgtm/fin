import { Capacitor } from "@capacitor/core";
import {useState,useEffect} from "react";
import {Fingerprint,Trash2} from "lucide-react";
import {supabase} from "@/lib/supabase";
type Passkey={id:string;friendly_name?:string|null;created_at:string};
export default function PasskeySettings(){
const [keys,setKeys]=useState<Passkey[]>([]),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[failed,setFailed]=useState(false);
const native=Capacitor.isNativePlatform();
const supported=!native&&window.isSecureContext&&!!window.PublicKeyCredential;
const load=async()=>{try{const {data,error}=await supabase.auth.passkey.list();if(error){setFailed(true);setNotice(error.code==="passkey_disabled"?"A digital precisa ser habilitada no serviço de autenticação.":"Não foi possível consultar as chaves de acesso.");return;}setFailed(false);setKeys(data||[]);}catch{setFailed(true);setNotice("Não foi possível consultar as chaves de acesso.");}};
useEffect(()=>{if(!native)void load()},[native]);
const register=async()=>{if(busy||!supported)return;setBusy(true);setNotice("");try{const {error}=await supabase.auth.registerPasskey();if(error){setNotice(error.code==="passkey_disabled"?"A digital precisa ser habilitada no serviço de autenticação.":"Não foi possível cadastrar. Confira o navegador e a configuração do domínio.");}else{await load();setNotice("Chave de acesso cadastrada com sucesso.");}}catch{setNotice("Cadastro cancelado ou indisponível.");}finally{setBusy(false);}};
const remove=async(id:string)=>{if(busy||!window.confirm("Remover esta chave de acesso? A senha continuará funcionando."))return;setBusy(true);try{const {error}=await supabase.auth.passkey.delete({passkeyId:id});if(error)setNotice("Não foi possível remover a chave.");else{await load();setNotice("Chave removida.");}}catch{setNotice("Não foi possível remover a chave.");}finally{setBusy(false);}};
if(native)return <section className="premium-passkey-settings"><Fingerprint size={30}/><h3>Acesso Com Digital</h3><p>A biometria nativa ainda não está disponível nesta versão. Use seu e-mail e senha. As chaves de acesso do site permanecem inalteradas.</p></section>;
return <section className="premium-passkey-settings"><Fingerprint size={30}/><h3>Acesso Com Digital</h3><p>Cadastre uma chave de acesso usando a biometria ou o PIN do celular. Sua impressão digital não é enviada ao site. A senha continua disponível.</p><button type="button" className="premium-passkey-button" disabled={busy||!supported} onClick={()=>void register()}><Fingerprint size={19}/> Cadastrar Digital</button>{!supported&&<p>Abra o site em um navegador compatível com WebAuthn.</p>}{keys.map(k=><div className="premium-passkey-row" key={k.id}><span>{k.friendly_name||"Chave de acesso"}</span><button type="button" disabled={busy} aria-label="Remover chave de acesso" onClick={()=>void remove(k.id)}><Trash2 size={16}/></button></div>)}{!failed&&!keys.length&&<small>Nenhuma chave cadastrada.</small>}{notice&&<p role="status">{notice}</p>}</section>
}
