package com.financas.controle;
import android.app.job.*;
import android.content.*;
import java.util.concurrent.*;

public class FinanceUpdateJob extends JobService {
 private static final int ID=1732;
 private ExecutorService executor;
 private Future<?> task;
 static void schedule(Context c){
  JobScheduler scheduler=c.getSystemService(JobScheduler.class);
  if(scheduler==null||scheduler.getPendingJob(ID)!=null)return;
  try{scheduler.schedule(new JobInfo.Builder(ID,new ComponentName(c,FinanceUpdateJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).setPeriodic(6L*60*60*1000).build());}catch(RuntimeException ignored){}
 }
 @Override public boolean onStartJob(JobParameters params){
  executor=Executors.newSingleThreadExecutor();
  task=executor.submit(()->{boolean retry=false;try{FinanceUpdateCheck.Release r=FinanceUpdateCheck.lookup(getApplicationContext());if(!Thread.currentThread().isInterrupted()&&!r.asset.isEmpty())FinanceUpdateCheck.notifyAvailable(getApplicationContext(),r.code,r.version);}catch(Exception e){retry=true;}finally{if(!Thread.currentThread().isInterrupted())jobFinished(params,retry);executor.shutdown();}});
  return true;
 }
 @Override public boolean onStopJob(JobParameters params){if(task!=null)task.cancel(true);if(executor!=null)executor.shutdownNow();return true;}
}
