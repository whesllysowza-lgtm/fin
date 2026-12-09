package com.financas.controle;

import android.Manifest;
import android.content.Intent;
import android.media.AudioAttributes;
import android.os.*;
import android.speech.*;
import android.speech.tts.*;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import java.util.*;

@CapacitorPlugin(name="FinanceVoice",permissions={@Permission(alias="microphone",strings={Manifest.permission.RECORD_AUDIO})})
public class FinanceVoicePlugin extends Plugin {
 private final Handler main=new Handler(Looper.getMainLooper());
 private SpeechRecognizer recognizer;
 private OfflineBatata offline;
 private boolean diagnostics=false;
 private void voiceProgress(String stage,String text){if(!diagnostics)return;JSObject event=new JSObject();event.put("stage",stage);event.put("text",text.length()>300?text.substring(0,300):text);notifyListeners("voiceDiagnostic",event);}
 @PluginMethod public void diagnostics(PluginCall call){main.post(()->{diagnostics=Boolean.TRUE.equals(call.getBoolean("enabled",false));call.resolve();});}
 private PluginCall listening,speaking,permissionCall,permissionResumeCall,pendingSpeech;
 private TextToSpeech tts;
 private boolean ready=false,failed=false;
 private String utterance="";
 private String partial="";
 private final Runnable timeout=()->{PluginCall c=listening;if(c!=null&&partial.isEmpty()&&!Boolean.TRUE.equals(c.getBoolean("handsFree",false))){finishListenForFallback();startOffline(c);return;}finishListen(partial.isEmpty()?(c!=null&&Boolean.TRUE.equals(c.getBoolean("handsFree",false))?"":null):partial,"Tempo de escuta encerrado.");};
 private final Runnable permissionResumeTimeout=()->{
  PluginCall call=permissionResumeCall;permissionResumeCall=null;
  if(call!=null)call.reject("O microfone não retomou após a permissão. Abra o aplicativo e tente novamente.");
 };
 private final Runnable speechStartTimeout=()->stopSpeech("A voz do Android não iniciou. Confira o mecanismo de síntese em português.");
 private final Runnable speechTimeout=()->stopSpeech("Tempo de reprodução encerrado.");
 @Override public void load(){
  main.post(()->{tts=new TextToSpeech(getContext(),status->main.post(()->{
   if(tts==null)return;
   ready=status==TextToSpeech.SUCCESS;failed=!ready;
   if(ready){
    tts.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
    int lang=tts.setLanguage(new Locale("pt","BR"));ready=lang!=TextToSpeech.LANG_MISSING_DATA&&lang!=TextToSpeech.LANG_NOT_SUPPORTED;failed=!ready;
    if(ready){Set<Voice> voices=tts.getVoices();if(voices!=null){Voice best=null;for(Voice v:voices)if(v.getLocale().getLanguage().equals("pt")&&v.getLocale().getCountry().equals("BR")&&!v.isNetworkConnectionRequired()&&(best==null||v.getQuality()>best.getQuality()))best=v;if(best!=null&&tts.setVoice(best)==TextToSpeech.ERROR)tts.setLanguage(new Locale("pt","BR"));}}
    tts.setOnUtteranceProgressListener(new UtteranceProgressListener(){public void onStart(String id){main.post(()->{if(utterance.equals(id)){main.removeCallbacks(speechStartTimeout);voiceProgress("audio-start","");}});}public void onDone(String id){main.post(()->completeSpeech(id,null));}public void onError(String id){main.post(()->completeSpeech(id,"Falha na voz do Android. Confira a síntese de voz em português."));} public void onError(String id,int code){onError(id);} public void onStop(String id,boolean interrupted){main.post(()->completeSpeech(id,"Reprodução interrompida."));}});
   }
   PluginCall pending=pendingSpeech;pendingSpeech=null;if(pending!=null){if(ready)speakOnMain(pending);else pending.reject("Instale uma voz em português brasileiro no Android.");}
  }));});
 }
 @PluginMethod public void wakePermission(PluginCall call){
  
  if(getPermissionState("microphone")!=PermissionState.GRANTED&&Boolean.TRUE.equals(call.getBoolean("request",true))){requestPermissionForAlias("microphone",call,"wakePermissionResult");return;}wakePermissionResult(call);
 }
 @PermissionCallback private void wakePermissionResult(PluginCall call){JSObject r=new JSObject();r.put("granted",getPermissionState("microphone")==PermissionState.GRANTED);call.resolve(r);}
 @PluginMethod public void listen(PluginCall call){main.post(()->{
  if(Boolean.TRUE.equals(call.getBoolean("handsFree",false))&&getPermissionState("microphone")!=PermissionState.GRANTED){call.reject("Permissão de escuta desativada.");return;}
  if(getPermissionState("microphone")!=PermissionState.GRANTED){if(permissionCall!=null||permissionResumeCall!=null){call.reject("Permissão em andamento.");return;}permissionCall=call;requestPermissionForAlias("microphone",call,"microphoneResult");return;}
  startListening(call);
 });}
 @PermissionCallback private void microphoneResult(PluginCall call){main.post(()->{
  if(permissionCall!=call)return;
  permissionCall=null;
  if(getPermissionState("microphone")!=PermissionState.GRANTED){call.reject("Permita o microfone nas configurações do Android.");return;}
  if(isForeground()){startListening(call);return;}
  permissionResumeCall=call;
  main.postDelayed(permissionResumeTimeout,5000);
 });}
 private boolean isForeground(){
  return getActivity().getLifecycle().getCurrentState().isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED);
 }
 @Override protected void handleOnResume(){main.post(()->{
  PluginCall call=permissionResumeCall;
  if(call==null)return;
  permissionResumeCall=null;
  main.removeCallbacks(permissionResumeTimeout);
  startListening(call);
 });}
 private void startListening(PluginCall call){
  finishListen(null,"Escuta interrompida.");stopSpeech(null);
  if(!isForeground()){call.reject("Abra o aplicativo para usar o microfone.");return;}
  final boolean automatic=Boolean.TRUE.equals(call.getBoolean("handsFree",false));
  final boolean androidAllowed=Boolean.TRUE.equals(call.getBoolean("androidAutomatic",false));
  if(automatic&&!androidAllowed){startOffline(call);return;}
  try{
   boolean handsFree=automatic;
   boolean local=Build.VERSION.SDK_INT>=31&&SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext());
   if(!local&&!SpeechRecognizer.isRecognitionAvailable(getContext())){startOffline(call);return;}
   // The user explicitly opted into Android recognition for automatic mode; use the same engine as manual mode.
   recognizer=local?SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext()):SpeechRecognizer.createSpeechRecognizer(getContext());
   listening=call;partial="";voiceProgress(local?"engine-android-local":"engine-android-service","");
   final SpeechRecognizer activeRecognizer=recognizer;
   recognizer.setRecognitionListener(new RecognitionListener(){
    public void onReadyForSpeech(Bundle b){main.post(()->{if(listening==call&&recognizer==activeRecognizer)voiceProgress("listening","");});} public void onBeginningOfSpeech(){} public void onRmsChanged(float f){} public void onBufferReceived(byte[] b){} public void onEndOfSpeech(){main.post(()->{
     if(listening!=call||recognizer!=activeRecognizer)return;
     main.removeCallbacks(timeout);
     main.postDelayed(timeout,3500);
    });} public void onPartialResults(Bundle b){main.post(()->{if(listening!=call||recognizer!=activeRecognizer)return;ArrayList<String> words=b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);if(words!=null&&!words.isEmpty()&&!words.get(0).trim().isEmpty()){partial=words.get(0);voiceProgress("partial",partial);}});} public void onEvent(int t,Bundle b){}
    public void onError(int e){main.post(()->{if(listening==call&&recognizer==activeRecognizer){if(e!=SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS&&((!automatic&&partial.isEmpty())||(automatic&&e!=SpeechRecognizer.ERROR_NO_MATCH&&e!=SpeechRecognizer.ERROR_SPEECH_TIMEOUT))){finishListenForFallback();startOffline(call);return;}finishListen((e==SpeechRecognizer.ERROR_NO_MATCH||e==SpeechRecognizer.ERROR_SPEECH_TIMEOUT)?(!partial.isEmpty()?partial:handsFree?"":null):null,"Falha no reconhecimento de voz (Android "+e+"). "+(e==SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS?"Permita o microfone.":"Confira o reconhecimento de português no aparelho."));}}); }
    public void onResults(Bundle b){main.post(()->{if(listening!=call||recognizer!=activeRecognizer)return;ArrayList<String> results=b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);String text=results!=null&&!results.isEmpty()?results.get(0):partial.isEmpty()?(automatic?"":null):partial;if((text==null||text.trim().isEmpty())&&!partial.isEmpty())text=partial;if(!automatic&&(text==null||text.trim().isEmpty())){finishListenForFallback();startOffline(call);return;}if(text!=null&&!text.isEmpty())voiceProgress("recognized",text);finishListen(text,"Nenhuma pergunta reconhecida.");});}
   });
   Intent i=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_LANGUAGE,"pt-BR").putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1).putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS,true).putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true);
   main.postDelayed(timeout,25000);recognizer.startListening(i);
  }catch(Exception e){finishListenForFallback();startOffline(call);}
 }
 private void releaseRecognizer(SpeechRecognizer r){
  try{r.cancel();}catch(RuntimeException ignored){}
  try{r.destroy();}catch(RuntimeException ignored){}
 }
 private void finishListenForFallback(){main.removeCallbacks(timeout);listening=null;SpeechRecognizer r=recognizer;recognizer=null;if(r!=null){releaseRecognizer(r);}}
 private void startOffline(PluginCall call){if(offline==null)offline=new OfflineBatata(getContext(),this::voiceProgress);listening=call;voiceProgress("engine-vosk","");offline.listen(!Boolean.TRUE.equals(call.getBoolean("handsFree",false))||Boolean.TRUE.equals(call.getBoolean("follow",false)),(text,error)->{if(listening==call)finishListen(text,error==null?"Nenhuma pergunta reconhecida.":error);});}
 private void finishListen(String text,String error){
  main.removeCallbacks(timeout);PluginCall c=listening;listening=null;if(offline!=null)offline.stop();SpeechRecognizer r=recognizer;recognizer=null;if(r!=null){releaseRecognizer(r);}
  if(c!=null){if(text!=null&&(!text.trim().isEmpty()||Boolean.TRUE.equals(c.getBoolean("handsFree",false)))){JSObject out=new JSObject();out.put("text",text);c.resolve(out);}else c.reject(error);}
 }
 @PluginMethod public void speak(PluginCall call){main.post(()->speakOnMain(call));}
 private void speakOnMain(PluginCall call){
  if(!isForeground()){call.reject("Abra o aplicativo para ouvir a resposta.");return;}
  String text=call.getString("text","");if(text.isEmpty()||text.length()>4000){call.reject("Texto de voz inválido.");return;}
  finishListen(null,"Escuta interrompida.");stopSpeech(null);
  if(!ready||tts==null){if(failed){call.reject("Instale uma voz em português brasileiro no Android.");return;}pendingSpeech=call;main.postDelayed(()->{if(pendingSpeech==call){pendingSpeech=null;call.reject("Voz indisponível. Toque em repetir voz.");}},8000);return;}
  try{
  float rate=call.getFloat("rate",1f),volume=call.getFloat("volume",1f);tts.setSpeechRate(Math.max(.7f,Math.min(1.3f,rate)));
  Bundle options=new Bundle();options.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME,Math.max(0,Math.min(1,volume)));
  utterance=UUID.randomUUID().toString();speaking=call;
  if(tts.speak(text,TextToSpeech.QUEUE_FLUSH,options,utterance)==TextToSpeech.ERROR){completeSpeech(utterance,"Falha ao iniciar voz.");return;}
  main.postDelayed(speechStartTimeout,8000);
  main.postDelayed(speechTimeout,60000);
  }catch(RuntimeException error){
   if(speaking==call)stopSpeech("Falha ao usar a síntese de voz do Android.");
   else call.reject("Falha ao configurar a síntese de voz do Android.");
  }
 }
 private void completeSpeech(String id,String error){if(!utterance.equals(id))return;main.removeCallbacks(speechStartTimeout);main.removeCallbacks(speechTimeout);PluginCall c=speaking;speaking=null;utterance="";if(c!=null){voiceProgress(error==null?"audio-end":"audio-error",error==null?"":error);if(error==null)c.resolve();else c.reject(error);}}
 private void stopSpeech(String error){PluginCall p=pendingSpeech;pendingSpeech=null;if(p!=null){if(error==null)p.resolve();else p.reject(error);}String id=utterance;if(tts!=null){try{tts.stop();}catch(RuntimeException ignored){}}completeSpeech(id,error);}
 private void cancelPermission(){
  PluginCall p=permissionCall,resume=permissionResumeCall;
  permissionCall=null;permissionResumeCall=null;
  main.removeCallbacks(permissionResumeTimeout);
  if(p!=null)p.reject("Solicitação de microfone cancelada.");
  if(resume!=null)resume.reject("Solicitação de microfone cancelada.");
 }
 @PluginMethod public void stop(PluginCall call){main.post(()->{cancelPermission();finishListen(null,"Escuta interrompida.");stopSpeech(null);call.resolve();});}
 @Override protected void handleOnPause(){main.post(()->{diagnostics=false;finishListen(null,"Escuta encerrada ao sair do aplicativo.");stopSpeech(null);});}
 @Override protected void handleOnDestroy(){main.post(()->{cancelPermission();finishListen(null,"Escuta encerrada.");stopSpeech(null);if(offline!=null){offline.destroy();offline=null;}if(tts!=null){tts.shutdown();tts=null;}ready=false;});}
}
