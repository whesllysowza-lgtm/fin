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
 const plugin=read("android/app/src/main/java/com/financas/controle/FinanceAppearancePlugin.java");
 const app=read("client/src/pages/Home.tsx");
 const auth=read("client/src/components/AuthGate.tsx");
 const aliases=[...manifest.matchAll(/<activity-alias\b[\s\S]*?<\/activity-alias>/g)].map(m=>m[0]);
 assert.equal(aliases.length,launcherTones.length+2);
 const discoverable=aliases.filter(x=>x.includes("android.intent.category.LAUNCHER"));
 assert.equal(discoverable.length,1);
 assert.ok(discoverable[0].includes('LauncherPremiumPetrol"'));
 assert.ok(discoverable[0].includes('android:enabled="true"'));
 for(const alias of aliases){
   assert.ok(alias.includes('android:targetActivity="com.financas.controle.MainActivity"'));
   assert.ok(alias.includes('android:icon="@mipmap/ic_financas_petroleo"'));
   assert.ok(alias.includes('android:roundIcon="@mipmap/ic_financas_petroleo"'));
 }
 for(const tone of [...launcherTones,"Premium"]){
   const alias=aliases.find(x=>x.includes('Launcher'+tone+'"'));assert.ok(alias,tone);
   assert.doesNotMatch(alias,/android.intent.category.LAUNCHER/);
 }
 const nativeLogo=readFileSync(new URL("../android/app/src/main/res/drawable-nodpi/finance_premium_petrol.png",import.meta.url));
 const identity=readFileSync(new URL("../android/app/src/main/res/mipmap-nodpi/ic_financas_petroleo.png",import.meta.url));
 assert.ok(identity.equals(nativeLogo));
 const adaptive=read("android/app/src/main/res/mipmap-anydpi-v26/ic_financas_petroleo.xml");
 assert.ok(adaptive.includes("<adaptive-icon") && adaptive.includes("@color/finance_icon_background") && adaptive.includes("@drawable/finance_icon_foreground"));
 const foreground=read("android/app/src/main/res/drawable-v26/finance_icon_foreground.xml");
 assert.ok(foreground.includes("@drawable/finance_premium_petrol"));
 assert.ok(read("android/app/src/main/res/values/finance_brand.xml").includes("#00545A"));
 for(const tag of ["application","activity"]){
   const opening=manifest.split("<"+tag)[1].split(">")[0];
   for(const key of ["icon","roundIcon","logo"])assert.ok(opening.includes('android:'+key+'="@mipmap/ic_financas_petroleo"'));
 }
 const webLogo=readFileSync(new URL("../client/public/icons/premium-mobile.jpg",import.meta.url));
 assert.equal(nativeLogo.subarray(0,4).toString("hex"),"89504e47");
 assert.equal(webLogo.subarray(0,2).toString("hex"),"ffd8");
 assert.doesNotMatch(plugin,/LauncherAppearance\.select|setComponentEnabledSetting/);
 assert.doesNotMatch(manifest,/RECORD_AUDIO/);
 assert.doesNotMatch(app,/<Batata\b|finance-batata-alert|#9b69e3/);
 assert.match(app,/saveDevicePalette\(localStorage,chosen\)/);
 assert.match(auth,/palette-auth/);
 assert.match(auth,/palette-logo/);
 assert.match(auth,/premium-mobile\.jpg/);
 assert.match(app,/premium-mobile\.jpg/);
 assert.doesNotMatch(app,/setLauncherTone\(|launcherTone\(/);
 assert.doesNotMatch(app,/premium-mobile-neutral/);
 assert.match(read("client/src/main.tsx"),/applyPresentationTheme\(document.documentElement, readDevicePalette\(localStorage\)\)/);
});
test("rendered login and dashboard accents match persisted palette in both modes",async()=>{
 const require=createRequire(import.meta.url),esbuild=createRequire(require.resolve("vite/package.json"))("esbuild");
 const chrome=[process.env.CHROME_BIN,"google-chrome","google-chrome-stable","chromium","chromium-browser"].filter(Boolean).map(name=>spawnSync("which",[name],{encoding:"utf8"})).find(result=>result.status===0)?.stdout.trim();
 assert.ok(chrome,"Chrome required for palette UI regression");
 const artwork=readFileSync(new URL("../client/public/icons/premium-mobile.jpg",import.meta.url)).toString("base64");
 const launcher=readFileSync(new URL("../android/app/src/main/res/drawable-nodpi/finance_premium_petrol.png",import.meta.url)).toString("base64");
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
   const nativeImage=new Image();
   nativeImage.src="data:image/png;base64,${launcher}";
   await nativeImage.decode();
   ctx.clearRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(nativeImage,0,0,canvas.width,canvas.height);
   const native=ctx.getImageData(0,0,canvas.width,canvas.height).data;
   let purple=0,petrol=0,silver=0,diff=0,count=0;
   for(let i=0;i<rgba.length;i+=4){
     if(native[i+3]<250)continue;
     count++;
     const [r,g,b]=[rgba[i],rgba[i+1],rgba[i+2]];
     if(b>g+20&&r>g+12)purple++;
     if(g>r+40&&b>r+40&&Math.abs(g-b)<30)petrol++;
     if(Math.min(r,g,b)>190)silver++;
     diff+=Math.abs(r-native[i])+Math.abs(g-native[i+1])+Math.abs(b-native[i+2]);
   }
   check(count>canvas.width*canvas.height*.8 && diff/count<18,"Launcher and login artwork differ");
   check(purple<count*.01 && petrol>count*.45 && silver>count*.1,"Expected petrol and silver logo");
   const view=document.createElement("div");
   view.className="sheet-app aurora-app";
   document.body.append(view);
   view.innerHTML='<section class="register-view"><form class="register-card"><div class="expense-section"><h2>Dados da compra</h2><label class="field-label">Pessoa<input class="sheet-input" value="Wesly"></label><label class="field-label">Origem<input class="sheet-input" value="Cartão"></label><label class="field-label">Nome da compra<input class="sheet-input" placeholder="Ex.: Netflix ou Shopee"></label><label class="field-label">Tipo de compra<select class="sheet-input"><option>Compras online</option></select></label><div class="payment-frequency"><div><button>Única</button><button>Parcelada</button><button>Assinatura</button></div></div></div></form></section>';
   for(const width of [300,340,392]){
     view.style.width=width+"px";
     const form=view.querySelector("form");
     check(form.scrollWidth<=form.clientWidth+1,"Form overflow at "+width);
     for(const button of form.querySelectorAll("button"))check(button.scrollWidth<=button.clientWidth+1,"Clipped repetition at "+width);
     check(form.querySelector("select").clientWidth>width*.7,"Category field too narrow");
   }
   view.remove();
   for(const p of [{start:"#08756f",end:"#08756f",angle:135},{start:"#240000",end:"#d51c15",angle:135},{start:"#06543d",end:"#15966c",angle:90},{start:"#522099",end:"#d4a0ff",angle:180}]){
     saveDevicePalette(localStorage,p);applyPresentationTheme(root,readDevicePalette(localStorage));
     const tokens=presentationTokens(p.start==="#522099"?{start:"#08756f",end:"#08756f",angle:135}:p);
     for(const dark of [false,true]){
       root.classList.toggle("dark",dark);
       for(const selector of ["body",".auth-screen.palette-auth",".sheet-app.aurora-app"]){
         const bg=getComputedStyle(document.querySelector(selector));
         check(bg.backgroundColor===color(dark?"#000000":"#f0f5f6")&&bg.backgroundImage==="none","Unexpected canvas color "+selector+" "+bg.backgroundColor);
       }
       const expected=color(tokens[dark?"--palette-dark-accent":"--palette-light-accent"]);
       const sync=getComputedStyle(document.querySelector("#sync"));
       const login=getComputedStyle(document.querySelector("#login"));
       const register=getComputedStyle(document.querySelector("#register"));
       const title=getComputedStyle(document.querySelector("#kicker"));
       const logo=getComputedStyle(document.querySelector("#login-logo"));
       check(sync.borderTopColor===expected,"Sync border mismatch: "+sync.borderTopColor+" vs "+expected);
       for(const item of document.querySelectorAll(".fh button,.fh p")){
         check(getComputedStyle(item).backgroundImage===register.backgroundImage,"Invoice hub accent drifted: "+item.textContent);
       }
       const bar=getComputedStyle(document.querySelector(".fh progress"));
       check(bar.appearance==="none"&&bar.color===expected,"Invoice progress does not use the active palette");
       check(title.color===expected,"Login label mismatch");
       check(login.backgroundImage===register.backgroundImage&&login.backgroundImage.includes("linear-gradient"),"Login and dashboard buttons use different gradient");
       for(const id of ["login-logo","dashboard-logo","preview-logo"]){
         const icon=document.getElementById(id),container=getComputedStyle(icon),art=getComputedStyle(icon.querySelector("img"));
         check(art.mixBlendMode==="normal"&&art.filter==="none"&&art.opacity==="1","Original logo tinted in "+id);
         check(container.backgroundImage==="none"&&container.borderTopWidth==="0px","Palette leaked into logo frame "+id);
       }
       check(getComputedStyle(document.querySelector("#negative")).backgroundImage!==register.backgroundImage,"Semantic negative balance lost");
     }
   }
   document.body.dataset.qa="passed";
 }catch(error){document.body.dataset.qa="failed";document.body.append(document.createTextNode(String(error)));}})();
 `;
 const {outputFiles}=await esbuild.build({stdin:{contents:fixture,loader:"ts",resolveDir:process.cwd()},bundle:true,write:false,platform:"browser",format:"iife"});
 const css=read("client/src/index.css").replace(/^@import[^;]*;\s*/gm,"")+"\n"+read("client/src/components/financeHub.css")+"\n"+read("client/src/aurora.css")+"\n*{transition:none!important;animation:none!important}";
 const markup='<main class="auth-screen violet-auth palette-auth"><section class="auth-card"><span class="auth-logo palette-logo" id="login-logo"><img alt="" src="data:image/jpeg;base64,'+artwork+'"></span><span class="modal-kicker" id="kicker">FINANÇAS PREMIUM</span><form class="auth-form"><button id="login" type="submit">Entrar</button></form></section></main><div class="sheet-app aurora-app"><span class="sheet-logo palette-logo" id="dashboard-logo"><img alt="" src="data:image/jpeg;base64,'+artwork+'"></span><span class="palette-logo-preview" id="preview-logo"><img alt="" src="data:image/jpeg;base64,'+artwork+'"></span><button id="sync" style="border:1px solid var(--theme-primary)">Sincronizar</button><button id="register" class="register-button">Registrar</button><section class="fh"><nav><button aria-pressed="true">Parcelas</button></nav><button class="fh-primary">Salvar</button><p role="status">Conferido</p><progress max="3" value="1"></progress></section><div id="negative" class="aurora-hero aurora-negative">Saldo negativo</div></div>';
 const dir=mkdtempSync(join(tmpdir(),"finance-palette-qa-"));
 try{
   const file=join(dir,"index.html");
   writeFileSync(file,'<!doctype html><html lang="pt-BR" class="android-native"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style></head><body>'+markup+'<script>'+outputFiles[0].text.replace(/<\/script/gi,"<\\/script")+'</script></body></html>');
   const result=spawnSync(chrome,["--headless","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--disable-background-networking","--dump-dom","--virtual-time-budget=2000",pathToFileURL(file).href],{encoding:"utf8",timeout:45000,maxBuffer:4*1024*1024});
   assert.equal(result.status,0,result.error?.message||result.stderr.slice(-1000));
   assert.match(result.stdout,/data-qa="passed"/,result.stdout.slice(-2500));
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("Every install manifest and shortcut points at the petrol PNG files",()=>{
 for(const name of ["manifest",...["wallet","chart","coin","piggy"].map(id=>"manifests/finance-"+id)]){
   const m=JSON.parse(read("client/public/"+name+".webmanifest"));
   assert.equal(m.background_color,"#000000");
   assert.equal(m.theme_color,"#000000");
   assert.ok(m.icons.some(icon=>icon.purpose==="maskable"));
   for(const icon of [...m.icons,...(m.shortcuts||[]).flatMap(s=>s.icons)]){
     assert.ok(icon.src.startsWith("/icons/premium-petrol-web-"));
     assert.ok(read("client/public/sw.js").includes(icon.src));
     const png=readFileSync(new URL("../client/public"+icon.src,import.meta.url));
     assert.equal(png.readUInt32BE(16)+"x"+png.readUInt32BE(20),icon.sizes);
   }
 }
});

test("retired presets fall back to petrol while custom pairs survive",()=>{
 const load=(start,end)=>readDevicePalette({getItem:()=>JSON.stringify({start,end,angle:90})});
 for(const pair of ["56309a9462ce","29074b8e35e9","3d0b78b96bff","19082f7539cb","522099d4a0ff"]){
   assert.deepEqual(load("#"+pair.slice(0,6),"#"+pair.slice(6)),{start:"#08756f",end:"#08756f",angle:135});
 }
 assert.deepEqual(load("#522099","#011234"),{start:"#522099",end:"#011234",angle:90});
});
test("retired Android launcher images use approved artwork",()=>{
 const bytes=path=>readFileSync(new URL("../"+path,import.meta.url));
 for(const path of ["android/app/src/main/res/drawable-nodpi/finance_premium_logo.jpg","android/app/src/main/res/drawable-nodpi/finance_premium_launcher_original.jpg"]){
   assert.ok(bytes(path).equals(bytes("client/public/icons/premium-mobile.jpg")));
 }
 assert.doesNotMatch(read("client/src/aurora.css")+read("client/public/icons/finance-coin.svg"),/#(?:572aa1|793bd2|b28aff|7652b8|8773ff|29074b|522099)/i);
});
