package com.financas.controle;

import android.app.Activity;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.util.Log;
import android.os.Bundle;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.View;
import android.widget.*;
import android.text.InputType;
import android.content.res.Configuration;
import org.json.*;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.text.NumberFormat;
import java.util.*;
import java.util.concurrent.*;

public class MainActivity extends Activity {
 private static final String BASE="https://wtljuwxyuamuhnhbfbgz.supabase.co";
 private static final String KEY="sb_publishable_RVJ9KesmlCxCv8HTgtLWsA_PfZjG3qi";
 private final ExecutorService worker=Executors.newSingleThreadExecutor();
 private LinearLayout root, content; private TextView status;
 private String token="", refresh="", uid="", selected="";
 private JSONObject snapshot; private int generation=0;
 private int bg,fg,card; private final int accent=Color.rgb(21,150,108);
 private boolean busy=false;
 @Override public void onCreate(Bundle saved){
 super.onCreate(saved);
 getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
 try { login(); } catch (RuntimeException ex) {
 Log.e("FinancasNative","Falha na inicializacao",ex);
 LinearLayout fallback=new LinearLayout(this);fallback.setOrientation(1);fallback.setPadding(dp(24),dp(64),dp(24),dp(24));fallback.setBackgroundColor(Color.WHITE);
 TextView message=new TextView(this);message.setTextColor(Color.BLACK);message.setTextSize(18);message.setText("Finanças Premium\nNão foi possível iniciar a interface. Tente abrir novamente.");fallback.addView(message);
 Button retry=new Button(this);retry.setText("Tentar novamente");retry.setOnClickListener(v->recreate());fallback.addView(retry);setContentView(fallback);
 }
 }
 @Override protected void onDestroy(){generation++;worker.shutdownNow();super.onDestroy();}
 private int dp(int v){return Math.round(v*getResources().getDisplayMetrics().density);}
 private void base(){
 boolean dark=(getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES;
 bg=dark?Color.BLACK:Color.rgb(245,249,247);fg=dark?Color.WHITE:Color.rgb(18,42,32);card=dark?Color.rgb(20,24,22):Color.WHITE;
 getWindow().setStatusBarColor(bg);getWindow().setNavigationBarColor(bg);
 getWindow().getDecorView().setSystemUiVisibility(dark?0:View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
 root=new LinearLayout(this);root.setOrientation(1);root.setPadding(dp(18),dp(18),dp(18),dp(12));root.setBackgroundColor(bg);
 root.setLayoutParams(new android.view.ViewGroup.LayoutParams(-1,-1));
 setContentView(root);
 if(android.os.Build.VERSION.SDK_INT>=30){
 root.setOnApplyWindowInsetsListener((v,insets)->{
 android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
 android.graphics.Insets ime=insets.getInsets(WindowInsets.Type.ime());
 v.setPadding(dp(18)+bars.left,dp(18)+bars.top,dp(18)+bars.right,dp(12)+Math.max(bars.bottom,ime.bottom));return insets;
 });root.requestApplyInsets();
 }else{root.setFitsSystemWindows(true);}
 
 }
 private TextView text(String value,int size,boolean bold){TextView t=new TextView(this);t.setText(value);t.setTextSize(size);t.setTextColor(fg);if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);t.setPadding(0,dp(5),0,dp(5));return t;}
 private GradientDrawable round(int color){GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(16));return d;}
 private Button button(String title,Runnable action){Button b=new Button(this);b.setText(title);b.setAllCaps(false);b.setTextColor(Color.WHITE);b.setBackground(round(accent));b.setOnClickListener(v->action.run());LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,dp(48));p.setMargins(0,dp(6),0,dp(6));b.setLayoutParams(p);return b;}
 private void heading(String subtitle){root.addView(text("FINANÇAS PREMIUM",24,true));root.addView(text(subtitle,14,false));}
 private void login(){generation++;busy=false;token=refresh=uid=selected="";snapshot=null;base();heading("Acesso pessoal • Aplicativo Android");root.addView(text("Sua Conta, Seus Dados",22,true));
 EditText email=new EditText(this);email.setHint("E-mail");email.setTextColor(fg);email.setHintTextColor(Color.GRAY);email.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);root.addView(email);
 EditText password=new EditText(this);password.setHint("Senha");password.setTextColor(fg);password.setHintTextColor(Color.GRAY);password.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);root.addView(password);
 status=text("",14,false);root.addView(status);
 root.addView(button("Entrar",()->{if(busy)return;String e=email.getText().toString().trim(),p=password.getText().toString();if(e.isEmpty()||p.isEmpty()){status.setText("Informe seu e-mail e senha.");return;}busy=true;status.setText("Conectando...");int g=generation;worker.execute(()->{try{
 JSONObject body=new JSONObject().put("email",e).put("password",p);
 JSONObject auth=new JSONObject(request("POST","/auth/v1/token?grant_type=password","",body));String a=auth.getString("access_token"),r=auth.getString("refresh_token"),u=auth.getJSONObject("user").getString("id");
 JSONObject snap=load(a,u);runOnUiThread(()->{if(g!=generation)return;busy=false;password.setText("");token=a;refresh=r;uid=u;snapshot=snap;selected=snap.optString("currentMonth");dashboard();});
 }catch(Exception ex){runOnUiThread(()->{if(g!=generation)return;busy=false;status.setText("Não foi possível entrar ou consultar os dados. Confira sua senha e conexão.");});}});}));
 root.addView(text("Versão nativa de consulta • Seus dados não serão modificados.",13,false));
 }
 private JSONObject load(String access,String user)throws Exception{if(!user.matches("[0-9a-fA-F-]{36}"))throw new IOException("invalid user");JSONArray rows=new JSONArray(request("GET","/rest/v1/finance_state?select=payload,updated_at&user_id=eq."+user,access,null));if(rows.length()==0)return new JSONObject();return rows.getJSONObject(0).getJSONObject("payload");}
 private String request(String method,String route,String bearer,JSONObject body)throws Exception{
 HttpURLConnection c=(HttpURLConnection)new URL(BASE+route).openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(15000);c.setReadTimeout(15000);c.setRequestMethod(method);c.setRequestProperty("apikey",KEY);c.setRequestProperty("Accept","application/json");if(!bearer.isEmpty())c.setRequestProperty("Authorization","Bearer "+bearer);
 try{if(body!=null){c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");try(OutputStream out=c.getOutputStream()){out.write(body.toString().getBytes(StandardCharsets.UTF_8));}}int code=c.getResponseCode();if(code<200||code>=300)throw new IOException("HTTP "+code);try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){out.write(buf,0,n);if(out.size()>16000000)throw new IOException("response too large");}return out.toString("UTF-8");}}finally{c.disconnect();}
 }
 private void reload(){if(busy)return;busy=true;status.setText("Sincronizando...");int g=generation;String a=token,r=refresh,u=uid;worker.execute(()->{try{
 JSONObject data;String aa=a,rr=r;
 try{data=load(a,u);}catch(IOException ex){if(!"HTTP 401".equals(ex.getMessage()))throw ex;JSONObject auth=new JSONObject(request("POST","/auth/v1/token?grant_type=refresh_token","",new JSONObject().put("refresh_token",r)));aa=auth.getString("access_token");rr=auth.getString("refresh_token");data=load(aa,u);}
 final JSONObject result=data;final String newA=aa,newR=rr;runOnUiThread(()->{if(g!=generation)return;busy=false;token=newA;refresh=newR;snapshot=result;dashboard();});
 }catch(Exception ex){runOnUiThread(()->{if(g!=generation)return;busy=false;status.setText("Não foi possível sincronizar. Tente novamente ou entre de novo.");});}});}
 private String money(double value){return NumberFormat.getCurrencyInstance(new Locale("pt","BR")).format(value);}
 private void dashboard(){base();heading("Painel Nativo • Consulta");status=text("Dados carregados da sua conta",13,false);root.addView(status);
 LinkedHashSet<String> months=new LinkedHashSet<>();String current=snapshot.optString("currentMonth");if(!current.isEmpty())months.add(current);JSONObject archive=snapshot.optJSONObject("archivedData"),summaries=snapshot.optJSONObject("summaries");if(archive!=null)archive.keys().forEachRemaining(months::add);if(summaries!=null)summaries.keys().forEachRemaining(months::add);if(!months.contains(selected))selected=current;
 if(!months.isEmpty()){Spinner month=new Spinner(this);ArrayList<String> options=new ArrayList<>(months);ArrayAdapter<String> adapter=new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,options);month.setAdapter(adapter);month.setSelection(Math.max(0,options.indexOf(selected)));root.addView(month);month.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener(){public void onNothingSelected(AdapterView<?> p){}public void onItemSelected(AdapterView<?> p,View v,int pos,long id){String next=options.get(pos);if(!next.equals(selected)){selected=next;renderEntries();}}});}
 ScrollView scroll=new ScrollView(this);content=new LinearLayout(this);content.setOrientation(1);scroll.addView(content);root.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));renderEntries();
 root.addView(button("Sincronizar Agora",this::reload));root.addView(button("Sair da Conta",this::login));
 }
 private void renderEntries(){if(content==null)return;content.removeAllViews();String current=snapshot.optString("currentMonth");JSONObject archive=snapshot.optJSONObject("archivedData");JSONArray entries=selected.equals(current)?snapshot.optJSONArray("entries"):archive==null?null:archive.optJSONArray(selected);
 JSONObject summaries=snapshot.optJSONObject("summaries"),summary=summaries==null?null:summaries.optJSONObject(selected);
 if(summary!=null){LinearLayout c=new LinearLayout(this);c.setOrientation(1);c.setPadding(dp(14),dp(12),dp(14),dp(12));c.setBackground(round(card));c.addView(text("Resumo Registrado • "+selected,14,true));c.addView(text("Salário: "+money(summary.optDouble("salary",0)),21,true));c.addView(text("Despesas: "+money(summary.optDouble("expenses",0)),16,false));c.addView(text("Cartão: "+money(summary.optDouble("card",0)),16,false));content.addView(c);}
 content.addView(text("LANÇAMENTOS",18,true));if(entries==null||entries.length()==0){content.addView(text("Nenhum lançamento neste mês.",15,false));return;}
 for(int i=0;i<entries.length();i++){JSONObject e=entries.optJSONObject(i);if(e==null)continue;LinearLayout row=new LinearLayout(this);row.setOrientation(1);row.setPadding(dp(12),dp(8),dp(12),dp(8));row.setBackground(round(card));LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.setMargins(0,dp(4),0,dp(4));row.setLayoutParams(lp);row.addView(text(e.optString("expense")+"  •  "+money(e.optDouble("value",0)),17,true));row.addView(text(e.optString("person")+" · "+e.optString("origin")+" "+e.optString("purchaseDate"),13,false));content.addView(row);}
 }
}
