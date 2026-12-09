import {Capacitor,registerPlugin,type PluginListenerHandle} from "@capacitor/core";
export type VoiceDiagnostic={stage:string;text:string};
const native=registerPlugin<{diagnostics(options:{enabled:boolean}):Promise<void>;addListener(event:"voiceDiagnostic",handler:(event:VoiceDiagnostic)=>void):Promise<PluginListenerHandle>;listen(options?:{handsFree:boolean;follow?:boolean;androidAutomatic?:boolean}):Promise<{text:string}>;wakePermission(options:{request:boolean}):Promise<{granted:boolean}>;speak(options:{text:string;rate:number;volume:number}):Promise<void>;stop():Promise<void>}>("FinanceVoice");
type Recognition={lang:string;continuous:boolean;interimResults:boolean;maxAlternatives:number;onresult:((e:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null;onerror:((e:{error:string})=>void)|null;onend:(()=>void)|null;start():void;abort():void};
function recognitionClass(){const w=window as unknown as {SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};return w.SpeechRecognition||w.webkitSpeechRecognition;}
export function voiceSupported(){return Capacitor.isNativePlatform()||!!recognitionClass();}
export function wakeSupported(){return Capacitor.isNativePlatform();}
export function createVoice(){
 async function prepareWake(request=true){if(!wakeSupported())throw new Error("Escuta automática disponível apenas no APK Android.");const r=await native.wakePermission({request});if(!r.granted)throw new Error("Permita o microfone para chamar a Batata.");}
 let generation=0;
 let nativeStop:Promise<void>=Promise.resolve();
 function afterNativeStop<T>(run:(token:number)=>Promise<T>):Promise<T>{
  const token=generation;
  return nativeStop.then(()=>{
   if(token!==generation)throw new Error("Operação de voz interrompida.");
   return run(token);
  });
 }
 let rec:Recognition|null=null,finishSpeech:(()=>void)|null=null,finishListen:((e:Error)=>void)|null=null;
 function stop(){
  generation++;
  if(Capacitor.isNativePlatform()){nativeStop=nativeStop.then(()=>native.stop()).catch(()=>{});return;}
  const r=rec;rec=null;if(r){try{r.abort();}catch{}}
  finishListen?.(new Error("Escuta interrompida."));finishListen=null;
  if("speechSynthesis" in window)window.speechSynthesis.cancel();finishSpeech?.();finishSpeech=null;
 }
 async function listen(handsFree=false,follow=false,androidAutomatic=false):Promise<string>{
  if(Capacitor.isNativePlatform())return afterNativeStop(async()=>(await native.listen({handsFree,follow,androidAutomatic})).text);
  if(handsFree)throw new Error("Escuta automática indisponível neste navegador.");
  const C=recognitionClass();if(!C)throw new Error("Reconhecimento de voz indisponível neste navegador. Digite sua pergunta.");
  return new Promise((resolve,reject)=>{
   const r=new C();rec=r;r.lang="pt-BR";r.continuous=false;r.interimResults=false;r.maxAlternatives=1;
   let done=false;const timeout=window.setTimeout(()=>{try{r.abort();}catch{}complete(new Error("Tempo de escuta encerrado."));},20000);
   function complete(error?:Error,text?:string){if(done)return;done=true;window.clearTimeout(timeout);if(rec===r)rec=null;finishListen=null;error?reject(error):resolve(text||"");}
   finishListen=e=>complete(e);
   r.onresult=e=>{
    complete(undefined,e.results[0]?.[0]?.transcript||"");
    try{r.abort();}catch{}
   };
   r.onerror=e=>{
    complete(new Error(["not-allowed","service-not-allowed"].includes(e.error)?"Permita o microfone no navegador.":"Não consegui reconhecer a fala. Tente novamente ou digite."));
    try{r.abort();}catch{}
   };
   r.onend=()=>complete(new Error("Nenhuma pergunta reconhecida."));
   try{r.start();}catch{complete(new Error("Não foi possível iniciar o microfone."));}
  });
 }
 async function speak(text:string,rate:number,volume:number):Promise<void>{
  if(Capacitor.isNativePlatform())return afterNativeStop(async token=>{
   let remaining=text.trim();
   while(remaining&&token===generation){
    const boundary=remaining.length<=650?remaining.length:remaining.lastIndexOf(" ",650);
    const end=boundary>0?boundary:650;
    await native.speak({text:remaining.slice(0,end),rate,volume});
    remaining=remaining.slice(end).trimStart();
   }
  });
  if(!("speechSynthesis" in window))throw new Error("Voz indisponível neste navegador.");
  await new Promise<void>((resolve,reject)=>{
   const u=new SpeechSynthesisUtterance(text);u.lang="pt-BR";u.rate=rate;u.volume=volume;
   const voices=window.speechSynthesis.getVoices().filter(v=>v.lang.toLowerCase()==="pt-br");
   u.voice=voices.find(v=>v.localService&&/female|femin|maria|luciana|helena/i.test(v.name))||voices.find(v=>v.localService)||voices[0]||null;
   let done=false;const timer=window.setTimeout(()=>{window.speechSynthesis.cancel();complete(new Error("A reprodução de voz não foi concluída."));},60000);
   function complete(e?:Error){if(done)return;done=true;window.clearTimeout(timer);finishSpeech=null;e?reject(e):resolve();}
   finishSpeech=()=>complete();u.onend=()=>complete();u.onerror=()=>complete(new Error("Não foi possível falar. Use o botão de áudio para tentar novamente."));
   try{window.speechSynthesis.speak(u);}catch{complete(new Error("Não foi possível iniciar a reprodução de voz."));}
  });
 }
 async function watchDiagnostic(handler:(event:VoiceDiagnostic)=>void){if(!Capacitor.isNativePlatform())return ()=>{};const sub=await native.addListener("voiceDiagnostic",handler);try{await native.diagnostics({enabled:true});}catch(e){await sub.remove();throw e;}return ()=>{void native.diagnostics({enabled:false}).catch(()=>{});void sub.remove();};}
 return {listen,speak,stop,prepareWake,watchDiagnostic};
}
