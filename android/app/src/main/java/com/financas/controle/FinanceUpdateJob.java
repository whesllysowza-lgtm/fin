package com.financas.controle;
import android.app.job.*;
import android.content.*;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.*;

public class FinanceUpdateJob extends JobService {
 private static final int ID=1732, QUICK_ID=1733;
 private static final long INTERVAL=15L*60*1000;
 private final ExecutorService executor=Executors.newSingleThreadExecutor();
 private final Handler main=new Handler(Looper.getMainLooper());
 private final Map<Integer,Future<?>> tasks=new HashMap<>();
 private final Map<Integer,JobParameters> active=new HashMap<>();
 static void schedule(Context c){
  if(!FinanceUpdateCheck.supportsUpdates(c))return;
  JobScheduler scheduler=c.getSystemService(JobScheduler.class);
  if(scheduler==null)return;
  try{
   JobInfo current=scheduler.getPendingJob(ID);
   // Replace the obsolete six-hour schedule even when it already exists.
   if(current==null||current.getIntervalMillis()!=INTERVAL||!current.isPersisted()){
    int result=scheduler.schedule(new JobInfo.Builder(ID,new ComponentName(c,FinanceUpdateJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).setPeriodic(INTERVAL).build());
    if(result!=JobScheduler.RESULT_SUCCESS)Log.w("FinanceUpdate","Periodic scheduling rejected");
   }
  }catch(RuntimeException e){Log.w("FinanceUpdate","Periodic scheduling failed",e);}
 }
 static void scheduleSoon(Context c){
  if(!FinanceUpdateCheck.supportsUpdates(c))return;
  schedule(c);
  JobScheduler scheduler=c.getSystemService(JobScheduler.class);
  if(scheduler==null)return;
  try{
   if(scheduler.getPendingJob(QUICK_ID)==null){
    int result=scheduler.schedule(new JobInfo.Builder(QUICK_ID,new ComponentName(c,FinanceUpdateJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).setMinimumLatency(10000).setBackoffCriteria(60000,JobInfo.BACKOFF_POLICY_EXPONENTIAL).build());
    if(result!=JobScheduler.RESULT_SUCCESS)Log.w("FinanceUpdate","Immediate scheduling rejected");
   }
  }catch(RuntimeException e){Log.w("FinanceUpdate","Immediate scheduling failed",e);}
 }
 @Override public boolean onStartJob(JobParameters params){
  final int id=params.getJobId();
  active.put(id,params);
  Future<?> previous=tasks.remove(id);if(previous!=null)previous.cancel(true);
  FutureTask<Void> task=new FutureTask<Void>(()->{
   boolean retry=false;
   try{
    if(!FinanceUpdateCheck.allowed(getApplicationContext()))return null;
    FinanceUpdateCheck.Release r=FinanceUpdateCheck.lookup(getApplicationContext());
    if(!Thread.currentThread().isInterrupted()&&!r.asset.isEmpty())FinanceUpdateCheck.notifyAvailable(getApplicationContext(),r.code,r.version);
   }catch(Exception e){retry=true;Log.w("FinanceUpdate","Background lookup failed",e);}
   finally{
    final boolean again=retry;
    if(!Thread.currentThread().isInterrupted())main.post(()->{
     if(active.get(id)==params){active.remove(id);tasks.remove(id);jobFinished(params,again);}
    });
   }
   return null;
  });
  tasks.put(id,task);executor.execute(task);return true;
 }
 @Override public boolean onStopJob(JobParameters params){
  active.remove(params.getJobId());Future<?> task=tasks.remove(params.getJobId());if(task!=null)task.cancel(true);return true;
 }
 @Override public void onDestroy(){for(Future<?> task:tasks.values())task.cancel(true);tasks.clear();active.clear();executor.shutdownNow();main.removeCallbacksAndMessages(null);super.onDestroy();}
}
