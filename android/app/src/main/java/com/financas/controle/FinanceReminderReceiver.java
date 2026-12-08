package com.financas.controle;
import android.app.*;
import android.content.*;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.util.Calendar;

public class FinanceReminderReceiver extends BroadcastReceiver {
 static final String CHANNEL="finance_monthly_reminders";
 static final String ACTION="com.financas.controle.MONTHLY_REMINDER";
 static SharedPreferences prefs(Context c){return c.getSharedPreferences("finance_reminders",Context.MODE_PRIVATE);}
 static void channel(Context c){if(Build.VERSION.SDK_INT>=26){NotificationChannel ch=new NotificationChannel(CHANNEL,"Lembretes financeiros",NotificationManager.IMPORTANCE_DEFAULT);ch.setDescription("Avisos mensais para conferir suas contas");ch.enableVibration(true);c.getSystemService(NotificationManager.class).createNotificationChannel(ch);}}
 static PendingIntent alarm(Context c){return PendingIntent.getBroadcast(c,81,new Intent(c,FinanceReminderReceiver.class).setAction(ACTION),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);}
 static PendingIntent cardAlarm(Context c,int kind){return PendingIntent.getBroadcast(c,90+kind,new Intent(c,FinanceReminderReceiver.class).setAction(ACTION+"."+kind),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);}
 static void scheduleAlarm(Context c,long at,PendingIntent pi){AlarmManager am=c.getSystemService(AlarmManager.class);try{if(Build.VERSION.SDK_INT<31||am.canScheduleExactAlarms()){am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,pi);return;}}catch(SecurityException ignored){}am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,pi);}
 static void scheduleCard(Context c,int kind){AlarmManager am=c.getSystemService(AlarmManager.class);PendingIntent pi=cardAlarm(c,kind);am.cancel(pi);int day=prefs(c).getInt(kind==1?"closing":"due",0);if(day<1||day>31)return;Calendar now=Calendar.getInstance(),t=(Calendar)now.clone();t.set(Calendar.DAY_OF_MONTH,1);t.set(Calendar.DAY_OF_MONTH,Math.min(day,t.getActualMaximum(Calendar.DAY_OF_MONTH)));t.set(Calendar.HOUR_OF_DAY,9);t.set(Calendar.MINUTE,0);t.set(Calendar.SECOND,0);t.set(Calendar.MILLISECOND,0);if(!t.after(now)){t.set(Calendar.DAY_OF_MONTH,1);t.add(Calendar.MONTH,1);t.set(Calendar.DAY_OF_MONTH,Math.min(day,t.getActualMaximum(Calendar.DAY_OF_MONTH)));}scheduleAlarm(c,t.getTimeInMillis(),pi);}
 static void cancel(Context c){c.getSystemService(AlarmManager.class).cancel(alarm(c));}
 static void schedule(Context c){
  cancel(c);if(!prefs(c).getBoolean("enabled",false))return;
  Calendar now=Calendar.getInstance(), target=(Calendar)now.clone();
  int day=prefs(c).getInt("day",28),hour=prefs(c).getInt("hour",20),minute=prefs(c).getInt("minute",0);
  target.set(Calendar.DAY_OF_MONTH,1);target.set(Calendar.DAY_OF_MONTH,Math.min(day,target.getActualMaximum(Calendar.DAY_OF_MONTH)));target.set(Calendar.HOUR_OF_DAY,hour);target.set(Calendar.MINUTE,minute);target.set(Calendar.SECOND,0);target.set(Calendar.MILLISECOND,0);
  if(!target.after(now)){target.set(Calendar.DAY_OF_MONTH,1);target.add(Calendar.MONTH,1);target.set(Calendar.DAY_OF_MONTH,Math.min(day,target.getActualMaximum(Calendar.DAY_OF_MONTH)));}
  scheduleAlarm(c,target.getTimeInMillis(),alarm(c));
 }
 static boolean allowed(Context c){channel(c);return NotificationManagerCompat.from(c).areNotificationsEnabled() && (Build.VERSION.SDK_INT<26||c.getSystemService(NotificationManager.class).getNotificationChannel(CHANNEL).getImportance()!=NotificationManager.IMPORTANCE_NONE);}
 static void show(Context c,boolean test){if(!allowed(c))return;Intent open=new Intent(c,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);PendingIntent pi=PendingIntent.getActivity(c,82,open,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);Notification n=new NotificationCompat.Builder(c,CHANNEL).setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(test?"Finanças Premium — teste":"Lembrete de pagamento").setContentText(test?"As notificações do aplicativo estão funcionando.":"Confira suas contas e pagamentos deste mês.").setAutoCancel(true).setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setContentIntent(pi).build();c.getSystemService(NotificationManager.class).notify(test?83:84,n);}
 static void event(Context c,String kind,String title,String body){if(!allowed(c))return;String key="last_"+kind;long now=System.currentTimeMillis();long interval=kind.equals("error")?900000:kind.equals("update")?86400000:0;if(interval>0&&now-prefs(c).getLong(key,0)<interval)return;Intent open=new Intent(c,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);PendingIntent pi=PendingIntent.getActivity(c,85,open,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);Notification n=new NotificationCompat.Builder(c,CHANNEL).setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(title).setContentText(body).setAutoCancel(true).setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setContentIntent(pi).build();c.getSystemService(NotificationManager.class).notify(100+kind.hashCode(),n);prefs(c).edit().putLong(key,now).apply();}
 @Override public void onReceive(Context c,Intent i){String a=i.getAction();if(ACTION.equals(a)&&prefs(c).getBoolean("enabled",false))show(c,false);if((ACTION+".1").equals(a)&&prefs(c).getInt("closing",0)>0)event(c,"closing","Fechamento da fatura","Confira os lançamentos do cartão.");if((ACTION+".2").equals(a)&&prefs(c).getInt("due",0)>0)event(c,"due","Vencimento da fatura","Confira se o pagamento foi realizado.");schedule(c);scheduleCard(c,1);scheduleCard(c,2);}
}
