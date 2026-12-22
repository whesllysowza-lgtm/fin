package com.financas.controle;
import static org.junit.Assert.*;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.pm.LauncherApps;
import android.content.pm.LauncherActivityInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.os.Process;
import java.util.Locale;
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
     String[] sequence={"Red","Blue","Red","Original","Orange","Gold","Green","Emerald","Teal","Blue","Indigo","Violet","Pink","Ruby"};
     LauncherApps launcher=context.getSystemService(LauncherApps.class);
     for(String tone:sequence){
       LauncherAppearance.select(context,tone);
       List<ResolveInfo> results=pm.queryIntentActivities(query,0);
       assertEquals(tone,1,results.size());
       assertEquals("com.financas.controle.Launcher"+tone,results.get(0).activityInfo.name);
       String resource=tone.equals("Original")?"finance_premium_neutral":"finance_launcher_"+tone.toLowerCase(Locale.ROOT);
       int expected=context.getResources().getIdentifier(resource,"drawable",context.getPackageName());
       assertNotEquals(tone,0,expected);
       assertEquals(tone,expected,results.get(0).getIconResource());
       Bitmap actual=render(results.get(0).loadIcon(pm));
       assertTrue(tone,actual.sameAs(render(context.getDrawable(expected))));
       List<LauncherActivityInfo> activities=launcher.getActivityList(context.getPackageName(),Process.myUserHandle());
       LauncherActivityInfo visible=null;
       for(LauncherActivityInfo item:activities)if(item.getComponentName().equals(LauncherAppearance.component(context,tone)))visible=item;
       assertNotNull(tone,visible);
       assertTint(tone,render(visible.getIcon(0)));
       assertTrue(pm.getActivityInfo(new android.content.ComponentName(context.getPackageName(),"com.financas.controle.MainActivity"),0).enabled);
     }
     assertEquals(PackageManager.PERMISSION_DENIED,pm.checkPermission("android.permission.RECORD_AUDIO",context.getPackageName()));
   }catch(PackageManager.NameNotFoundException e){throw new AssertionError(e);}
   finally{LauncherAppearance.select(context,"Original");}
 }
 private Bitmap render(Drawable drawable){
   assertNotNull(drawable);
   Bitmap bitmap=Bitmap.createBitmap(192,192,Bitmap.Config.ARGB_8888);
   drawable.setBounds(0,0,192,192);
   drawable.draw(new Canvas(bitmap));
   return bitmap;
 }
 private void assertTint(String tone,Bitmap bitmap){
   long red=0,green=0,blue=0;
   for(int y=0;y<bitmap.getHeight();y++)for(int x=0;x<bitmap.getWidth();x++){
     int color=bitmap.getPixel(x,y);
     red+=Color.red(color);green+=Color.green(color);blue+=Color.blue(color);
   }
   if(tone.equals("Original")){assertTrue(Math.abs(red-green)<1000);assertTrue(Math.abs(red-blue)<1000);}
   if(tone.equals("Red")){assertTrue(red>green*1.3);assertTrue(red>blue*1.3);assertTrue(Math.abs(green-blue)<5000);}
   if(tone.equals("Emerald")){assertTrue(green>red*1.25);assertTrue(green>blue*1.15);}
   if(tone.equals("Blue")){assertTrue(blue>red*1.25);assertTrue(blue>green*1.15);}
 }
}
