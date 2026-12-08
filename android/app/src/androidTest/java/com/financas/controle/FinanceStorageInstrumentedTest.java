package com.financas.controle;
import android.content.Context;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class FinanceStorageInstrumentedTest {
 @Test public void existingCiphertextWithoutKeyMustNotGenerateReplacement()throws Exception{
  Context c=InstrumentationRegistry.getInstrumentation().getTargetContext();
  // Clean emulator with no production data; only the test APK.
  assertThrows(SecurityException.class,()->FinanceStoragePlugin.loadKey(c,true));
  byte[] first=FinanceStoragePlugin.loadKey(c,false);
  assertEquals(32,first.length);
  assertArrayEquals(first,FinanceStoragePlugin.loadKey(c,true));
  assertArrayEquals(first,FinanceStoragePlugin.loadKey(c,false));
  String wrapped=c.getSharedPreferences("finance_local_key_v1",Context.MODE_PRIVATE).getString("wrapped","");
  assertFalse(wrapped.isEmpty());
  assertNotEquals(android.util.Base64.encodeToString(first,android.util.Base64.NO_WRAP),wrapped);
 }
}
