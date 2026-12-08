import {registerPlugin} from "@capacitor/core";
export const NativeReminder=registerPlugin<{permission():Promise<{granted:boolean}>;configure(options:{enabled:boolean;day:number;hour:number;minute:number}):Promise<{granted:boolean}>;test():Promise<void>;settings():Promise<void>}>("FinanceReminder");
