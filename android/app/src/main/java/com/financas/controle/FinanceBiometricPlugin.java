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
 private static final String ALIAS="finance_session_v2";
 private boolean pending=false;
 private String unlockedUser="";
 private SharedPreferences prefs(){return getContext().getSharedPreferences("finance_vault_v2",Context.MODE_PRIVATE);}
 private KeyStore store() throws Exception {KeyStore k=KeyStore.getInstance("AndroidKeyStore");k.load(null);return k;}
 private boolean available(){return BiometricManager.from(getContext()).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)==BiometricManager.BIOMETRIC_SUCCESS;}
 private byte[] decode(String s){return Base64.decode(s,Base64.NO_WRAP);}
 private String encode(byte[] b){return Base64.encodeToString(b,Base64.NO_WRAP);}
 private Cipher rsa() throws Exception {return Cipher.getInstance("RSA/ECB/OAEPWithSHA-256AndMGF1Padding");}
 private OAEPParameterSpec oaep(){return new OAEPParameterSpec("SHA-256","MGF1",MGF1ParameterSpec.SHA1,PSource.PSpecified.DEFAULT);}
 private void createKey() throws Exception {
   KeyStore k=store();if(k.containsAlias(ALIAS))k.deleteEntry(ALIAS);
   KeyPairGenerator g=KeyPairGenerator.getInstance("RSA","AndroidKeyStore");
   KeyGenParameterSpec.Builder b=new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_DECRYPT)
    .setKeySize(2048).setDigests(KeyProperties.DIGEST_SHA256,KeyProperties.DIGEST_SHA1)
    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_RSA_OAEP).setUserAuthenticationRequired(true).setInvalidatedByBiometricEnrollment(true);
   if(Build.VERSION.SDK_INT>=30)b.setUserAuthenticationParameters(0,KeyProperties.AUTH_BIOMETRIC_STRONG);else b.setUserAuthenticationValidityDurationSeconds(-1);
   g.initialize(b.build());g.generateKeyPair();
 }
 private byte[] wrap(byte[] bytes) throws Exception {
   PublicKey p=KeyFactory.getInstance("RSA").generatePublic(new X509EncodedKeySpec(store().getCertificate(ALIAS).getPublicKey().getEncoded()));
   Cipher c=rsa();c.init(Cipher.ENCRYPT_MODE,p,oaep());return c.doFinal(bytes);
 }
 private synchronized void saveSession(String user,String session) throws Exception {
   JSONObject parsed=new JSONObject(session);
   if(!user.equals(parsed.getJSONObject("user").getString("id"))||parsed.getString("refresh_token").isEmpty())throw new Exception("invalid session");
   byte[] key=new byte[32];new SecureRandom().nextBytes(key);
   Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,new SecretKeySpec(key,"AES"));
   byte[] encrypted=c.doFinal(session.getBytes(java.nio.charset.StandardCharsets.UTF_8));
   if(!prefs().edit().putString("user",user).putString("wrapped",encode(wrap(key))).putString("iv",encode(c.getIV())).putString("data",encode(encrypted)).commit())throw new Exception("storage failure");
 }
 @PluginMethod public void status(PluginCall call){JSObject r=new JSObject();r.put("available",available());r.put("userId",prefs().contains("data")?prefs().getString("user",""):"");call.resolve(r);}
 @PluginMethod public synchronized void disable(PluginCall call){try{unlockedUser="";prefs().edit().clear().commit();store().deleteEntry(ALIAS);call.resolve();}catch(Exception e){call.reject("Não foi possível limpar a sessão.");}}
 @PluginMethod public synchronized void save(PluginCall call){
   String user=call.getString("userId","");try{if(user.isEmpty()||!user.equals(unlockedUser))throw new Exception();saveSession(user,call.getString("session",""));call.resolve();}catch(Exception e){call.reject("Sessão protegida não atualizada.");}
 }
 @PluginMethod public void authenticate(PluginCall call){
   boolean enroll=Boolean.TRUE.equals(call.getBoolean("enroll",false));
   String user=enroll?call.getString("userId",""):prefs().getString("user","");
   if(user.isEmpty()||(!enroll&&!prefs().contains("data"))){call.reject("Entre com sua senha e cadastre a digital.");return;}
   getActivity().runOnUiThread(()->{
    if(pending||!available()){call.reject("Biometria indisponível ou em andamento.");return;}
    pending=true;
    try{
     if(enroll){unlockedUser="";prefs().edit().clear().commit();createKey();}
     byte[] wrapped=enroll?wrap(new byte[32]):decode(prefs().getString("wrapped",""));
     Cipher cipher=rsa();cipher.init(Cipher.DECRYPT_MODE,store().getKey(ALIAS,null),oaep());
     BiometricPrompt prompt=new BiometricPrompt((FragmentActivity)getActivity(),ContextCompat.getMainExecutor(getContext()),new BiometricPrompt.AuthenticationCallback(){
      @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result){
       pending=false;
       try{
        byte[] key=result.getCryptoObject().getCipher().doFinal(wrapped);
        JSObject r=new JSObject();
        if(enroll){saveSession(user,call.getString("session",""));}
        else{Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,decode(prefs().getString("iv",""))));String session=new String(c.doFinal(decode(prefs().getString("data",""))),java.nio.charset.StandardCharsets.UTF_8);if(!user.equals(new JSONObject(session).getJSONObject("user").getString("id")))throw new Exception();r.put("session",session);}
        unlockedUser=user;call.resolve(r);
       }catch(Exception e){unlockedUser="";call.reject("Sessão protegida indisponível. Entre com a senha e cadastre novamente.");}
      }
      @Override public void onAuthenticationError(int code,CharSequence message){pending=false;call.reject(message.toString());}
     });
     prompt.authenticate(new BiometricPrompt.PromptInfo.Builder().setTitle(enroll?"Cadastrar Digital":"Entrar Com Digital").setSubtitle("Finanças Premium").setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG).setNegativeButtonText("Cancelar").build(),new BiometricPrompt.CryptoObject(cipher));
    }catch(Exception e){pending=false;call.reject("Não foi possível acessar a chave biométrica. Use sua senha.");}
   });
 }
}
