package com.financas.controle;
import android.content.Context;
import android.content.SharedPreferences;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name="FinanceBiometric")
public class FinanceBiometricPlugin extends Plugin {
 private boolean pending=false;
 private SharedPreferences prefs(){return getContext().getSharedPreferences("finance_biometric",Context.MODE_PRIVATE);}
 @PluginMethod public void status(PluginCall call){
   JSObject result=new JSObject();
   result.put("available",BiometricManager.from(getContext()).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)==BiometricManager.BIOMETRIC_SUCCESS);
   result.put("userId",prefs().getString("userId",""));
   call.resolve(result);
 }
 @PluginMethod public void disable(PluginCall call){prefs().edit().remove("userId").apply();call.resolve();}
 @PluginMethod public void authenticate(PluginCall call){
   String user=call.getString("userId","");
   boolean enroll=Boolean.TRUE.equals(call.getBoolean("enroll",false));
   if(user.isEmpty()||(!enroll&&!user.equals(prefs().getString("userId","")))){call.reject("Cadastre a digital após entrar com sua senha.");return;}
   getActivity().runOnUiThread(()->{
     if(pending){call.reject("Autenticação em andamento.");return;}
     if(BiometricManager.from(getContext()).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)!=BiometricManager.BIOMETRIC_SUCCESS){call.reject("Cadastre uma biometria compatível nas configurações do Android.");return;}
     pending=true;
     try {
       BiometricPrompt prompt=new BiometricPrompt((FragmentActivity)getActivity(),ContextCompat.getMainExecutor(getContext()),new BiometricPrompt.AuthenticationCallback(){
         @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result){pending=false;if(enroll)prefs().edit().putString("userId",user).apply();call.resolve();}
         @Override public void onAuthenticationError(int code,CharSequence message){pending=false;call.reject(message.toString());}
       });
       prompt.authenticate(new BiometricPrompt.PromptInfo.Builder().setTitle(enroll?"Cadastrar Digital":"Entrar Com Digital").setSubtitle("Finanças Premium").setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG).setNegativeButtonText("Cancelar").build());
     }catch(Exception e){pending=false;call.reject("Não foi possível abrir a biometria.");}
   });
 }
}
