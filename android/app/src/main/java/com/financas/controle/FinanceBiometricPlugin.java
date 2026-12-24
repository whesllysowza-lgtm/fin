package com.financas.controle;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.security.*;
import java.security.spec.*;
import javax.crypto.*;
import javax.crypto.spec.*;
import org.json.JSONObject;

@CapacitorPlugin(name="FinanceBiometric")
public class FinanceBiometricPlugin extends Plugin {
 private String biometricSubtitle(){
   Context context=getContext();
   try{
     String version=context.getPackageManager().getPackageInfo(context.getPackageName(),0).versionName;
     if(version!=null && !version.isEmpty())return "Finanças Premium · "+version;
   }catch(android.content.pm.PackageManager.NameNotFoundException ignored){}
   return "Finanças Premium";
 }
 private static final String LEGACY_ALIAS="finance_session_v2";
 private static final String PREFIX="finance_session_v3_";
 private volatile boolean pending=false;
 private volatile String unlockedUser="";
 private SharedPreferences legacy(){return getContext().getSharedPreferences("finance_vault_v2",Context.MODE_PRIVATE);}
 private SharedPreferences index(){return getContext().getSharedPreferences("finance_vault_index_v3",Context.MODE_PRIVATE);}
 private boolean validUser(String user){return user!=null&&user.matches("[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}");}
 private SharedPreferences own(String user){if(!validUser(user))throw new IllegalArgumentException("invalid user");return getContext().getSharedPreferences("finance_vault_v3_"+user,Context.MODE_PRIVATE);}
 private SharedPreferences prefs(String user){if(own(user).contains("data"))return own(user);return user.equals(legacy().getString("user",""))?legacy():own(user);}
 private String alias(String user){return own(user).contains("data")?own(user).getString("alias",""):(user.equals(legacy().getString("user",""))?LEGACY_ALIAS:"");}
 private boolean enrolled(String user){return validUser(user)&&prefs(user).contains("data")&&user.equals(prefs(user).getString("user",""));}
 private java.util.Set<String> users(){java.util.Set<String> ids=new java.util.TreeSet<>(index().getAll().keySet());String old=legacy().getString("user","");if(validUser(old))ids.add(old);ids.removeIf(u->!enrolled(u));return ids;}
 private KeyStore store() throws Exception {KeyStore k=KeyStore.getInstance("AndroidKeyStore");k.load(null);return k;}
 private boolean available(){return BiometricManager.from(getContext()).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)==BiometricManager.BIOMETRIC_SUCCESS;}
 private byte[] decode(String s){return Base64.decode(s,Base64.NO_WRAP);}
 private String encode(byte[] b){return Base64.encodeToString(b,Base64.NO_WRAP);}
 private Cipher rsa() throws Exception {return Cipher.getInstance("RSA/ECB/OAEPWithSHA-256AndMGF1Padding");}
 private OAEPParameterSpec oaep(){return new OAEPParameterSpec("SHA-256","MGF1",MGF1ParameterSpec.SHA1,PSource.PSpecified.DEFAULT);}
 private void createKey(String keyAlias) throws Exception {
   KeyPairGenerator g=KeyPairGenerator.getInstance("RSA","AndroidKeyStore");
   KeyGenParameterSpec.Builder b=new KeyGenParameterSpec.Builder(keyAlias,KeyProperties.PURPOSE_DECRYPT)
    .setKeySize(2048).setDigests(KeyProperties.DIGEST_SHA256,KeyProperties.DIGEST_SHA1)
    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_RSA_OAEP).setUserAuthenticationRequired(true).setInvalidatedByBiometricEnrollment(true);
   if(Build.VERSION.SDK_INT>=30)b.setUserAuthenticationParameters(0,KeyProperties.AUTH_BIOMETRIC_STRONG);else b.setUserAuthenticationValidityDurationSeconds(-1);
   g.initialize(b.build());g.generateKeyPair();
 }
 private byte[] wrap(String keyAlias,byte[] bytes) throws Exception {
   PublicKey p=KeyFactory.getInstance("RSA").generatePublic(new X509EncodedKeySpec(store().getCertificate(keyAlias).getPublicKey().getEncoded()));
   Cipher c=rsa();c.init(Cipher.ENCRYPT_MODE,p,oaep());return c.doFinal(bytes);
 }
 private synchronized void saveSession(String user,String session,String keyAlias,SharedPreferences target) throws Exception {
   JSONObject parsed=new JSONObject(session);
   if(!user.equals(parsed.getJSONObject("user").getString("id"))||parsed.getString("refresh_token").isEmpty())throw new Exception("invalid session");
   byte[] key=new byte[32];new SecureRandom().nextBytes(key);
   Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,new SecretKeySpec(key,"AES"));
   byte[] encrypted=c.doFinal(session.getBytes(java.nio.charset.StandardCharsets.UTF_8));
   if(!target.edit().putString("user",user).putString("email",parsed.getJSONObject("user").optString("email","")).putString("alias",keyAlias).putString("wrapped",encode(wrap(keyAlias,key))).putString("iv",encode(c.getIV())).putString("data",encode(encrypted)).commit())throw new Exception("storage failure");
 }
 @PluginMethod public void status(PluginCall call){
   JSObject r=new JSObject();r.put("available",available());
   String requested=call.getString("userId","");
   JSArray accounts=new JSArray();
   for(String user:users()){JSObject item=new JSObject();item.put("userId",user);item.put("email",prefs(user).getString("email",""));accounts.put(item);}
   r.put("accounts",accounts);
   r.put("userId",requested.isEmpty()?(users().size()==1?users().iterator().next():""):(enrolled(requested)?requested:""));call.resolve(r);
 }
 @PluginMethod public synchronized void lock(PluginCall call){if(pending){call.reject("Autenticação em andamento.");return;}unlockedUser="";call.resolve();}
 @PluginMethod public synchronized void disable(PluginCall call){
   String user=call.getString("userId","");
   try{if(pending||!validUser(user)||!user.equals(unlockedUser))throw new Exception();String keyAlias=alias(user);unlockedUser="";
     if(!own(user).edit().clear().commit())throw new Exception();
     if(user.equals(legacy().getString("user",""))){if(!legacy().edit().clear().commit())throw new Exception();store().deleteEntry(LEGACY_ALIAS);}
     if(!keyAlias.isEmpty())store().deleteEntry(keyAlias);index().edit().remove(user).commit();call.resolve();
   }catch(Exception e){call.reject("Autentique a digital desta conta antes de desativá-la.");}
 }
 @PluginMethod public synchronized void save(PluginCall call){
   String user=call.getString("userId","");try{if(pending||!enrolled(user)||!user.equals(unlockedUser))throw new Exception();saveSession(user,call.getString("session",""),alias(user),prefs(user));call.resolve();}catch(Exception e){call.reject("Sessão protegida não atualizada.");}
 }
 @PluginMethod public void authenticate(PluginCall call){
   boolean enroll=Boolean.TRUE.equals(call.getBoolean("enroll",false));
   String user=call.getString("userId","");
   if(!validUser(user)||(!enroll&&!enrolled(user))){call.reject("Entre com sua senha e cadastre a digital.");return;}
   getActivity().runOnUiThread(()->{
    if(pending||!available()){call.reject("Biometria indisponível ou em andamento.");return;}
    pending=true;unlockedUser="";
    final String keyAlias=enroll?PREFIX+user+"_"+java.util.UUID.randomUUID().toString():alias(user);
    try{
     if(enroll){JSONObject parsed=new JSONObject(call.getString("session",""));if(!user.equals(parsed.getJSONObject("user").getString("id"))||parsed.getString("refresh_token").isEmpty())throw new Exception();createKey(keyAlias);}
     byte[] wrapped=enroll?wrap(keyAlias,new byte[32]):decode(prefs(user).getString("wrapped",""));
     Cipher cipher=rsa();cipher.init(Cipher.DECRYPT_MODE,store().getKey(keyAlias,null),oaep());
     BiometricPrompt prompt=new BiometricPrompt((FragmentActivity)getActivity(),ContextCompat.getMainExecutor(getContext()),new BiometricPrompt.AuthenticationCallback(){
      @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result){
       pending=false;
       try{
        byte[] key=result.getCryptoObject().getCipher().doFinal(wrapped);
        JSObject r=new JSObject();
        if(enroll){
          String previous=alias(user);
          // Index first: a failed write cannot hide an existing vault.
          if(!index().edit().putBoolean(user,true).commit())throw new Exception();
          saveSession(user,call.getString("session",""),keyAlias,own(user));
          if(user.equals(legacy().getString("user",""))){legacy().edit().clear().commit();}
          if(!previous.isEmpty()&&!previous.equals(keyAlias)){try{store().deleteEntry(previous);}catch(Exception ignored){}}
        }
        else{Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,decode(prefs(user).getString("iv",""))));String session=new String(c.doFinal(decode(prefs(user).getString("data",""))),java.nio.charset.StandardCharsets.UTF_8);if(!user.equals(new JSONObject(session).getJSONObject("user").getString("id")))throw new Exception();prefs(user).edit().putString("email",new JSONObject(session).getJSONObject("user").optString("email","")).apply();r.put("session",session);}
        unlockedUser=user;call.resolve(r);
       }catch(Exception e){unlockedUser="";call.reject("Sessão protegida indisponível. Entre com a senha e cadastre novamente.");}
      }
      @Override public void onAuthenticationError(int code,CharSequence message){pending=false;if(enroll){try{store().deleteEntry(keyAlias);}catch(Exception ignored){}}call.reject(message.toString());}
     });
     prompt.authenticate(new BiometricPrompt.PromptInfo.Builder().setTitle(enroll?"Cadastrar Digital":"Entrar Com Digital").setSubtitle(biometricSubtitle()).setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG).setNegativeButtonText("Cancelar").build(),new BiometricPrompt.CryptoObject(cipher));
    }catch(Exception e){pending=false;if(enroll){try{store().deleteEntry(keyAlias);}catch(Exception ignored){}}call.reject("Não foi possível acessar a chave biométrica. Use sua senha.");}
   });
 }
}
