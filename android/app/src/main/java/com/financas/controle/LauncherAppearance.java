package com.financas.controle;
import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** A single launcher alias is enabled at a time. The real activity always stays enabled. */
final class LauncherAppearance {
 static final String[] TONES = {"Original","Red","Orange","Gold","Green","Emerald","Teal","Blue","Indigo","Violet","Pink","Ruby"};
 static ComponentName component(Context context,String tone){
   return new ComponentName(context.getPackageName(),"com.financas.controle.Launcher"+tone);
 }
 static boolean enabled(Context context,String tone){
   int state=context.getPackageManager().getComponentEnabledSetting(component(context,tone));
   return state==PackageManager.COMPONENT_ENABLED_STATE_ENABLED ||
        (state==PackageManager.COMPONENT_ENABLED_STATE_DEFAULT && tone.equals("Original"));
 }
 static synchronized void select(Context context,String tone){
   if(!Arrays.asList(TONES).contains(tone))throw new IllegalArgumentException("Unknown icon tone");
   PackageManager pm=context.getPackageManager();
   List<String> changes=new ArrayList<>();
   for(String name:TONES)if(enabled(context,name)!=name.equals(tone))changes.add(name);
   if(changes.isEmpty())return;
   int flags=PackageManager.DONT_KILL_APP;
   if(Build.VERSION.SDK_INT>=33){
     List<PackageManager.ComponentEnabledSetting> settings=new ArrayList<>();
     for(String name:changes)settings.add(new PackageManager.ComponentEnabledSetting(component(context,name),name.equals(tone)?PackageManager.COMPONENT_ENABLED_STATE_ENABLED:PackageManager.COMPONENT_ENABLED_STATE_DISABLED,flags));
     pm.setComponentEnabledSettings(settings);
   }else{
     // Never leave the user with no launchable icon, including on legacy Android.
     if(!enabled(context,tone))pm.setComponentEnabledSetting(component(context,tone),PackageManager.COMPONENT_ENABLED_STATE_ENABLED,flags);
     for(String name:changes)if(!name.equals(tone))pm.setComponentEnabledSetting(component(context,name),PackageManager.COMPONENT_ENABLED_STATE_DISABLED,flags);
   }
 }
 private LauncherAppearance(){}
}
