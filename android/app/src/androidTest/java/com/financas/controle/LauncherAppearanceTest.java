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
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.util.List;

@RunWith(AndroidJUnit4.class)
public class LauncherAppearanceTest {
 @Test public void legacyAliasesAlwaysLoadTheSameOriginalPurpleIcon(){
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
       int expected=R.drawable.finance_premium_logo;
       assertNotEquals(tone,0,expected);
       assertEquals(tone,expected,results.get(0).getIconResource());
       Bitmap actual=render(results.get(0).loadIcon(pm));
       assertTrue(tone,actual.sameAs(render(context.getDrawable(expected))));
       List<LauncherActivityInfo> activities=launcher.getActivityList(context.getPackageName(),Process.myUserHandle());
       LauncherActivityInfo visible=null;
       for(LauncherActivityInfo item:activities)if(item.getComponentName().equals(LauncherAppearance.component(context,tone)))visible=item;
       assertNotNull(tone,visible);
       Bitmap launcherIcon=render(visible.getIcon(0));
       assertTrue(tone,launcherIcon.sameAs(render(context.getDrawable(expected))));
       assertOriginalPurple(launcherIcon);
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
 private void assertOriginalPurple(Bitmap bitmap){
   int purple=0;
   for(int y=0;y<bitmap.getHeight();y++)for(int x=0;x<bitmap.getWidth();x++){
     int color=bitmap.getPixel(x,y);
     if(Color.blue(color)>Color.green(color)+20 && Color.red(color)>Color.green(color)+12)purple++;
   }
   assertTrue("Original purple pixels must remain",purple>100);
 }
}
