package com.financas.controle;
import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name="FinancePrivacy")
public class FinancePrivacyPlugin extends Plugin {
 private static SharedPreferences prefs(Context c){return c.getSharedPreferences("finance_privacy",Context.MODE_PRIVATE);}
 static boolean isEnabled(Context c){return prefs(c).getBoolean("capture_protected",false);}
 private void reply(PluginCall call){JSObject r=new JSObject();r.put("captureProtected",isEnabled(getContext()));call.resolve(r);}
 @PluginMethod public void status(PluginCall call){reply(call);}
 @PluginMethod public void setCaptureProtection(PluginCall call){
  Boolean enabled=call.getBoolean("enabled");
  if(enabled==null){call.reject("Configuração inválida.");return;}
  getActivity().runOnUiThread(()->{
   if(!prefs(getContext()).edit().putBoolean("capture_protected",enabled).commit()){call.reject("Não foi possível salvar a configuração.");return;}
   ((MainActivity)getActivity()).applyCaptureProtection();
   reply(call);
  });
 }
}
