package com.financas.controle;
import com.getcapacitor.BridgeActivity;
import android.os.Bundle;
import android.view.WindowManager;
public class MainActivity extends BridgeActivity {
 @Override public void onCreate(Bundle savedInstanceState) {
   super.onCreate(savedInstanceState);
   getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
 }
}
