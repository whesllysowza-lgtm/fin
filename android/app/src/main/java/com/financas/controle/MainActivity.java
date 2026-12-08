package com.financas.controle;
import com.getcapacitor.BridgeActivity;
import android.os.Bundle;
import android.view.WindowManager;
import android.view.View;
import androidx.core.view.WindowCompat;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.graphics.Insets;
public class MainActivity extends BridgeActivity {
 @Override public void onCreate(Bundle savedInstanceState) {
   super.onCreate(savedInstanceState);
   getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
   WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
   View web = getBridge().getWebView();
   View container = (View) web.getParent();
   container.setBackgroundColor(android.graphics.Color.BLACK);
   ViewCompat.setOnApplyWindowInsetsListener(container, (v, insets) -> {
      Insets safe = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
      Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
      v.setPadding(safe.left, safe.top, safe.right, Math.max(safe.bottom, ime.bottom));
      return WindowInsetsCompat.CONSUMED;
   });
   ViewCompat.requestApplyInsets(container);
   WindowCompat.getInsetsController(getWindow(), container).setAppearanceLightStatusBars(false);
   WindowCompat.getInsetsController(getWindow(), container).setAppearanceLightNavigationBars(false);
 }
}
