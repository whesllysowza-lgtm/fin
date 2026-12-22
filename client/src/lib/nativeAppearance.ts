import {Capacitor,registerPlugin} from "@capacitor/core";
import type {LauncherTone} from "./presentationTheme";
const NativeAppearance=registerPlugin<{setLauncherIcon(options:{tone:LauncherTone}):Promise<void>;setSystemBars(options:{dark:boolean}):Promise<void>}>("FinanceAppearance");
// Serialize rapid palette changes so the most recent selection always wins.
let launcherQueue:Promise<void>=Promise.resolve();
export function setLauncherTone(tone:LauncherTone):Promise<void>{
  if(Capacitor.getPlatform()!=="android")return Promise.resolve();
  const next=launcherQueue.then(()=>NativeAppearance.setLauncherIcon({tone}));
  launcherQueue=next.catch(()=>{});
  return next;
}
export function setNativeSystemBars(dark:boolean){if(Capacitor.getPlatform()==="android")return NativeAppearance.setSystemBars({dark});return Promise.resolve();}
