package com.financas.controle;
import com.getcapacitor.BridgeActivity;
import android.os.Bundle;
import android.view.WindowManager;
import androidx.core.view.WindowCompat;
public class MainActivity extends BridgeActivity {
 @Override public void onCreate(Bundle savedInstanceState) {
   registerPlugin(FinanceBiometricPlugin.class);
   super.onCreate(savedInstanceState);
   getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
   WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
   getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
   getWindow().setStatusBarColor(android.graphics.Color.BLACK);
   getWindow().setNavigationBarColor(android.graphics.Color.BLACK);
   WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView()).setAppearanceLightStatusBars(false);
   WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView()).setAppearanceLightNavigationBars(false);
 }
}
