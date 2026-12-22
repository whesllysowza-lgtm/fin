import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { normalizeDevicePalette, readDevicePalette, saveDevicePalette, presentationTokens, launcherTone, launcherTones, contrastRatio } from "../client/src/lib/presentationTheme.ts";

const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("device palette contains only colors and survives login, reload and broken storage",()=>{
 const p={start:"#270100",end:"#D51C15",angle:135};
 const store=new Map(),storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
 saveDevicePalette(storage,p);
 assert.deepEqual(readDevicePalette(storage),{start:"#270100",end:"#d51c15",angle:135});
 assert.deepEqual(Object.keys(JSON.parse([...store.values()][0])).sort(),["angle","end","start"]);
 assert.equal(readDevicePalette({getItem:()=>"{garbled"}).angle,135);
 assert.deepEqual(normalizeDevicePalette({start:"malicious",end:"#000",angle:360}),readDevicePalette({getItem:()=>null}));
 assert.equal(launcherTone(p),"Red");
 assert.equal(launcherTone({start:"#06543d",end:"#15966c",angle:135}),"Emerald");
 assert.equal(launcherTone({start:"#29074b",end:"#8e35e9",angle:135}),"Violet");
 for(const start of ["#000000","#ffffff","#9b69e3","#ff0000","#25f63c","#00eaff"]){
   const styles=presentationTokens({start,end:start,angle:180});
   assert.equal(styles["--gradient-start"],start);
   assert.ok(contrastRatio(styles["--palette-light-accent"],"#f5f7f7")>=4.5);
   assert.ok(contrastRatio(styles["--palette-dark-accent"],"#101010")>=4.5);
   assert.ok(contrastRatio(styles["--palette-button-start"],"#ffffff")>=4.5);
 }
});
test("launch aliases are one default, same activity and same logo artwork, no voice permission",()=>{
 const manifest=read("android/app/src/main/AndroidManifest.xml");
 const settings=read("android/app/src/main/java/com/financas/controle/LauncherAppearance.java");
 const app=read("client/src/pages/Home.tsx");
 const auth=read("client/src/components/AuthGate.tsx");
 const aliases=[...manifest.matchAll(/<activity-alias\b[\s\S]*?<\/activity-alias>/g)].map(m=>m[0]);
 assert.equal(aliases.length,launcherTones.length);
 assert.equal(aliases.filter(x=>x.includes('android:enabled="true"')).length,1);
 for(const tone of launcherTones){
   const alias=aliases.find(x=>x.includes('Launcher'+tone+'"'));assert.ok(alias,tone);
   assert.ok(alias.includes('android:targetActivity="com.financas.controle.MainActivity"'));
   const resource=tone==="Original"?"finance_premium_neutral":"finance_launcher_"+tone.toLowerCase();
   assert.ok(alias.includes('android:icon="@drawable/'+resource+'"'));
   assert.ok(alias.includes('android:roundIcon="@drawable/'+resource+'"'));
   const png=readFileSync(new URL("../android/app/src/main/res/drawable-nodpi/"+resource+".png",import.meta.url));
   assert.equal(png.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
   assert.equal(png.readUInt32BE(16),192);assert.equal(png.readUInt32BE(20),192);
 }
 assert.ok(settings.includes("setComponentEnabledSettings(settings)"));
 assert.ok(settings.includes("DONT_KILL_APP"));
 assert.doesNotMatch(manifest,/RECORD_AUDIO/);
 assert.doesNotMatch(app,/<Batata\b|finance-batata-alert|#9b69e3/);
 assert.match(app,/saveDevicePalette\(localStorage,chosen\)/);
 assert.match(auth,/palette-auth/);
 assert.match(auth,/palette-logo/);
 assert.match(auth,/premium-mobile-neutral\.png/);
 assert.match(app,/premium-mobile-neutral\.png/);
 assert.doesNotMatch(app,/cloudLoadError\|\|!userIdRef\.current\|\|showSettings\|\|!Capacitor/);
 assert.match(read("client/src/main.tsx"),/applyPresentationTheme\(document.documentElement, readDevicePalette\(localStorage\)\)/);
});
test("rendered login and dashboard accents match persisted palette in both modes",async()=>{
 const require=createRequire(import.meta.url),esbuild=createRequire(require.resolve("vite/package.json"))("esbuild");
 const chrome=[process.env.CHROME_BIN,"google-chrome","google-chrome-stable","chromium","chromium-browser"].filter(Boolean).map(name=>spawnSync("which",[name],{encoding:"utf8"})).find(result=>result.status===0)?.stdout.trim();
 assert.ok(chrome,"Chrome required for palette UI regression");
 const artwork=readFileSync(new URL("../client/public/icons/premium-mobile-neutral.png",import.meta.url)).toString("base64");
 const fixture=`
 import {applyPresentationTheme,presentationTokens,readDevicePalette,saveDevicePalette} from "./client/src/lib/presentationTheme";
 function check(ok,msg){if(!ok)throw Error(msg)}
 function color(hex){let i=document.createElement("i");i.style.color=hex;document.body.append(i);const c=getComputedStyle(i).color;i.remove();return c}
 (async()=>{try{
   const root=document.documentElement;
   const image=document.querySelector("#login-logo img");
   await image.decode();
   const canvas=document.createElement("canvas");canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
   const ctx=canvas.getContext("2d");ctx.drawImage(image,0,0);
   const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data;
   let darkPixels=0,lightPixels=0;
   for(let i=0;i<rgba.length;i+=4){check(rgba[i]===rgba[i+1]&&rgba[i]===rgba[i+2],"Original purple color remains in logo");if(rgba[i]<20)darkPixels++;if(rgba[i]>200)lightPixels++;}
   check(darkPixels>100&&lightPixels>100,"Logo lost dark background or highlights");
   for(const p of [{start:"#240000",end:"#d51c15",angle:135},{start:"#06543d",end:"#15966c",angle:90},{start:"#522099",end:"#d4a0ff",angle:180}]){
     saveDevicePalette(localStorage,p);applyPresentationTheme(root,readDevicePalette(localStorage));
     const tokens=presentationTokens(p);
     for(const dark of [false,true]){
       root.classList.toggle("dark",dark);
       const expected=color(tokens[dark?"--palette-dark-accent":"--palette-light-accent"]);
       const sync=getComputedStyle(document.querySelector("#sync"));
       const login=getComputedStyle(document.querySelector("#login"));
       const register=getComputedStyle(document.querySelector("#register"));
       const title=getComputedStyle(document.querySelector("#kicker"));
       const logo=getComputedStyle(document.querySelector("#login-logo"));
       check(sync.borderTopColor===expected,"Sync border mismatch: "+sync.borderTopColor+" vs "+expected);
       check(title.color===expected,"Login label mismatch");
       check(login.backgroundImage===register.backgroundImage&&login.backgroundImage.includes("linear-gradient"),"Login and dashboard buttons use different gradient");
       check(logo.backgroundImage.includes("linear-gradient"),"Logo not tinted");
       check(getComputedStyle(document.querySelector("#login-logo img")).mixBlendMode==="luminosity","Neutral artwork is not blended");
       check(getComputedStyle(document.querySelector("#negative")).backgroundImage!==register.backgroundImage,"Semantic negative balance lost");
     }
   }
   document.body.dataset.qa="passed";
 }catch(error){document.body.dataset.qa="failed";document.body.append(document.createTextNode(String(error)));}})();
 `;
 const {outputFiles}=await esbuild.build({stdin:{contents:fixture,loader:"ts",resolveDir:process.cwd()},bundle:true,write:false,platform:"browser",format:"iife"});
 const css=read("client/src/index.css").replace(/^@import[^;]*;\s*/gm,"")+"\n"+read("client/src/aurora.css")+"\n*{transition:none!important;animation:none!important}";
 const markup='<main class="auth-screen violet-auth palette-auth"><section class="auth-card"><span class="auth-logo palette-logo" id="login-logo"><img alt="" src="data:image/png;base64,'+artwork+'"></span><span class="modal-kicker" id="kicker">FINANÇAS PREMIUM</span><form class="auth-form"><button id="login" type="submit">Entrar</button></form></section></main><div class="sheet-app aurora-app"><button id="sync" style="border:1px solid var(--theme-primary)">Sincronizar</button><button id="register" class="register-button">Registrar</button><div id="negative" class="aurora-hero aurora-negative">Saldo negativo</div></div>';
 const dir=mkdtempSync(join(tmpdir(),"finance-palette-qa-"));
 try{
   const file=join(dir,"index.html");
   writeFileSync(file,'<!doctype html><html lang="pt-BR" class="android-native"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style></head><body>'+markup+'<script>'+outputFiles[0].text.replace(/<\/script/gi,"<\\/script")+'</script></body></html>');
   const result=spawnSync(chrome,["--headless","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--disable-background-networking","--dump-dom","--virtual-time-budget=2000",pathToFileURL(file).href],{encoding:"utf8",timeout:45000,maxBuffer:4*1024*1024});
   assert.equal(result.status,0,result.error?.message||result.stderr.slice(-1000));
   assert.match(result.stdout,/data-qa="passed"/,result.stdout.slice(-2500));
 }finally{rmSync(dir,{recursive:true,force:true});}
});
