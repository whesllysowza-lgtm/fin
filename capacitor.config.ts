import type { CapacitorConfig } from "@capacitor/cli";
const config: CapacitorConfig = {
 appId:"com.financas.controle",
 appName:"Finanças Premium",
 webDir:"dist",
 server:{url:"https://fin-eight-gules.vercel.app",cleartext:false},
 android:{allowMixedContent:false,webContentsDebuggingEnabled:false},
};
export default config;
