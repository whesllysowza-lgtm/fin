package com.financas.controle;
import android.graphics.Color;
import android.os.Build;
import androidx.core.view.WindowCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name="FinanceAppearance")
public class FinanceAppearancePlugin extends Plugin {
 @PluginMethod public void setLauncherIcon(PluginCall call){
   // Backward compatibility for a previously cached UI: the launcher brand is now permanent.
   call.resolve();
 }
 @PluginMethod public void setSystemBars(PluginCall call){
   boolean dark=Boolean.TRUE.equals(call.getBoolean("dark",true));
   getActivity().runOnUiThread(()->{
     try{
       int color=dark?Color.rgb(15,25,31):Color.rgb(240,245,246);
       getActivity().getWindow().getDecorView().setBackgroundColor(color);
       getActivity().getWindow().setStatusBarColor(color);
       getActivity().getWindow().setNavigationBarColor(color);
       WindowCompat.getInsetsController(getActivity().getWindow(),getActivity().getWindow().getDecorView()).setAppearanceLightStatusBars(!dark);
       WindowCompat.getInsetsController(getActivity().getWindow(),getActivity().getWindow().getDecorView()).setAppearanceLightNavigationBars(!dark);
       call.resolve();
     }catch(Exception e){call.reject("Não foi possível alterar a aparência do sistema");}
   });
 }
}
