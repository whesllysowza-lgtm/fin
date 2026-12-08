package com.financas.controle;
import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.security.KeyStore;
import java.security.SecureRandom;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name="FinanceStorage")
public class FinanceStoragePlugin extends Plugin {
 private static final String ALIAS="finance_local_data_wrap_v1";
 private static final byte[] AAD="FinancasPremium/local-data-key/v1".getBytes(java.nio.charset.StandardCharsets.UTF_8);
 static synchronized byte[] loadKey(Context context,boolean existingCiphertext)throws Exception{
  SharedPreferences prefs=context.getSharedPreferences("finance_local_key_v1",Context.MODE_PRIVATE);
  KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
  String wrapped=prefs.getString("wrapped",null),iv=prefs.getString("iv",null);
  if(wrapped!=null||iv!=null){
   if(wrapped==null||iv==null||!ks.containsAlias(ALIAS))throw new SecurityException("Key unavailable");
   SecretKey wrapping=(SecretKey)ks.getKey(ALIAS,null);
   Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
   c.init(Cipher.DECRYPT_MODE,wrapping,new GCMParameterSpec(128,Base64.decode(iv,Base64.NO_WRAP)));
   c.updateAAD(AAD);
   byte[] key=c.doFinal(Base64.decode(wrapped,Base64.NO_WRAP));
   if(key.length!=32)throw new SecurityException("Invalid key");
   return key;
  }
  if(existingCiphertext)throw new SecurityException("Existing data requires original key");
  if(!ks.containsAlias(ALIAS)){
   KeyGenerator gen=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
   gen.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
    .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setRandomizedEncryptionRequired(true).build());
   gen.generateKey();
  }
  byte[] key=new byte[32];new SecureRandom().nextBytes(key);
  try{
   Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,(SecretKey)ks.getKey(ALIAS,null));c.updateAAD(AAD);
   String encrypted=Base64.encodeToString(c.doFinal(key),Base64.NO_WRAP);
   if(!prefs.edit().putString("wrapped",encrypted).putString("iv",Base64.encodeToString(c.getIV(),Base64.NO_WRAP)).commit())throw new IllegalStateException("Key persistence failed");
   byte[] verified=loadKey(context,true);
   try{if(!Arrays.equals(key,verified))throw new SecurityException("Key verification failed");}finally{Arrays.fill(verified,(byte)0);}
   return key;
  }catch(Exception e){Arrays.fill(key,(byte)0);throw e;}
 }
 @PluginMethod public void getStorageKey(PluginCall call){
  byte[] key=null;
  try{key=loadKey(getContext(),Boolean.TRUE.equals(call.getBoolean("existingCiphertext",false)));JSObject result=new JSObject();result.put("key",Base64.encodeToString(key,Base64.NO_WRAP));call.resolve(result);}
  catch(Exception e){call.reject("Não foi possível acessar a chave dos registros. Preserve os dados.");}
  finally{if(key!=null)Arrays.fill(key,(byte)0);}
 }
}
