package com.financas.controle;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import org.json.JSONObject;
import org.vosk.Model;
import org.vosk.Recognizer;
import org.vosk.android.RecognitionListener;
import org.vosk.android.SpeechService;
import org.vosk.android.StorageService;
import java.io.IOException;

// All callbacks and state transitions are confined to the main thread.
// No audio files or network requests are created by this engine.
final class OfflineBatata {
 interface Result {void done(String text,String error);}
 interface Progress {void update(String stage,String text);}
 private final Progress progress;
 private final Handler main=new Handler(Looper.getMainLooper());
 private final Context context;
 private Model model;
 private Recognizer recognizer;
 private SpeechService service;
 private int generation=0;
 private boolean destroyed=false;
 private Result pending;
 private boolean loadingModel,pendingFollow;
 private Runnable modelTimeout,recognitionTimeout;
 OfflineBatata(Context context,Progress progress){this.context=context.getApplicationContext();this.progress=progress;}
 void listen(boolean follow,Result result){
  stop();if(destroyed){result.done(null,"Motor offline encerrado.");return;}
  final int token=++generation;pending=result;pendingFollow=follow;
  if(model!=null){start(token,follow);return;}
  progress.update("model-loading","");
  modelTimeout=()->finish(token,null,"Tempo de carregamento do modelo offline excedido.");
  main.postDelayed(modelTimeout,45000);
  if(loadingModel)return;
  loadingModel=true;
  try {
   StorageService.unpack(context,"model-pt","batata-model-pt-v1",loaded->main.post(()->{
    loadingModel=false;
    if(destroyed){loaded.close();return;}
    model=loaded;
    if(pending!=null)start(generation,pendingFollow);
   }),error->main.post(this::modelLoadFailed));
  }catch(RuntimeException|LinkageError e){modelLoadFailed();}
 }
 private void modelLoadFailed(){
  loadingModel=false;
  finish(generation,null,"Não foi possível carregar o modelo offline de português.");
 }
 private void start(int token,boolean follow){
  if(token!=generation||destroyed)return;
  if(modelTimeout!=null){main.removeCallbacks(modelTimeout);modelTimeout=null;}
  try{
   recognizer=new Recognizer(model,16000.0f);
   service=new SpeechService(recognizer,16000.0f);
   boolean started=service.startListening(new RecognitionListener(){
    public void onPartialResult(String json){main.post(()->{if(token!=generation)return;try{String p=new JSONObject(json).optString("partial","");if(!p.isEmpty())progress.update("partial",p);}catch(Exception ignored){}});}
    public void onResult(String json){main.post(()->{
     if(token!=generation)return;
     String text=parse(json);
     if(!text.isEmpty())progress.update("recognized",text);
     if(!text.isEmpty()&&(follow||wakeMatches(text)))finish(token,text,null);
    });}
    public void onFinalResult(String json){main.post(()->{if(token!=generation)return;String text=parse(json);if(!text.isEmpty()&&(follow||wakeMatches(text)))finish(token,text,null);});}
    public void onError(Exception e){main.post(()->finish(token,null,"Falha ao capturar áudio no microfone offline."));}
    public void onTimeout(){main.post(()->finish(token,"",null));}
   });
   if(!started){finish(token,null,"Não foi possível iniciar a escuta offline.");return;}
   progress.update("listening","");
   recognitionTimeout=()->finish(token,"",null);
   main.postDelayed(recognitionTimeout,follow?30000:60000);
  }catch(Exception|LinkageError e){finish(token,null,"Motor offline incompatível ou indisponível neste aparelho.");}
 }
 private static boolean wakeMatches(String text){return text.trim().matches("(?iu)^(?:(?:oi|ei|olá|ola|hey|ok|bom dia|boa tarde|boa noite)[\\s,!.:-]+)*(?:batata|babata|ba tata|ba ta ta)(?:$|[\\s,!.?:;…-][\\s\\S]*)");}
 private static String parse(String json){try{return new JSONObject(json).optString("text","").trim();}catch(Exception e){return "";}}
 private void finish(int token,String text,String error){if(token!=generation)return;Result r=pending;pending=null;stop();if(r!=null)r.done(text,error);}
 void stop(){
  generation++;Result r=pending;pending=null;
  if(modelTimeout!=null){main.removeCallbacks(modelTimeout);modelTimeout=null;}
  if(recognitionTimeout!=null){main.removeCallbacks(recognitionTimeout);recognitionTimeout=null;}
  SpeechService activeService=service;
  service=null;
  if(activeService!=null){
   try{activeService.cancel();}catch(RuntimeException ignored){}
   try{activeService.shutdown();}catch(RuntimeException ignored){}
  }
  if(recognizer!=null){recognizer.close();recognizer=null;}
  if(r!=null)r.done(null,"Escuta interrompida.");
 }
 void destroy(){destroyed=true;stop();if(model!=null){model.close();model=null;}}
}
