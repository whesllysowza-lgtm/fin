import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(p)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const base="android/app/src/main/";
test("FileProvider exposes only the dedicated private update and invoice image directories",()=>{
 const paths=read(base+"res/xml/file_paths.xml");
 assert.match(paths,/<cache-path name="finance_updates" path="finance-updates\/"\s*\/>/);
 assert.equal((paths.match(/<(?:cache-path|external-path|files-path|root-path|external-files-path|external-cache-path|external-media-path)\b/g)||[]).length,2);
 assert.match(read(base+"java/com/financas/controle/FinanceUpdatePlugin.java"),/new File\(getContext\(\).getCacheDir\(\),"finance-updates"\)/);
 assert.match(paths,/<cache-path name="finance_shares" path="finance-shares\/"\s*\/>/);
 const share=read(base+"java/com/financas/controle/FinanceSharePlugin.java");
 assert.match(share,/new File\(getContext\(\).getCacheDir\(\),"finance-shares"\)/);
 assert.match(share,/UUID.randomUUID\(\)/);
 assert.match(share,/Intent.FLAG_GRANT_READ_URI_PERMISSION/);
 assert.doesNotMatch(share,/FLAG_GRANT_WRITE_URI_PERMISSION|FLAG_GRANT_PERSISTABLE_URI_PERMISSION|Environment.getExternalStorage/);
 assert.match(share,/Intent.createChooser/);
 const manifest=read(base+"AndroidManifest.xml");
 assert.match(manifest,/<provider[\s\S]*?android:exported="false"[\s\S]*?android:grantUriPermissions="true"/);
});
test("Android blocks cleartext, backup and WebView debugging",()=>{
 const manifest=read(base+"AndroidManifest.xml");
 assert.match(manifest,/android:allowBackup="false"/);
 assert.match(manifest,/android:usesCleartextTraffic="false"/);
 const config=read("capacitor.config.ts");
 assert.match(config,/allowMixedContent:false/);
 assert.match(config,/webContentsDebuggingEnabled:false/);
});
test("privacy plugin is registered and recent-app screenshot protection is not optional on modern Android",()=>{
 const activity=read(base+"java/com/financas/controle/MainActivity.java");
 assert.match(activity,/registerPlugin\(FinancePrivacyPlugin.class\)/);
 assert.match(activity,/if\(Build.VERSION.SDK_INT>=33\)setRecentsScreenshotEnabled\(false\)/);
 assert.match(activity,/if\(Build.VERSION.SDK_INT<33\)getWindow\(\).addFlags\(WindowManager.LayoutParams.FLAG_SECURE\)/);
 assert.match(activity,/onResume\(\).*applyCaptureProtection\(\)/);
});
test("Android new-password policy preserves existing login",()=>{
 const gate=read("client/src/components/AuthGate.tsx");
 assert.match(gate,/const newPasswordMin = native \? 12 : 6/);
 assert.match(gate,/mode === "signup" \? newPasswordMin : 6/);
 assert.match(gate,/password.length < newPasswordMin/);
});

test("update checks migrate obsolete schedules and restart after reboot or replacement",()=>{
 const job=read(base+"java/com/financas/controle/FinanceUpdateJob.java");
 const receiver=read(base+"java/com/financas/controle/FinanceReminderReceiver.java");
 assert.match(job,/INTERVAL=15L\*60\*1000/);
 assert.match(job,/current.getIntervalMillis\(\)!=INTERVAL/);
 assert.match(job,/setPersisted\(true\).setPeriodic\(INTERVAL\)/);
 assert.match(job,/setRequiredNetworkType\(JobInfo.NETWORK_TYPE_ANY\)/);
 assert.match(receiver,/Intent.ACTION_BOOT_COMPLETED.equals\(a\)\|\|Intent.ACTION_MY_PACKAGE_REPLACED.equals\(a\)\)FinanceUpdateJob.scheduleSoon\(c\)/);
 assert.match(receiver,/scheduleCard\(c,1\);scheduleCard\(c,2\)/);
 assert.match(job,/active.get\(id\)==params/);
});

test("Batata can listen and answer without opening the conversation dialog",()=>{
 const s=read("client/src/components/Batata.tsx");
 const loop=s.slice(s.indexOf("async function cycle()"),s.indexOf("function close()"));
 assert.ok(loop.includes("await say(answer,token)"));
 assert.ok(loop.includes("void ask(question)"));
 assert.doesNotMatch(loop,/setOpen\(true\)/);
 assert.match(s,/function close\(\)\{if\(manualConversation\)\{setManualConversation\(false\);stop\(\);\}setDiagnostic\(false\);setTrace\(\{\}\);setShowPrefs\(false\);setOpen\(false\);\}/);
 assert.match(s,/prepareWake\(false\)/);
 assert.match(s,/lockedRef.current\|\|status!=="idle"/);
});

test("native speech returns partial recognition when final recognition times out",()=>{const s=read(base+"java/com/financas/controle/FinanceVoicePlugin.java");assert.match(s,/EXTRA_PARTIAL_RESULTS,true/);assert.match(s,/onPartialResults\(Bundle b\).*partial=words.get\(0\)/);assert.match(s,/automatic&&!androidAllowed/);assert.match(s,/!local&&!SpeechRecognizer.isRecognitionAvailable/);assert.match(s,/recognizer=local\?SpeechRecognizer.createOnDeviceSpeechRecognizer\(getContext\(\)\):SpeechRecognizer.createSpeechRecognizer\(getContext\(\)\)/);assert.match(s,/finishListenForFallback\(\);startOffline\(call\)/);});

