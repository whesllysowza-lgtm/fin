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
 @Test public void permanentLauncherIgnoresPreviouslyEnabledColorAliases(){
   Context context=InstrumentationRegistry.getInstrumentation().getTargetContext();
   for (String channel : new String[]{FinanceUpdateCheck.CHANNEL, FinanceReminderReceiver.CHANNEL}) {
     android.app.Notification notification = FinanceNotification.builder(context,channel).setContentTitle("Teste").build();
     assertEquals(R.drawable.ic_finance_status, notification.getSmallIcon().getResId());
     assertEquals(Color.rgb(8,117,111),notification.color);
     assertNotNull(notification.getLargeIcon());
     assertPetrolAndSilver(render(notification.getLargeIcon().loadDrawable(context)));
   }
   PackageManager pm=context.getPackageManager();
   Intent query=new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setPackage(context.getPackageName());
   String[] legacy={"Premium","Original","Red","Orange","Gold","Green","Emerald","Teal","Blue","Indigo","Violet","Pink","Ruby"};
   android.content.ComponentName canonical=new android.content.ComponentName(context.getPackageName(),"com.financas.controle.LauncherPremiumPetrol");
   try{
     android.content.ComponentName host = new android.content.ComponentName(context, MainActivity.class);
     int identity=R.mipmap.ic_financas_petroleo;
     assertEquals(identity,context.getApplicationInfo().icon);
     assertEquals(identity,pm.getActivityInfo(host,0).getIconResource());
     Drawable appIcon=pm.getApplicationIcon(context.getPackageName());
     if (android.os.Build.VERSION.SDK_INT >= 26) {
       assertTrue(appIcon instanceof android.graphics.drawable.AdaptiveIconDrawable);
       assertTrue(pm.getActivityIcon(host) instanceof android.graphics.drawable.AdaptiveIconDrawable);
       assertTrue(pm.getActivityLogo(host) instanceof android.graphics.drawable.AdaptiveIconDrawable);
     }
     assertTrue(render(appIcon).sameAs(render(context.getDrawable(identity))));
     assertPetrolAndSilver(render(context.getDrawable(R.drawable.finance_premium_petrol)));
     assertPetrolAndSilver(render(pm.getApplicationIcon(context.getPackageName())));
     assertPetrolAndSilver(render(pm.getActivityIcon(host)));
     assertPetrolAndSilver(render(pm.getActivityLogo(host)));
     assertPermanentLauncher(context,pm,query,canonical);
     for(String tone:legacy){
       android.content.ComponentName old=new android.content.ComponentName(context.getPackageName(),"com.financas.controle.Launcher"+tone);
       try{
         // Simulate the enabled state retained by PackageManager on an upgrade from 1.79.
         pm.setComponentEnabledSetting(old,PackageManager.COMPONENT_ENABLED_STATE_ENABLED,PackageManager.DONT_KILL_APP);
         assertPermanentLauncher(context,pm,query,canonical);
       }finally{pm.setComponentEnabledSetting(old,PackageManager.COMPONENT_ENABLED_STATE_DEFAULT,PackageManager.DONT_KILL_APP);}
     }
     assertTrue(pm.getActivityInfo(new android.content.ComponentName(context.getPackageName(),"com.financas.controle.MainActivity"),0).enabled);
     assertEquals(PackageManager.PERMISSION_DENIED,pm.checkPermission("android.permission.RECORD_AUDIO",context.getPackageName()));
   }catch(PackageManager.NameNotFoundException e){throw new AssertionError(e);}
 }
 private void assertPermanentLauncher(Context context,PackageManager pm,Intent query,android.content.ComponentName canonical){
   int expected=R.mipmap.ic_financas_petroleo;
   List<ResolveInfo> results=pm.queryIntentActivities(query,0);
   assertEquals("Only one discoverable launcher",1,results.size());
   assertEquals(canonical.getClassName(),results.get(0).activityInfo.name);
   assertEquals(expected,results.get(0).getIconResource());
   assertTrue(render(results.get(0).loadIcon(pm)).sameAs(render(context.getDrawable(expected))));
   LauncherApps launcher=context.getSystemService(LauncherApps.class);
   List<LauncherActivityInfo> activities=launcher.getActivityList(context.getPackageName(),Process.myUserHandle());
   assertEquals("Only the new permanent launcher is discoverable",1,activities.size());
   assertEquals(canonical,activities.get(0).getComponentName());
   Bitmap launcherIcon=render(activities.get(0).getIcon(0));
   assertTrue(launcherIcon.sameAs(render(context.getDrawable(expected))));
   assertPetrolAndSilver(launcherIcon);
 }
 private Bitmap render(Drawable drawable){
   assertNotNull(drawable);
   Bitmap bitmap=Bitmap.createBitmap(192,192,Bitmap.Config.ARGB_8888);
   drawable.setBounds(0,0,192,192);
   drawable.draw(new Canvas(bitmap));
   return bitmap;
 }
 private void assertPetrolAndSilver(Bitmap bitmap){
   int petrol=0, silver=0, purple=0;
   for(int y=0;y<bitmap.getHeight();y++)for(int x=0;x<bitmap.getWidth();x++){
     int color=bitmap.getPixel(x,y);
     if(Color.alpha(color)<200)continue;
     int r=Color.red(color),g=Color.green(color),b=Color.blue(color);
     if(g>r+40 && b>r+40 && Math.abs(b-g)<30)petrol++;
     if(r>190 && g>190 && b>190)silver++;
     if(b>g+20 && r>g+12)purple++;
   }
   assertTrue("Petrol background",petrol>12000);
   assertTrue("Silver mark",silver>3000);
   assertTrue("No legacy purple",purple<100);
 }
}
