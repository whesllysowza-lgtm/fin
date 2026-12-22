import {Capacitor,registerPlugin} from "@capacitor/core";
const NativeAppearance=registerPlugin<{setSystemBars(options:{dark:boolean}):Promise<void>}>("FinanceAppearance");
export function setNativeSystemBars(dark:boolean){if(Capacitor.getPlatform()==="android")return NativeAppearance.setSystemBars({dark});return Promise.resolve();}
