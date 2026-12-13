package com.financas.controle;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.util.UUID;
@CapacitorPlugin(name="FinanceShare")
public class FinanceSharePlugin extends Plugin {
 @PluginMethod public void shareImage(PluginCall call){
  String encoded=call.getString("base64","");
  if(encoded.isEmpty()||encoded.length()>16000000){call.reject("Imagem inválida ou muito grande.");return;}
  try{
   byte[] png=Base64.decode(encoded,Base64.DEFAULT);
   if(png.length<8||png[0]!=(byte)137||png[1]!=80||png[2]!=78||png[3]!=71||png[4]!=13||png[5]!=10||png[6]!=26||png[7]!=10){call.reject("Formato PNG inválido.");return;}
   File dir=new File(getContext().getCacheDir(),"finance-shares");
   if(!dir.isDirectory()&&!dir.mkdirs())throw new java.io.IOException("Cache indisponível.");
   File[] old=dir.listFiles();if(old!=null)for(File f:old)if(f.lastModified()<System.currentTimeMillis()-86400000L)f.delete();
   File file=new File(dir,"fatura-"+UUID.randomUUID()+".png");
   try(FileOutputStream out=new FileOutputStream(file)){out.write(png);}
   Uri uri=FileProvider.getUriForFile(getContext(),getContext().getPackageName()+".fileprovider",file);
   Intent send=new Intent(Intent.ACTION_SEND);
   send.setType("image/png");send.putExtra(Intent.EXTRA_STREAM,uri);
   send.setClipData(ClipData.newRawUri("Fatura individual",uri));
   send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
   getActivity().runOnUiThread(()->{try{getActivity().startActivity(Intent.createChooser(send,"Enviar fatura individual"));call.resolve();}catch(Exception e){call.reject("Não foi possível abrir o compartilhamento.");}});
  }catch(Exception e){call.reject("Não foi possível preparar a imagem.");}
 }
}
