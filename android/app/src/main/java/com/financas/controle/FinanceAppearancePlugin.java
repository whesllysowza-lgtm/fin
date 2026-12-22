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
   String tone=call.getString("tone");
   try{LauncherAppearance.select(getContext(),tone);call.resolve();}
   catch(Exception e){call.reject("Não foi possível alterar o ícone");}
 }
 @PluginMethod public void setSystemBars(PluginCall call){
   boolean dark=Boolean.TRUE.equals(call.getBoolean("dark",true));
   getActivity().runOnUiThread(()->{
     try{
       int color=dark?Color.BLACK:Color.rgb(230,235,236);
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
