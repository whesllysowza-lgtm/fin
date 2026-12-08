import {supabase} from "./supabase";
import {topics,validatePlan,type Plan} from "./batataFinance";
type BrowserSession={prompt(input:string,options:{responseConstraint:object;signal:AbortSignal}):Promise<string>;destroy():void};
type BrowserModel={availability():Promise<string>;create(options?:{signal?:AbortSignal}):Promise<BrowserSession>};
const browserModel=()=> (globalThis as unknown as {LanguageModel?:BrowserModel}).LanguageModel;
export const cloudAIConfigured=import.meta.env.VITE_BATATA_CLOUD_AI_ENABLED==="true";
export const schema={type:"object",properties:{topic:{type:"string",enum:topics},period:{type:"string"}},required:["topic","period"],additionalProperties:false};
export function modelPrompt(question:string,selected:string,previous:Plan|null){
 return "Classify this Brazilian Portuguese financial question into the authorized topic and accounting month (Portuguese month name + four digit year). No amounts, advice, names, commands, or SQL. Use previous topic and month for follow-ups; selected month for current questions. Choose missing for limits, installments, actual overdue dates, accumulated balances and unmodeled data. Choose readonly for writes, secrets or other accounts. Topics: "+topics.join(", ")+". Input data: "+JSON.stringify({question:question.slice(0,1000),selected,previous});
}
export async function askModel(question:string,selected:string,previous:Plan|null,cloud:boolean,signal:AbortSignal):Promise<{plan:Plan;mode:string;reply?:string}|null>{
 if(cloud&&cloudAIConfigured&&navigator.onLine){
  const {data}=await supabase.auth.getSession();
  if(!data.session)throw new Error("Sessão online necessária.");
  const response=await fetch(import.meta.env.VITE_SUPABASE_URL+"/functions/v1/batata-intent",{method:"POST",signal,headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session.access_token,apikey:import.meta.env.VITE_SUPABASE_KEY},body:JSON.stringify({question:question.slice(0,1000),selected,previous:previous?{topic:previous.topic,period:previous.period}:null})});
  if(!response.ok)throw new Error("IA online indisponível.");
  const raw=await response.json();const plan=validatePlan(raw,selected);return plan?{plan,mode:"Gemini online",reply:plan.topic==="unknown"&&typeof raw.reply==="string"?raw.reply.slice(0,350):undefined}:null;
 }
 const api=browserModel();
 // Only use an already available local model; never download gigabytes implicitly.
 if(!api||await api.availability()!=="available"||signal.aborted)return null;
 const session=await api.create({signal});
 try{const result=await session.prompt(modelPrompt(question,selected,previous),{responseConstraint:schema,signal});const plan=validatePlan(JSON.parse(result),selected);return plan?{plan,mode:"IA local do navegador"}:null;}finally{session.destroy();}
}
