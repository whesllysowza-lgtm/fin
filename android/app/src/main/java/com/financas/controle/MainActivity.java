package com.financas.controle;
import com.getcapacitor.BridgeActivity;
import android.os.Bundle;
import android.os.Build;
import android.view.WindowManager;
import androidx.core.view.WindowCompat;
public class MainActivity extends BridgeActivity {
 @Override public void onCreate(Bundle savedInstanceState) {
   registerPlugin(FinanceBiometricPlugin.class);
   registerPlugin(FinanceUpdatePlugin.class);
   registerPlugin(FinanceReminderPlugin.class);
   registerPlugin(FinancePrivacyPlugin.class);
   registerPlugin(FinanceAppearancePlugin.class);
   registerPlugin(FinanceSharePlugin.class);
   super.onCreate(savedInstanceState);
   FinanceReminderReceiver.schedule(this);
   FinanceUpdateCheck.channel(this);
   FinanceUpdateJob.schedule(this);
   if(Build.VERSION.SDK_INT>=33)setRecentsScreenshotEnabled(false);
   applyCaptureProtection();
   WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
   getBridge().getWebView().setLayerType(android.view.View.LAYER_TYPE_NONE, null);
   getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_PAN);
   getWindow().setStatusBarColor(android.graphics.Color.BLACK);
   getWindow().setNavigationBarColor(android.graphics.Color.BLACK);
   WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView()).setAppearanceLightStatusBars(false);
   WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView()).setAppearanceLightNavigationBars(false);
 }
 void applyCaptureProtection(){
  boolean enabled=FinancePrivacyPlugin.isEnabled(this);
  if(enabled)getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
 }
 @Override public void onPause(){
  // Older Android versions have no dedicated recent-app snapshot API.
  if(Build.VERSION.SDK_INT<33)getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  super.onPause();
 }
 @Override public void onResume(){super.onResume();applyCaptureProtection();}
}
