import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";

test("real rendered amount editor works at phone width without an editable field or system keyboard", async () => {
  const require = createRequire(import.meta.url);
  const esbuild = createRequire(require.resolve("vite/package.json"))("esbuild");
  const chrome = [process.env.CHROME_BIN, "google-chrome", "google-chrome-stable", "chromium", "chromium-browser"].filter(Boolean).map(name => spawnSync("which", [name], {encoding:"utf8"})).find(result => result.status === 0)?.stdout.trim();
  assert.ok(chrome, "Chrome or Chromium is required for the amount editor UI regression");
  const fixture = `
    import React from "react";
    import { createRoot } from "react-dom/client";
    import { flushSync } from "react-dom";
    import EntryAmountPad from "./client/src/components/EntryAmountPad";
    const root=createRoot(document.getElementById("editor"));
    let confirmed, cancels=0, instance=0;
    function check(ok,msg){if(!ok)throw Error(msg)}
    function mount(){flushSync(()=>root.render(<EntryAmountPad key={++instance} initialValue={10.9} onConfirm={v=>{confirmed=v}} onCancel={()=>{cancels++}}/>))}
    function click(label){const button=[...document.querySelectorAll("button")].find(b=>(b.getAttribute("aria-label")||b.textContent.trim())===label);check(button,"Missing button: "+label);flushSync(()=>button.click());}
    const display=()=>document.querySelector("output").textContent;
    try {
      mount(); check(display()==="R$ 10,90","Initial value");
      check(!document.querySelector("input,textarea,[contenteditable=true]"),"Native-keyboard trigger exists");
      const frame=document.getElementById("frame").getBoundingClientRect(), fields=document.querySelector(".edit-entry-fields").getBoundingClientRect(), footer=document.querySelector(".edit-entry-actions").getBoundingClientRect();
      check(footer.bottom <= frame.bottom+1 && footer.top>=fields.bottom-1,"Footer is outside visible frame");
      for(const b of document.querySelectorAll(".entry-amount-keys button")){const r=b.getBoundingClientRect();check(r.top>=fields.top-1 && r.bottom<=fields.bottom+1,"Key clipped at phone width");}
      for(const key of ["2","0","Vírgula","5","1","9"]) click(key);
      check(display()==="R$ 20,51","Replace value and cap decimal digits");
      click("Apagar último dígito");click("0");check(display()==="R$ 20,50","Backspace and cent correction");
      click("Confirmar valor");check(confirmed===20.5,"Incorrect confirmation");
      confirmed=undefined;mount();click("Limpar");click("Confirmar valor");check(confirmed===undefined && !!document.querySelector("[role=alert]"),"Empty amount accepted");
      for(const key of ["0","Vírgula","0","1"]) click(key);click("Confirmar valor");check(confirmed===0.01,"Single cent rejected");
      confirmed=undefined;mount();click("5");click("Voltar");check(cancels===1 && confirmed===undefined,"Cancel persisted a value");
      document.body.dataset.qa="passed";
    }catch(error){document.body.dataset.qa="failed";document.body.append(document.createTextNode(String(error)));}
  `;
  const {outputFiles}=await esbuild.build({stdin:{contents:fixture,loader:"tsx",resolveDir:process.cwd(),sourcefile:"entry-pad-qa.tsx"},bundle:true,write:false,platform:"browser",format:"iife",jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'}});
  const source=readFileSync("client/src/index.css","utf8");
  const section=source.indexOf("/* Histórico: o teclado reduz a área visível");
  assert.ok(section>=0);
  const css=source.slice(section);
  const dir=mkdtempSync(join(tmpdir(),"finance-amount-ui-"));
  try {
    const file=join(dir,"index.html");
    writeFileSync(file,'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif}button{font-family:inherit}.month-modal-actions{display:grid;grid-template-columns:1fr 1.35fr;gap:9px}.modal-cancel,.modal-confirm{min-height:44px}.field-label{font-size:13px}.sheet-app{--theme-background:#121212;--theme-card:#000;--theme-text:#fff;--theme-primary:#bd9af3}#frame{width:320px;height:430px;display:flex;align-items:center;justify-content:center}#editor{max-height:100%}'+css+'</style></head><body><div id="frame" class="sheet-app"><div id="editor" class="edit-entry-modal"></div></div><script>'+outputFiles[0].text.replace(/<\/script/gi,"<\\/script")+'</script></body></html>');
    const result=spawnSync(chrome,["--headless","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--disable-background-networking","--dump-dom","--virtual-time-budget=3000",pathToFileURL(file).href],{encoding:"utf8",timeout:45000,maxBuffer:4*1024*1024});
    assert.equal(result.status,0, result.error?.message || result.stderr.slice(-1000));
    assert.match(result.stdout,/data-qa="passed"/, result.stdout.slice(-1800));
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