test("experimental offline voice engine uses Vosk only while the authenticated app is active",()=>{const s=read(base+"java/com/financas/controle/OfflineBatata.java");assert.match(s,/new SpeechService\(recognizer,16000.0f\)/);assert.match(s,/StorageService.unpack/);assert.match(s,/activeService.cancel\(\)[\s\S]*activeService.shutdown\(\)/);assert.doesNotMatch(s,/HttpURLConnection|FileOutputStream/);});

test("voice diagnostics are opt-in, transient and report native recognition and synthesis",()=>{const p=read(base+"java/com/financas/controle/FinanceVoicePlugin.java");const s=read("client/src/components/Batata.tsx");assert.match(p,/if\(!diagnostics\)return/);assert.match(p,/voiceProgress\("audio-start"/);assert.match(s,/Diagnóstico de voz/);assert.match(s,/Teste de transcrição/);assert.match(s,/setDiagnostic\(false\);setTrace\(\{\}\)/);});

test("Android automatic recognition requires distinct consent and preserves offline default",()=>{const p=read(base+"java/com/financas/controle/FinanceVoicePlugin.java");const s=read("client/src/components/Batata.tsx");assert.match(p,/getBoolean\("androidAutomatic",false\)/);assert.match(s,/androidAutomatic:p.androidAutomatic===true/);assert.match(s,/poderá enviar áudio/);assert.match(s,/listen\(true,followAtStart,prefs.androidAutomatic\)/);});

test("automatic recognition retries transient failures and isolates conversation from alerts",()=>{const s=read("client/src/components/Batata.tsx");assert.match(s,/statusRef.current!=="idle"\|\|manualConversation\)\{append/);assert.match(s,/const follow=followAtStart;/);assert.match(s,/Reconectando o microfone automaticamente/);assert.doesNotMatch(s,/\+\+wakeErrors.current>=3/);});


test("manual conversation resumes only in the visible unlocked dialog and stops explicitly",()=>{
 const s=read("client/src/components/Batata.tsx");
 assert.match(s,/if\(!manualConversation\|\|!open\|\|!visible\|\|lockedRef.current\|\|wakeBusy\|\|status!=="idle"\)return/);
 assert.match(s,/statusRef.current==="idle"&&!lockedRef.current&&document.visibilityState==="visible"\)void mic\(true\)/);
 assert.match(s,/manualFailures.current\?800:250/);
 assert.match(s,/if\(!automatic\)\{manualFailures.current=0;setManualConversation\(true\)/);
 assert.match(s,/if\(!armed\|\|manualConversation\|\|!visible/);
 assert.match(s,/manualFailures.current>=3\)\{setManualConversation\(false\)/);
 assert.match(s,/if\(!shown\)\{setManualConversation\(false\)/);
 assert.match(s,/lockedRef.current=true;setManualConversation\(false\)/);
 assert.match(s,/if\(farewellRequested\(q\)\)\{setManualConversation\(false\)/);
});


test("offline voice fallback accepts manual questions and bounds model loading",()=>{
 const p=read(base+"java/com/financas/controle/FinanceVoicePlugin.java");
 const o=read(base+"java/com/financas/controle/OfflineBatata.java");
 assert.ok(p.includes('offline.listen(!Boolean.TRUE.equals(call.getBoolean("handsFree",false))'));
 assert.ok(p.includes('if(!automatic&&(text==null||text.trim().isEmpty()))'));
 assert.ok(o.includes('45000'));
 assert.ok(o.includes('batata|babata|ba tata|ba ta ta'));
 assert.ok(o.includes('onFinalResult(String json){main.post'));
});

test("a late Android callback cannot interrupt Vosk fallback for the same request",()=>{
 const plugin=read(base+"java/com/financas/controle/FinanceVoicePlugin.java");
 assert.match(plugin,/final SpeechRecognizer activeRecognizer=recognizer/);
 assert.match(plugin,/onError\(int e\).*listening==call&&recognizer==activeRecognizer/);
 assert.match(plugin,/onResults\(Bundle b\).*listening!=call\|\|recognizer!=activeRecognizer/);
});

test("Android bounds the wait for a final transcript after speech ends",()=>{
 const plugin=read(base+"java/com/financas/controle/FinanceVoicePlugin.java");
 assert.match(plugin,/onEndOfSpeech\(\)\{[\s\S]*?recognizer!=activeRecognizer[\s\S]*?main\.postDelayed\(timeout,3500\)/);
});

test("Android resumes a granted microphone request only in the foreground and bounds TTS startup",()=>{
 const plugin=read(base+"java/com/financas/controle/FinanceVoicePlugin.java");
 assert.match(plugin,/if\(isForeground\(\)\)\{startListening\(call\);return;\}/);
 assert.match(plugin,/handleOnResume[\s\S]*?startListening\(call\)/);
 assert.match(plugin,/cancelPermission[\s\S]*?permissionResumeCall=null/);
 assert.match(plugin,/main.postDelayed\(speechStartTimeout,8000\)/);
 assert.match(plugin,/onStart\(String id\).*main.removeCallbacks\(speechStartTimeout\)/);
});
