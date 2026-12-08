package com.financas.controle;
import android.content.Intent;
import android.content.pm.*;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import android.Manifest;
import android.content.Context;
import org.json.*;
import java.net.*;
import java.io.*;
import java.util.Arrays;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;

@CapacitorPlugin(name="FinanceUpdate",permissions={@Permission(alias="updateNotifications",strings={Manifest.permission.POST_NOTIFICATIONS})})
public class FinanceUpdatePlugin extends Plugin {
 private final ExecutorService worker=Executors.newSingleThreadExecutor();
 private static final String API="https://api.github.com/repos/whesllysowza-lgtm/fin/releases?per_page=50";
 private static final String PREFIX="https://github.com/whesllysowza-lgtm/fin/releases/download/";
 private String asset="",version="";
 private long code=0;
 private PackageInfo installed() throws Exception {return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(),PackageManager.GET_SIGNATURES);}
 private long versionCode(PackageInfo p){return Build.VERSION.SDK_INT>=28?p.getLongVersionCode():p.versionCode;}
 private HttpURLConnection connect(String url) throws Exception {
  URL u=new URL(url);if(!"https".equals(u.getProtocol()))throw new IOException();
  HttpURLConnection c=(HttpURLConnection)u.openConnection();c.setConnectTimeout(15000);c.setReadTimeout(30000);c.setRequestProperty("User-Agent","Financas-Premium-Android");c.setInstanceFollowRedirects(false);return c;
 }
 private void lookup() throws Exception {
  FinanceUpdateCheck.Release found=FinanceUpdateCheck.lookup(getContext());
  code=found.code;asset=found.asset;version=found.version;
 }
 @PluginMethod public void check(PluginCall call){worker.execute(()->{try{lookup();if(!asset.isEmpty())FinanceUpdateCheck.notifyAvailable(getContext(),code,version);JSObject r=new JSObject();r.put("installed",installed().versionName);r.put("available",!asset.isEmpty());r.put("version",version);r.put("notificationsEnabled",FinanceUpdateCheck.allowed(getContext()));call.resolve(r);}catch(Exception e){call.reject("Não foi possível consultar as atualizações.");}});}
 private void permissionResultValue(PluginCall call){boolean granted=FinanceUpdateCheck.allowed(getContext());if(granted)FinanceUpdateJob.scheduleSoon(getContext());JSObject r=new JSObject();r.put("granted",granted);call.resolve(r);}
 @PluginMethod public void notificationPermission(PluginCall call){FinanceUpdateCheck.channel(getContext());if(Build.VERSION.SDK_INT>=33&&getPermissionState("updateNotifications")!=PermissionState.GRANTED){requestPermissionForAlias("updateNotifications",call,"updatePermissionResult");}else permissionResultValue(call);}
 @PermissionCallback private void updatePermissionResult(PluginCall call){permissionResultValue(call);}
 @PluginMethod public void notificationSettings(PluginCall call){try{FinanceUpdateCheck.channel(getContext());Intent intent=new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getContext().getPackageName());if(Build.VERSION.SDK_INT>=26&&androidx.core.app.NotificationManagerCompat.from(getContext()).areNotificationsEnabled()){intent=new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getContext().getPackageName()).putExtra(Settings.EXTRA_CHANNEL_ID,FinanceUpdateCheck.CHANNEL);}getActivity().startActivity(intent);call.resolve();}catch(Exception e){call.reject("Abra as configurações de notificações do aplicativo.");}}
 @PluginMethod public void install(PluginCall call){worker.execute(()->{File apk=null;try{
  lookup();if(asset.isEmpty()){call.reject("Nenhuma atualização disponível.");return;}
  if(Build.VERSION.SDK_INT>=26&&!getContext().getPackageManager().canRequestPackageInstalls()){
   getActivity().runOnUiThread(()->{try{getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+getContext().getPackageName())));JSObject r=new JSObject();r.put("permissionRequired",true);call.resolve(r);}catch(Exception e){call.reject("Não foi possível abrir a permissão de instalação.");}});return;
  }
  File updateDir=new File(getContext().getCacheDir(),"finance-updates");
  if(!updateDir.isDirectory()&&!updateDir.mkdirs())throw new IOException("Update cache unavailable");
  apk=new File(updateDir,"finance-update.apk");
  String url=asset;HttpURLConnection c=null;
  for(int redirects=0;redirects<5;redirects++){c=connect(url);int status=c.getResponseCode();if(status==200)break;if(status<300||status>=400)throw new IOException();String loc=c.getHeaderField("Location");c.disconnect();URL next=new URL(new URL(url),loc);String h=next.getHost();if(!"https".equals(next.getProtocol())||!(h.equals("github.com")||h.equals("release-assets.githubusercontent.com")||h.equals("objects.githubusercontent.com")))throw new IOException();url=next.toString();}
  if(c==null||c.getResponseCode()!=200)throw new IOException();
  try(InputStream in=c.getInputStream();FileOutputStream out=new FileOutputStream(apk)){byte[] b=new byte[32768];long size=0;int n;while((n=in.read(b))!=-1){size+=n;if(size>150000000)throw new IOException();out.write(b,0,n);}}finally{c.disconnect();}
  PackageInfo current=installed(), candidate=getContext().getPackageManager().getPackageArchiveInfo(apk.getAbsolutePath(),PackageManager.GET_SIGNATURES);
  if(candidate==null||!current.packageName.equals(candidate.packageName)||versionCode(candidate)!=code||versionCode(candidate)<=versionCode(current)||current.signatures==null||candidate.signatures==null||!Arrays.equals(current.signatures,candidate.signatures)){apk.delete();call.reject("Atualização recusada: assinatura ou versão incompatível. Não desinstale o aplicativo.");return;}
  Uri uri=FileProvider.getUriForFile(getContext(),getContext().getPackageName()+".fileprovider",apk);
  getActivity().runOnUiThread(()->{try{Intent intent=new Intent(Intent.ACTION_VIEW);intent.setDataAndType(uri,"application/vnd.android.package-archive");intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);getActivity().startActivity(intent);call.resolve();}catch(Exception e){call.reject("Não foi possível abrir o instalador Android.");}});
 }catch(Exception e){if(apk!=null)apk.delete();call.reject("Falha ao baixar ou verificar a atualização.");}});}
}
