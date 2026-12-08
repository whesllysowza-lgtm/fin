package com.financas.controle;
import android.Manifest;
import android.app.AlarmManager;
import android.os.PowerManager;
import android.net.Uri;
import android.os.Build;
import android.content.Intent;
import android.provider.Settings;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;

@CapacitorPlugin(name="FinanceReminder",permissions={@Permission(alias="notifications",strings={Manifest.permission.POST_NOTIFICATIONS})})
public class FinanceReminderPlugin extends Plugin {
 private void respond(PluginCall call){JSObject r=new JSObject();r.put("granted",FinanceReminderReceiver.allowed(getContext()));call.resolve(r);}
 @PluginMethod public void permission(PluginCall call){FinanceReminderReceiver.channel(getContext());if(Build.VERSION.SDK_INT>=33&&getPermissionState("notifications")!=PermissionState.GRANTED){requestPermissionForAlias("notifications",call,"permissionResult");}else respond(call);}
 @PermissionCallback private void permissionResult(PluginCall call){respond(call);}
 @PluginMethod public void configure(PluginCall call){int day=call.getInt("day",28),hour=call.getInt("hour",20),minute=call.getInt("minute",0);boolean enabled=Boolean.TRUE.equals(call.getBoolean("enabled",false));if(day<1||day>31||hour<0||hour>23||minute<0||minute>59){call.reject("Horário inválido");return;}FinanceReminderReceiver.prefs(getContext()).edit().putBoolean("enabled",enabled).putInt("day",day).putInt("hour",hour).putInt("minute",minute).apply();FinanceReminderReceiver.channel(getContext());FinanceReminderReceiver.schedule(getContext());respond(call);}
 @PluginMethod public void event(PluginCall call){String kind=call.getString("kind","");String title="",body="";switch(kind){case "register":title="Registro salvo";body="Lançamento guardado no aparelho.";break;case "error":title="Atenção à sincronização";body="Confira as alterações pendentes no aplicativo.";break;case "update":title="Atualização disponível";body="Abra Configurações e Atualização.";break;default:call.reject("Evento inválido");return;}FinanceReminderReceiver.event(getContext(),kind,title,body);call.resolve();}
 @PluginMethod public void card(PluginCall call){int closing=call.getInt("closing",0),due=call.getInt("due",0);if(closing<0||closing>31||due<0||due>31){call.reject("Dia inválido");return;}FinanceReminderReceiver.prefs(getContext()).edit().putInt("closing",closing).putInt("due",due).apply();FinanceReminderReceiver.scheduleCard(getContext(),1);FinanceReminderReceiver.scheduleCard(getContext(),2);respond(call);}
 @PluginMethod public void reliability(PluginCall call){JSObject r=new JSObject();r.put("exact",Build.VERSION.SDK_INT<31||getContext().getSystemService(AlarmManager.class).canScheduleExactAlarms());r.put("unrestricted",getContext().getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getContext().getPackageName()));r.put("granted",FinanceReminderReceiver.allowed(getContext()));FinanceReminderReceiver.schedule(getContext());FinanceReminderReceiver.scheduleCard(getContext(),1);FinanceReminderReceiver.scheduleCard(getContext(),2);call.resolve(r);}
 @PluginMethod public void exactSettings(PluginCall call){try{if(Build.VERSION.SDK_INT>=31)getActivity().startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getContext().getPackageName())));call.resolve();}catch(Exception e){call.reject("Abra Alarmes e lembretes nas configurações do Android.");}}
 @PluginMethod public void batterySettings(PluginCall call){try{getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getContext().getPackageName())));call.resolve();}catch(Exception e){call.reject("Abra as informações do aplicativo.");}}
 @PluginMethod public void test(PluginCall call){if(!FinanceReminderReceiver.allowed(getContext())){call.reject("Permita notificações nas configurações do Android.");return;}FinanceReminderReceiver.show(getContext(),true);call.resolve();}
 @PluginMethod public void settings(PluginCall call){Intent i=new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getContext().getPackageName());getActivity().startActivity(i);call.resolve();}
}
