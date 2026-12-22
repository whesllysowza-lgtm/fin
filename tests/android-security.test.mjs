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

test("voice assistant is removed from the shipped application and microphone permission is absent",()=>{
 const home=read("client/src/pages/Home.tsx");
 const manifest=read(base+"AndroidManifest.xml");
 const activity=read(base+"java/com/financas/controle/MainActivity.java");
 const gradle=read("android/app/build.gradle");
 assert.doesNotMatch(home,/<Batata\b|finance-batata-alert|import Batata/);
 assert.doesNotMatch(manifest,/RECORD_AUDIO|RecognitionService|TTS_SERVICE/);
 assert.doesNotMatch(activity,/FinanceVoicePlugin/);
 assert.doesNotMatch(gradle,/vosk-android|net\.java\.dev\.jna/);
 assert.match(activity,/registerPlugin\(FinanceAppearancePlugin.class\)/);
});
