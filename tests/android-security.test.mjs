import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(p)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const base="android/app/src/main/";
test("FileProvider shares only the private APK update directory",()=>{
 const paths=read(base+"res/xml/file_paths.xml");
 assert.match(paths,/<cache-path name="finance_updates" path="finance-updates\/"\s*\/>/);
 assert.equal((paths.match(/<(?:cache-path|external-path|files-path|root-path|external-files-path|external-cache-path|external-media-path)\b/g)||[]).length,1);
 assert.match(read(base+"java/com/financas/controle/FinanceUpdatePlugin.java"),/new File\(getContext\(\).getCacheDir\(\),"finance-updates"\)/);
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
