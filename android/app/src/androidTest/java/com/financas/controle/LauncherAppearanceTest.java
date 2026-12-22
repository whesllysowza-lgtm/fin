package com.financas.controle;
import static org.junit.Assert.*;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.util.List;

@RunWith(AndroidJUnit4.class)
public class LauncherAppearanceTest {
 @Test public void paletteSwitchAlwaysLeavesExactlyOneLauncherAndOriginalActivity(){
   Context context=InstrumentationRegistry.getInstrumentation().getTargetContext();
   PackageManager pm=context.getPackageManager();
   Intent query=new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setPackage(context.getPackageName());
   try{
     for(String tone:LauncherAppearance.TONES){
       LauncherAppearance.select(context,tone);
       List<ResolveInfo> results=pm.queryIntentActivities(query,0);
       assertEquals(tone,1,results.size());
       assertEquals("com.financas.controle.Launcher"+tone,results.get(0).activityInfo.name);
       assertNotNull(results.get(0).loadIcon(pm));
       assertTrue(pm.getActivityInfo(new android.content.ComponentName(context.getPackageName(),"com.financas.controle.MainActivity"),0).enabled);
     }
     assertEquals(PackageManager.PERMISSION_DENIED,pm.checkPermission("android.permission.RECORD_AUDIO",context.getPackageName()));
   }catch(PackageManager.NameNotFoundException e){throw new AssertionError(e);}
   finally{LauncherAppearance.select(context,"Original");}
 }
}
