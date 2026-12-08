// Optional cloud intent classifier. No financial database payload is sent to the model.
const topics=["overview","expenses","card","invoice","personalInvoice","balance","salary","payments","categories","compare","annual","annualCompare","saving","commitment","future","missing","help","unknown","readonly"];
const validMonth=(m:unknown)=>typeof m==="string"&&/^(Janeiro|Fevereiro|Março|Abril|Maio|Junho|Julho|Agosto|Setembro|Outubro|Novembro|Dezembro) (19|20|21)\d{2}$/.test(m);
const schema={type:"object",properties:{topic:{type:"string",enum:topics},period:{type:"string"}},required:["topic","period"],additionalProperties:false};
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store"};
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{...cors,"Content-Type":"application/json"}});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers:cors});
 if(req.method!=="POST")return json({error:"Método inválido."},405);
 // No paid request is possible unless an administrator deliberately enables this.
 if(Deno.env.get("BATATA_AI_ENABLED")!=="true")return json({error:"IA online desativada."},503);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),key=Deno.env.get("BATATA_OPENAI_API_KEY"),model=Deno.env.get("BATATA_OPENAI_MODEL");
 if(!url||!anon||!service||!key||!model)return json({error:"IA não configurada."},503);
 try{
  const auth=req.headers.get("authorization")||"";if(!auth.startsWith("Bearer "))return json({error:"Acesso negado."},401);
  const user=await fetch(url+"/auth/v1/user",{headers:{Authorization:auth,apikey:anon},signal:AbortSignal.timeout(5000)});if(!user.ok)return json({error:"Acesso negado."},401);
  const uid=(await user.json()).id;
  const allowed=(Deno.env.get("BATATA_AI_ALLOWED_USERS")||"").split(",").map(s=>s.trim()).filter(Boolean);
  if(typeof uid!=="string"||!allowed.includes(uid))return json({error:"IA online não habilitada para esta conta."},403);
  const raw=await req.text();if(raw.length>4000)return json({error:"Pergunta muito longa."},413);
  const body=JSON.parse(raw);const q=body.question,selected=body.selected;
  if(typeof q!=="string"||!q.trim()||q.length>1000||!validMonth(selected))return json({error:"Pergunta inválida."},400);
  const previous=body.previous&&topics.includes(body.previous.topic)&&validMonth(body.previous.period)?{topic:body.previous.topic,period:body.previous.period}:null;
  // Durable global and per-user quota; fail closed if migration has not been installed.
  const quota=await fetch(url+"/rest/v1/rpc/reserve_batata_ai",{method:"POST",headers:{Authorization:"Bearer "+service,apikey:service,"Content-Type":"application/json"},body:JSON.stringify({p_user:uid}),signal:AbortSignal.timeout(5000)});
  if(!quota.ok||await quota.json()!==true)return json({error:"Limite de IA atingido ou indisponível."},429);
  const response=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},signal:AbortSignal.timeout(12000),body:JSON.stringify({model,store:false,max_output_tokens:300,instructions:"Classify Brazilian Portuguese financial requests. Return only the authorized topic and accounting month. No financial amounts, no SQL, no writes, no secrets. Use previous topic/month for follow-ups and selected month for current questions. Choose missing for unsupported fields (limits, installments, recurring expenses, actual due dates, accumulated balance). Choose readonly for writes and other accounts.",input:JSON.stringify({question:q,selected,previous}),text:{format:{type:"json_schema",name:"financial_intent",strict:true,schema}}})});
  if(!response.ok)return json({error:"Serviço de IA indisponível."},502);
  const data=await response.json();const text=data.output?.flatMap((x:any)=>x.content||[]).find((x:any)=>x.type==="output_text")?.text;
  const plan=JSON.parse(text||"null");
  if(!plan||!topics.includes(plan.topic)||!validMonth(plan.period))return json({error:"Resposta inválida."},502);
  return json({topic:plan.topic,period:plan.period});
 }catch{return json({error:"Não foi possível interpretar a pergunta."},503);}
});
