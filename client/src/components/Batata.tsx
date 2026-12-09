import {createPortal} from "react-dom";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {Bot,Mic,MicOff,Send,Volume2,VolumeX,Square,X,Trash2,Settings2} from "lucide-react";
import {answerFinance,localPlan,greeting,proactiveAlerts,balanceMood,balanceTransition,balanceReaction,dashboardFinance,personalityIntro,socialReply,farewellRequested,type BalanceMood,type FinanceData,type Plan} from "@/lib/batataFinance";
import {askModel,cloudAIConfigured} from "@/lib/batataAI";
import {createVoice,voiceSupported,wakeSupported} from "@/lib/batataVoice";
import {wakeCommand,heardDelay} from "@/lib/batataWake";
type Message={id:number;role:"assistant"|"user";text:string;mode?:string};
type Pref={greet:boolean;mute:boolean;rate:number;volume:number;cloud:boolean;humor:boolean;balanceAlerts:boolean;handsFree:boolean;androidAutomatic:boolean};
const defaults:Pref={greet:true,mute:false,rate:1,volume:1,cloud:false,humor:true,balanceAlerts:true,handsFree:false,androidAutomatic:false};
function loadPrefs(id:string):Pref{try{const p=JSON.parse(localStorage.getItem("batata-settings:"+id)||"{}");return {greet:p.greet!==false,mute:p.mute===true,rate:typeof p.rate==="number"?Math.max(.7,Math.min(1.3,p.rate)):1,volume:typeof p.volume==="number"?Math.max(0,Math.min(1,p.volume)):1,cloud:p.cloud===true,humor:p.humor!==false,balanceAlerts:p.balanceAlerts!==false,handsFree:p.handsFree===true,androidAutomatic:p.androidAutomatic===true};}catch{return defaults;}}
export default function Batata({data,name,checkFreshness,checkClosing}:{data:FinanceData;name:string;checkFreshness:()=>Promise<string>;checkClosing:()=>Promise<string>}){
 const [open,setOpen]=useState(false),[prefs,setPrefs]=useState(()=>loadPrefs(data.accountId)),[showPrefs,setShowPrefs]=useState(false),[draft,setDraft]=useState(""),[messages,setMessages]=useState<Message[]>([]),[status,renderStatus]=useState<"idle"|"listening"|"thinking"|"speaking">("idle"),[notice,setNotice]=useState("");
 const statusRef=useRef<typeof status>("idle");
 const setStatus=(value:typeof status)=>{statusRef.current=value;renderStatus(value);};
 const [autoStage,setAutoStage]=useState<"waiting"|"hearing"|"retry">("waiting");
 const [diagnostic,setDiagnostic]=useState(false),[trace,setTrace]=useState<Record<string,string>>({});
 const traceStep=(stage:string,text:string)=>setTrace(old=>({...old,[stage]:text.slice(0,300)}));
 const voice=useRef(createVoice()),seq=useRef(0),turn=useRef(0),controller=useRef<AbortController|null>(null),lastPlan=useRef<Plan|null>(null),latest=useRef(data),lastSpeech=useRef(""),greeted=useRef(false),previousPerson=useRef(data.person),list=useRef<HTMLDivElement>(null);
 const [armed,setArmed]=useState(false),[wakeBusy,setWakeBusy]=useState(false),[wakeEpoch,setWakeEpoch]=useState(0),[visible,setVisible]=useState(document.visibilityState==="visible");
 const followUntil=useRef(0), wakeErrors=useRef(0), silentCycles=useRef(0);
 const [manualConversation,setManualConversation]=useState(false);
 const manualFailures=useRef(0),handsFreeRequested=useRef(prefs.handsFree),latestPrefs=useRef(prefs);
 const moods=useRef(new Map<string,BalanceMood>()),variant=useRef(0),lockedRef=useRef(false);
 latest.current=data;
 useEffect(()=>{if(!diagnostic||!open||!visible)return;let active=true;let dispose:(()=>void)|undefined;void voice.current.watchDiagnostic(e=>{if(!active)return;const labels:Record<string,string>={"engine-android-local":"Motor Android local","engine-android-service":"Serviço de voz Android","engine-vosk":"Motor Vosk offline","model-loading":"Carregando modelo","listening":"Microfone ativo","partial":"Transcrição parcial","recognized":"Transcrição final","audio-start":"Áudio iniciado","audio-end":"Áudio finalizado","audio-error":"Erro de áudio"};traceStep(labels[e.stage]||e.stage,e.text||"OK");}).then(fn=>{if(active)dispose=fn;else fn();}).catch(e=>{if(active)traceStep("Falha",String(e));});return()=>{active=false;dispose?.();};},[diagnostic,open,visible]);
 const stop=()=>{seq.current++;controller.current?.abort();controller.current=null;voice.current.stop();followUntil.current=0;setStatus("idle");setWakeEpoch(n=>n+1);};
 const append=(role:Message["role"],text:string,mode?:string)=>setMessages(v=>[...v.slice(-78),{id:++turn.current,role,text,mode}]);
 function save(next:Pref){handsFreeRequested.current=next.handsFree;latestPrefs.current=next;setPrefs(next);try{localStorage.setItem("batata-settings:"+data.accountId,JSON.stringify(next));}catch{}if(next.mute&&!prefs.mute&&statusRef.current==="speaking")stop();}
 async function say(text:string,token:number,settings=latestPrefs.current){
  lastSpeech.current=text;if(token!==seq.current||lockedRef.current||document.visibilityState!=="visible")return;if(settings.mute||settings.volume===0){if(diagnostic)traceStep("Reprodução","Som silenciado ou volume zero");setStatus("idle");return;}if(diagnostic)traceStep("Reprodução","Solicitando síntese de voz");
  setStatus("speaking");
  try{await voice.current.speak(text,settings.rate,settings.volume);if(token===seq.current&&diagnostic)traceStep("Reprodução","Síntese concluída");}catch(e){if(token===seq.current){const error=e instanceof Error?e.message:"Voz indisponível.";setNotice(error);if(diagnostic)traceStep("Reprodução",error);}}
  finally{if(token===seq.current)setStatus("idle");}
 }
 useEffect(()=>{
  if(greeted.current||!visible||lockedRef.current)return;greeted.current=true;
  const text=greeting(name,new Date().getHours(),Math.floor(Math.random()*3));append("assistant",text);
  if(prefs.greet&&!prefs.mute&&document.visibilityState==="visible"&&!lockedRef.current){const token=++seq.current;void say(text,token);}
 },[visible]);
 useEffect(()=>{const hidden=()=>{const shown=document.visibilityState==="visible";setVisible(shown);if(!shown){setManualConversation(false);setDiagnostic(false);setTrace({});stop();}};const locked=()=>{lockedRef.current=true;setManualConversation(false);setArmed(false);setDiagnostic(false);setTrace({});stop();};const unlocked=()=>{lockedRef.current=false;const p=loadPrefs(latest.current.accountId);if(p.handsFree&&wakeSupported())void voice.current.prepareWake(false).then(()=>{if(!lockedRef.current&&handsFreeRequested.current){wakeErrors.current=0;setArmed(true);setWakeEpoch(n=>n+1);}}).catch(()=>setNotice("Confira a permissão do microfone."));setWakeEpoch(n=>n+1);};document.addEventListener("visibilitychange",hidden);window.addEventListener("finance-idle-locked",locked);window.addEventListener("finance-idle-unlocked",unlocked);return()=>{seq.current++;controller.current?.abort();voice.current.stop();document.removeEventListener("visibilitychange",hidden);window.removeEventListener("finance-idle-locked",locked);window.removeEventListener("finance-idle-unlocked",unlocked);};},[]);
 useEffect(()=>{if(previousPerson.current===data.person)return;previousPerson.current=data.person;setManualConversation(false);setDiagnostic(false);setTrace({});lastPlan.current=null;stop();setMessages([]);setDraft("");lastSpeech.current="";},[data.person]);
 useEffect(()=>{list.current?.scrollTo({top:list.current.scrollHeight,behavior:"smooth"});},[messages,status]);
 // Alerts are produced only by the actual form validation or integrity checker.
 useEffect(()=>{
  const receive=(event:Event)=>{
   const detail=(event as CustomEvent<{accountId:string;text:string}>).detail;
   if(lockedRef.current||!detail||detail.accountId!==data.accountId||typeof detail.text!=="string"||document.visibilityState!=="visible")return;
   if(statusRef.current!=="idle"||manualConversation){append("assistant",detail.text,"Aviso do sistema");return;}
   stop();const token=++seq.current;
   append("assistant",detail.text,"Aviso do sistema");
   setNotice(detail.text);
   void say(detail.text,token);
  };
  window.addEventListener("finance-batata-alert",receive);
  return()=>window.removeEventListener("finance-batata-alert",receive);
 },[data.accountId,prefs,manualConversation]);

 // Keep financial status separate from the conversational style. Alerts use
 // the salary owner's actual balance, not a selected non-salary profile.
 const mood=balanceMood(data);
 const ownerBalance=mood?dashboardFinance({...data,person:data.salaryPerson},data.currentMonth).balance:0;
 useEffect(()=>{
  if(!visible||manualConversation||lockedRef.current||!mood||status!=="idle"||statusRef.current!=="idle"||Date.now()<followUntil.current)return;
  const key=data.accountId+":"+data.salaryPerson+":"+data.currentMonth;
  const previous=moods.current.get(key);
  const next=balanceTransition(previous,mood);
  moods.current.set(key,mood);
  if(!next||!prefs.balanceAlerts)return;
  const text=balanceReaction(next,ownerBalance,data.currentMonth,name,variant.current++,prefs.humor);
  stop();const token=++seq.current;
  append("assistant",text,"Aviso de saldo");setNotice(text);
  void say(text,token);
 },[mood,ownerBalance,data.accountId,data.salaryPerson,data.currentMonth,name,visible,manualConversation,status,wakeEpoch,prefs]);
 async function ask(input:string){
  const q=input.trim().slice(0,1000);if(!q)return;if(diagnostic)traceStep("Pergunta recebida",q);
  stop();const token=++seq.current;const current=latest.current;
  setDraft("");setNotice("");append("user",q);setStatus("thinking");
  if(farewellRequested(q)){setManualConversation(false);const result=await Promise.race([checkClosing(),new Promise<string>(resolve=>window.setTimeout(()=>resolve("Não consegui confirmar a gravação e a sincronização. Confira o estado dos dados antes de fechar."),8000))]).catch(()=>"Não consegui confirmar a gravação. Não feche antes de conferir.");if(token!==seq.current)return;append("assistant",result,"Verificação de gravação");await say(result,token);if(token===seq.current){followUntil.current=0;setStatus("idle");setWakeEpoch(n=>n+1);}return;}
  const social=socialReply(q,lastSpeech.current,variant.current++);
  if(social){append("assistant",social,"Conversa local");await say(social,token);if(token===seq.current){followUntil.current=Date.now()+20000;setWakeEpoch(n=>n+1);}return;}
  const local=localPlan(q,current.currentMonth,lastPlan.current||undefined,Array.from(new Set([...(current.people||[]),current.person,current.salaryPerson])));
  let plan=local,mode="Análise local";if(diagnostic)traceStep("Interpretação",local.topic+" · "+local.period);
  const ac=new AbortController();controller.current=ac;const wait=prefs.cloud&&cloudAIConfigured?11000:2500;const timeout=window.setTimeout(()=>ac.abort(),wait);
  try{if(local.topic==="unknown"||(prefs.cloud&&cloudAIConfigured&&!local.profile&&!local.profileChoices&&!["readonly","missing","personalInvoice","invoice"].includes(local.topic))){const result=await Promise.race([askModel(q,current.currentMonth,lastPlan.current,prefs.cloud,ac.signal),new Promise<null>(resolve=>window.setTimeout(()=>resolve(null),wait))]);if(result){if(token!==seq.current)return;if(result.plan.topic==="unknown"&&local.topic==="unknown"&&result.reply){append("assistant",result.reply,result.mode);await say(result.reply,token);if(token===seq.current){followUntil.current=Date.now()+20000;setStatus("idle");setWakeEpoch(n=>n+1);}return;}if(result.plan.topic!=="unknown"){plan=result.plan.topic==="personalInvoice"?{topic:"invoice",period:result.plan.period}:result.plan;mode=result.mode;}}}}
  catch{if(token===seq.current)setNotice("IA indisponível. Usei a análise local sem alterar seus dados.");}
  finally{window.clearTimeout(timeout);}
  if(token!==seq.current)return;
  try{
   // The current authenticated screen owns the data. A remote revision check never writes.
   const freshness=await Promise.race([checkFreshness(),new Promise<string>(resolve=>window.setTimeout(()=>resolve("Não foi possível confirmar a revisão online; estes são dados locais."),1000))]);
   if(token!==seq.current||latest.current.accountId!==current.accountId||latest.current.person!==current.person)return;
   const latestData=latest.current;
   lastPlan.current=plan;
   const answer=freshness.startsWith("Há conflito")?"Há conflito de sincronização. Resolva o conflito no painel antes de solicitar valores à Batata.":personalityIntro(plan.topic,variant.current++,prefs.humor)+answerFinance(plan,latestData)+(freshness?" "+freshness:"");
   if(diagnostic)traceStep("Resposta","Gerada com dados da conta");append("assistant",answer,mode);await say(answer,token);
   if(token===seq.current){followUntil.current=Date.now()+20000;setWakeEpoch(n=>n+1);}
  }catch{if(token===seq.current){const answer="Não consegui conferir os dados financeiros. Tente novamente após sincronizar o aplicativo. Nenhum registro foi alterado.";append("assistant",answer);await say(answer,token);}}
  finally{if(token===seq.current){controller.current=null;followUntil.current=Date.now()+20000;setStatus("idle");setWakeEpoch(n=>n+1);}}
 }
 async function mic(automatic=false){
  if(lockedRef.current||document.visibilityState!=="visible"||wakeBusy)return;
  if(statusRef.current==="listening"){if(!automatic){setManualConversation(false);stop();}return;}
  if(!automatic){manualFailures.current=0;setManualConversation(true);}
  stop();const token=++seq.current;setNotice("");setStatus("listening");
  try{
   const heard=(await voice.current.listen()).trim();
   if(token!==seq.current)return;
   if(!heard){manualFailures.current++;setStatus("idle");setNotice("Não entendi. Tentando ouvir novamente.");return;}
   const command=wakeCommand(heard);
   const salutation=socialReply(heard,"",0);
   if(command===""&&!salutation){
    manualFailures.current++;
    const answer="Estou ouvindo. Qual é sua pergunta?";
    append("assistant",answer);
    await say(answer,token);
    return;
   }
   manualFailures.current=0;
   void ask(salutation?heard:command||heard);
  }
  catch(e){if(token===seq.current){manualFailures.current++;const reason=e instanceof Error?e.message:"Não foi possível usar o microfone.";if(/permiss|permita/i.test(reason))setManualConversation(false);setStatus("idle");setNotice(reason);}}
 }
 // A manual microphone tap authorizes a foreground conversation until stopped.
 useEffect(()=>{
  if(!manualConversation||!open||!visible||lockedRef.current||wakeBusy||status!=="idle")return;
  if(manualFailures.current>=3){setManualConversation(false);setNotice("Escuta pausada após três tentativas. Toque no microfone para continuar.");return;}
  const timer=window.setTimeout(()=>{if(statusRef.current==="idle"&&!lockedRef.current&&document.visibilityState==="visible")void mic(true);},manualFailures.current?800:250);
  return()=>window.clearTimeout(timer);
 },[manualConversation,open,visible,armed,wakeBusy,status,wakeEpoch]);
 async function toggleWake(){
  setManualConversation(false);
  if(wakeBusy)return;
  if(armed||prefs.handsFree){setArmed(false);save({...prefs,handsFree:false});stop();setNotice("");return;}
  if(!window.confirm("Ativar chamada por voz? O microfone ficará ativo enquanto este aplicativo estiver aberto. O reconhecimento automático usa Vosk offline por padrão. Você pode escolher o serviço Android nas configurações. Você pode desligá-lo a qualquer momento."))return;
  stop();setWakeBusy(true);setNotice("");
  try{await voice.current.prepareWake();if(lockedRef.current)return;wakeErrors.current=0;silentCycles.current=0;save({...prefs,handsFree:true,mute:false});setArmed(true);setOpen(false);setShowPrefs(false);}
  catch(e){setNotice(e instanceof Error?e.message:"Reconhecimento automático indisponível neste aparelho.");setOpen(true);}
  finally{setWakeBusy(false);}
 }
 // Restore previously authorized hands-free mode on a new authenticated session.
 useEffect(()=>{
  if(!prefs.handsFree||!wakeSupported())return;
  let active=true;
  void voice.current.prepareWake(false).then(()=>{if(active&&!lockedRef.current&&handsFreeRequested.current)setArmed(true);}).catch(()=>{if(active)setNotice("Chamada por voz indisponível. Confira a permissão de microfone nas configurações da Batata.");});
  return()=>{active=false;};
 },[]);
 useEffect(()=>{
  if(!armed||manualConversation||!visible||lockedRef.current||status!=="idle"||statusRef.current!=="idle"||wakeBusy)return;
  let active=true,waiting=false,timer=0;
  const token=seq.current;
  async function cycle(){
   if(!active||token!==seq.current||document.visibilityState!=="visible")return;
   waiting=true;setAutoStage("hearing");
   try{
    const followAtStart=Date.now()<followUntil.current;
    const heard=(await voice.current.listen(true,followAtStart,prefs.androidAutomatic)).trim();waiting=false;
    if(!active||token!==seq.current)return;
    wakeErrors.current=0;
    setAutoStage("waiting");
    if(heard){silentCycles.current=0;setNotice("");}else{silentCycles.current++;}
    const command=wakeCommand(heard);if(diagnostic)traceStep("Ativação",command!==null?"Nome reconhecido":heard?"Sem palavra de ativação":"Sem fala reconhecida");
    const follow=followAtStart;
    if(heard&&(command!==null||follow)){
     followUntil.current=0;setNotice("");
     if(command===""&&socialReply(heard,"",0)){void ask(heard);return;}
     if(command===""){
      const answer="Oi! Estou ouvindo. Qual é sua pergunta?";
      append("assistant",answer);
      setNotice("Batata reconhecida. Aguarde a saudação e fale sua pergunta.");
      await say(answer,token);
      if(token===seq.current){followUntil.current=Date.now()+30000;setWakeEpoch(n=>n+1);}
      return;
     }
     const question=command===null?heard:command;
     if(question){void ask(question);return;}
    }
   }catch(e){
    waiting=false;if(!active||token!==seq.current)return;
    if(diagnostic)traceStep("Falha de escuta",e instanceof Error?e.message:String(e));setAutoStage("retry");const reason=e instanceof Error?e.message:String(e);if(/permiss[aã]o|permita o microfone/i.test(reason)){setArmed(false);setNotice(reason);return;}wakeErrors.current=Math.min(8,wakeErrors.current+1);setNotice("Reconectando o microfone automaticamente… "+reason);
   }
   if(active&&token===seq.current)timer=window.setTimeout(()=>void cycle(),wakeErrors.current?Math.min(12000,1500*wakeErrors.current):Date.now()<followUntil.current?250:heardDelay(silentCycles.current));
  }
  timer=window.setTimeout(()=>void cycle(),Date.now()<followUntil.current?350:900);
  return()=>{active=false;window.clearTimeout(timer);if(waiting&&seq.current===token)voice.current.stop();};
 },[armed,manualConversation,visible,status,wakeBusy,wakeEpoch,prefs.androidAutomatic]);
 function close(){if(manualConversation){setManualConversation(false);stop();}setDiagnostic(false);setTrace({});setShowPrefs(false);setOpen(false);}
 return <>
  <button type="button" className="top-icon batata-launch" aria-label={armed?"Abrir Batata — escuta por voz ativa":"Abrir assistente Batata"} title={status==="speaking"?"Batata está falando":status==="thinking"?"Batata está analisando":armed?(notice||"Batata — escuta ativa"):notice||"Batata"} onClick={()=>{setOpen(true);}}><Bot size={20}/>{(status==="speaking"||status==="thinking")?<i className="batata-dot" aria-hidden="true"/>:armed?<i className="batata-listening-dot" aria-hidden="true"/>:prefs.handsFree?<i className="batata-warning-dot" aria-hidden="true"/>:null}</button>
  {open&&createPortal(<div className="batata-backdrop" onClick={close}><section className="batata-dialog" role="dialog" aria-modal="true" aria-label="Batata, assistente financeira" onClick={e=>e.stopPropagation()}>
   <header className="batata-header"><div className="batata-avatar"><Bot size={26}/></div><div><h2>Batata</h2><small>Assistente financeira</small></div><button type="button" aria-label="Configurações da Batata" onClick={()=>setShowPrefs(v=>!v)}><Settings2 size={19}/></button><button type="button" aria-label="Fechar" onClick={close}><X size={22}/></button></header>
   <div className="batata-scope">{data.person||"Selecione um perfil"} · {data.currentMonth}</div>
   {proactiveAlerts(data).length>0&&<details className="batata-alerts"><summary>Alertas financeiros ({proactiveAlerts(data).length})</summary>{proactiveAlerts(data).map((a,i)=><p key={i}>{a}</p>)}</details>}
   {showPrefs&&<div className="batata-prefs">{wakeSupported()&&<button type="button" aria-pressed={armed} disabled={wakeBusy} onClick={()=>void toggleWake()}>{armed?<Mic size={17}/>:<MicOff size={17}/>} {wakeBusy?"Ativando…":armed||prefs.handsFree?"Desativar chamada por voz":"Ativar chamada por voz"}</button>}{wakeSupported()&&<label><input type="checkbox" checked={prefs.androidAutomatic} onChange={e=>{if(!e.target.checked||window.confirm("Usar o mesmo reconhecedor do microfone manual na escuta automática? O serviço de voz do Android poderá enviar áudio para seu provedor, inclusive antes de reconhecer Batata. Use apenas em ambiente privado. O microfone para ao sair ou bloquear o aplicativo. Vosk offline permanece disponível.")){stop();save({...prefs,androidAutomatic:e.target.checked});if(e.target.checked&&prefs.handsFree){wakeErrors.current=0;setArmed(true);}}}}/> Usar reconhecimento Android na escuta automática (recomendado se o microfone manual funciona)</label>}<label><input type="checkbox" checked={prefs.humor} onChange={e=>save({...prefs,humor:e.target.checked})}/> Personalidade divertida</label><label><input type="checkbox" checked={prefs.balanceAlerts} onChange={e=>save({...prefs,balanceAlerts:e.target.checked})}/> Avisos automáticos de saldo</label><label><input type="checkbox" checked={prefs.greet} onChange={e=>save({...prefs,greet:e.target.checked})}/> Saudação automática ao entrar</label><label><input type="checkbox" checked={prefs.mute} onChange={e=>save({...prefs,mute:e.target.checked})}/> Silenciar respostas</label><label>Velocidade da voz <input type="range" min=".7" max="1.3" step=".1" value={prefs.rate} onChange={e=>save({...prefs,rate:Number(e.target.value)})}/></label><label>Volume <input type="range" min="0" max="1" step=".1" value={prefs.volume} onChange={e=>save({...prefs,volume:Number(e.target.value)})}/></label>{cloudAIConfigured&&<label><input type="checkbox" checked={prefs.cloud} onChange={e=>{if(!e.target.checked||window.confirm("A pergunta e o assunto/mês serão enviados ao Gemini. O Google pode usar conteúdo da camada gratuita para melhorar seus produtos. Não fale senhas, valores privados ou dados pessoais. Os lançamentos ficam no aplicativo."))save({...prefs,cloud:e.target.checked});}}/> Usar Gemini gratuito (opcional)</label>}<button type="button" onClick={()=>{setManualConversation(false);stop();setMessages([]);lastPlan.current=null;lastSpeech.current="";setDraft("");}}><Trash2 size={15}/> Apagar conversa</button><small>Histórico mantido somente nesta sessão. A voz depende dos serviços instalados no aparelho.</small></div>}
   {showPrefs&&<details className="batata-alerts"><summary>Diagnóstico de voz</summary><button type="button" onClick={()=>{setTrace({});setDiagnostic(v=>!v);}}>{diagnostic?"Desativar diagnóstico":"Ativar diagnóstico temporário"}</button><small>Mostra a fala reconhecida apenas nesta janela enquanto ativado. O diagnóstico não grava áudio nem envia transcrições.</small>{diagnostic&&<div>{Object.entries(trace).map(([k,value])=><p key={k}><strong>{k}:</strong> {value}</p>)}<p>Motor: {prefs.androidAutomatic?"Android com alternativa Vosk":"Vosk offline"} · {armed?"chamada autorizada":"chamada desativada"} · {status}</p><button type="button" onClick={()=>{stop();const token=++seq.current;setStatus("listening");void voice.current.listen(true,true).then(text=>{if(token!==seq.current)return;traceStep("Teste de transcrição",text||"Nenhuma fala reconhecida");setStatus("idle");}).catch(e=>{if(token===seq.current){traceStep("Teste de transcrição",String(e));setStatus("idle");}});}}>Testar escuta Vosk por 30 segundos</button></div>}</details>}
   <div className="batata-messages" ref={list} aria-live="polite">{messages.length?messages.map(m=><article key={m.id} className={"batata-message "+m.role}><small>{m.role==="user"?"Você":"Batata"}{m.mode?" · "+m.mode:""}</small><p>{m.text}</p></article>):<p>Olá! Pergunte sobre suas finanças. Os valores vêm dos lançamentos da conta aberta.</p>}</div>
   <div className="batata-status" role="status">{status==="listening"?"Microfone ativo — fale agora":status==="thinking"?"Analisando sua pergunta…":status==="speaking"?<><span className="batata-wave"><i/><i/><i/><i/><i/></span> Batata está falando</>:armed?(autoStage==="retry"?"Reconectando microfone…":autoStage==="hearing"?"Ouvindo — diga Batata":"Aguardando escuta"):"Pronta para conversar"}</div>
   {notice&&<small className="batata-notice" role="status">{notice}</small>}
   <div className="batata-suggestions">{["Minha situação financeira","Faturas de cada pessoa","Maiores gastos"].map(q=><button key={q} type="button" onClick={()=>void ask(q)}>{q}</button>)}</div>
   <form className="batata-form" onSubmit={(e:FormEvent)=>{e.preventDefault();void ask(draft);}}><button type="button" disabled={!voiceSupported()} aria-label={manualConversation||status==="listening"?"Parar microfone":"Usar microfone"} aria-pressed={manualConversation||status==="listening"} onClick={()=>{if(manualConversation){setManualConversation(false);stop();}else void mic();}}>{manualConversation||status==="listening"?<MicOff size={21}/>:<Mic size={21}/>}</button><input value={draft} maxLength={1000} onChange={e=>setDraft(e.target.value)} placeholder="Pergunte à Batata…" aria-label="Sua pergunta"/><button type="submit" disabled={!draft.trim()} aria-label="Enviar"><Send size={19}/></button></form>
   {showPrefs&&<footer className="batata-footer"><button type="button" onClick={()=>{setManualConversation(false);setArmed(false);save({...prefs,handsFree:false});stop();}}><Square size={14}/> Interromper</button><button type="button" onClick={()=>save({...prefs,mute:!prefs.mute})}>{prefs.mute?<VolumeX size={17}/>:<Volume2 size={17}/>} {prefs.mute?"Ativar som":"Silenciar"}</button><button type="button" onClick={()=>{stop();void say("Olá! Aqui é a Batata. Se você está me ouvindo, a voz está funcionando.",++seq.current,{...prefs,mute:false,volume:1});}}>Testar voz</button><button type="button" disabled={!lastSpeech.current||prefs.mute} onClick={()=>{stop();void say(lastSpeech.current,++seq.current);}}>Repetir voz</button></footer>}
   {showPrefs&&<small className="batata-privacy">{armed?"Escuta por nome ativa com o app aberto, mesmo sem esta janela. Diga Batata e sua pergunta.":"Escuta por nome desativada. Ative em Configurações da Batata."} O reconhecimento manual e o modo Android automático podem usar o serviço de voz do aparelho. Não guardamos gravações.</small>}
  </section></div>,document.querySelector(".sheet-app.aurora-app")||document.body)}
 </>;
}
