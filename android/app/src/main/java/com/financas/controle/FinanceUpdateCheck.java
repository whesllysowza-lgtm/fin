package com.financas.controle;

import android.app.*;
import android.content.*;
import android.content.pm.PackageInfo;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import org.json.*;
import java.net.*;
import java.io.*;

final class FinanceUpdateCheck {
 static final String CHANNEL="finance_app_updates";
 static final String API="https://api.github.com/repos/whesllysowza-lgtm/fin/releases?per_page=50";
 static final String PREFIX="https://github.com/whesllysowza-lgtm/fin/releases/download/";
 static final int NOTIFICATION_ID=1731;
 static final class Release {
  final long code; final String asset,version;
  Release(long code,String asset,String version){this.code=code;this.asset=asset;this.version=version;}
 }
 static long installedCode(Context c)throws Exception{PackageInfo p=c.getPackageManager().getPackageInfo(c.getPackageName(),0);return Build.VERSION.SDK_INT>=28?p.getLongVersionCode():p.versionCode;}
 // The same stable release selector is used by automatic checks and installation.
 static Release select(JSONArray releases,long installed)throws JSONException {
  Release best=new Release(installed,"","");
  for(int i=0;i<releases.length();i++){
   JSONObject r=releases.getJSONObject(i);String tag=r.optString("tag_name");
   if(r.optBoolean("draft")||r.optBoolean("prerelease")||!tag.matches("android-v[0-9]+"))continue;
   long v;try{v=Long.parseLong(tag.substring(9));}catch(NumberFormatException ex){continue;}
   if(v<=best.code)continue;
   JSONArray assets=r.optJSONArray("assets");if(assets==null)continue;
   for(int j=0;j<assets.length();j++){
    JSONObject a=assets.getJSONObject(j);String u=a.optString("browser_download_url");
    if("Financas-Premium.apk".equals(a.optString("name"))&&u.equals(PREFIX+tag+"/Financas-Premium.apk")){best=new Release(v,u,r.optString("name",tag));break;}
   }
  }
  return best;
 }
 static boolean supportsUpdates(Context c){return "com.whesllysowza.financaspremium".equals(c.getPackageName());}
 static Release lookup(Context c)throws Exception{
  if(!supportsUpdates(c))return new Release(installedCode(c),"","");
  HttpURLConnection conn=(HttpURLConnection)new URL(API).openConnection();
  conn.setConnectTimeout(15000);conn.setReadTimeout(30000);conn.setRequestProperty("User-Agent","Financas-Premium-Android");conn.setRequestProperty("Accept","application/vnd.github+json");conn.setUseCaches(false);conn.setInstanceFollowRedirects(false);
  try(InputStream in=conn.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
   byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1){out.write(b,0,n);if(out.size()>4000000)throw new IOException("Resposta muito grande");}
   return select(new JSONArray(out.toString("UTF-8")),installedCode(c));
  }finally{conn.disconnect();}
 }
 static void channel(Context c){if(Build.VERSION.SDK_INT>=26){NotificationChannel ch=new NotificationChannel(CHANNEL,"Atualizações do aplicativo",NotificationManager.IMPORTANCE_DEFAULT);ch.setDescription("Novas versões do Finanças Premium");c.getSystemService(NotificationManager.class).createNotificationChannel(ch);}}
 static boolean allowed(Context c){channel(c);return NotificationManagerCompat.from(c).areNotificationsEnabled()&&(Build.VERSION.SDK_INT<26||c.getSystemService(NotificationManager.class).getNotificationChannel(CHANNEL).getImportance()!=NotificationManager.IMPORTANCE_NONE);}
 static synchronized void notifyAvailable(Context c,long code,String version){
  if(!allowed(c))return;
  android.content.SharedPreferences prefs=c.getSharedPreferences("finance_update_alerts",Context.MODE_PRIVATE);
  if(prefs.getLong("notified_version",0)>=code)return;
  try{
   Intent open=new Intent(c,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
   PendingIntent pi=PendingIntent.getActivity(c,NOTIFICATION_ID,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
   Notification n=new NotificationCompat.Builder(c,CHANNEL).setSmallIcon(android.R.drawable.stat_sys_download_done).setContentTitle("Nova atualização disponível").setContentText(version+" — abra o aplicativo para atualizar.").setAutoCancel(true).setContentIntent(pi).setVisibility(NotificationCompat.VISIBILITY_PRIVATE).build();
   c.getSystemService(NotificationManager.class).notify(NOTIFICATION_ID,n);
   prefs.edit().putLong("notified_version",code).apply();
  }catch(SecurityException ignored){}
 }
}
