import {Capacitor,registerPlugin} from "@capacitor/core";
import type {LauncherTone} from "./presentationTheme";
const NativeAppearance=registerPlugin<{setLauncherIcon(options:{tone:LauncherTone}):Promise<void>;setSystemBars(options:{dark:boolean}):Promise<void>}>("FinanceAppearance");
export function setLauncherTone(tone:LauncherTone){if(Capacitor.getPlatform()==="android")return NativeAppearance.setLauncherIcon({tone});return Promise.resolve();}
export function setNativeSystemBars(dark:boolean){if(Capacitor.getPlatform()==="android")return NativeAppearance.setSystemBars({dark});return Promise.resolve();}
