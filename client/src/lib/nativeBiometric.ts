import { registerPlugin } from "@capacitor/core";
export const FinanceBiometric = registerPlugin<{
 status():Promise<{available:boolean;userId:string}>;
 authenticate(options:{userId:string;enroll:boolean}):Promise<void>;
 disable():Promise<void>;
}>("FinanceBiometric");
