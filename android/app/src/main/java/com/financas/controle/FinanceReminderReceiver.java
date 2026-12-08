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
 static void cancel(Context c){c.getSystemService(AlarmManager.class).cancel(alarm(c));}
 static void schedule(Context c){
  cancel(c);if(!prefs(c).getBoolean("enabled",false))return;
  Calendar now=Calendar.getInstance(), target=(Calendar)now.clone();
  int day=prefs(c).getInt("day",28),hour=prefs(c).getInt("hour",20),minute=prefs(c).getInt("minute",0);
  target.set(Calendar.DAY_OF_MONTH,1);target.set(Calendar.DAY_OF_MONTH,Math.min(day,target.getActualMaximum(Calendar.DAY_OF_MONTH)));target.set(Calendar.HOUR_OF_DAY,hour);target.set(Calendar.MINUTE,minute);target.set(Calendar.SECOND,0);target.set(Calendar.MILLISECOND,0);
  if(!target.after(now)){target.set(Calendar.DAY_OF_MONTH,1);target.add(Calendar.MONTH,1);target.set(Calendar.DAY_OF_MONTH,Math.min(day,target.getActualMaximum(Calendar.DAY_OF_MONTH)));}
  c.getSystemService(AlarmManager.class).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,target.getTimeInMillis(),alarm(c));
 }
 static boolean allowed(Context c){channel(c);return NotificationManagerCompat.from(c).areNotificationsEnabled() && (Build.VERSION.SDK_INT<26||c.getSystemService(NotificationManager.class).getNotificationChannel(CHANNEL).getImportance()!=NotificationManager.IMPORTANCE_NONE);}
 static void show(Context c,boolean test){if(!allowed(c))return;Intent open=new Intent(c,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);PendingIntent pi=PendingIntent.getActivity(c,82,open,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);Notification n=new NotificationCompat.Builder(c,CHANNEL).setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(test?"Finanças Premium — teste":"Lembrete de pagamento").setContentText(test?"As notificações do aplicativo estão funcionando.":"Confira suas contas e pagamentos deste mês.").setAutoCancel(true).setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setContentIntent(pi).build();c.getSystemService(NotificationManager.class).notify(test?83:84,n);}
 @Override public void onReceive(Context c,Intent i){if(ACTION.equals(i.getAction())&&prefs(c).getBoolean("enabled",false))show(c,false);schedule(c);}
}
