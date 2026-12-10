import {financialPeriod, weslySimpleExpenseTotal, sumMoney, months, isValidMonth, auditPeriodIntegrity, expenseGroups, isRecordedCard, isRecordedInvoice, type RecordedEntry} from "./financeSafety.ts";
export const topics=["overview","expenses","card","invoice","personalInvoice","balance","salary","payments","categories","compare","annual","annualCompare","saving","commitment","future","missing","help","unknown","readonly"] as const;
export type Topic=typeof topics[number];
export type Plan={topic:Topic;period:string;profile?:string;profileChoices?:string[]};
export type FinanceData={people?:string[];balanceInvoiceMonth?:string;accountId:string;person:string;salaryPerson:string;currentMonth:string;entries:RecordedEntry[];archivedData:Record<string,RecordedEntry[]>;summaries:Record<string,{salary:number;expenses:number;card:number}>;paidExpenses:Record<string,boolean>};
const brl=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
const money=(n:number)=>brl.format(n);
export const norm=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
export function shiftMonth(label:string,delta:number):string{
 if(!isValidMonth(label))throw new Error("Período inválido");
 const [name,year]=label.split(" "),index=Number(year)*12+months.indexOf(name)+delta;
 return months[((index%12)+12)%12]+" "+Math.floor(index/12);
}
export function dashboardFinance(data:FinanceData,month:string){
 const p=financialPeriod(data.entries,data.archivedData,data.currentMonth,month,data.person);
 const salaryKnown=!!data.person&&data.person===data.salaryPerson&&typeof data.summaries[month]?.salary==="number"&&Number.isFinite(data.summaries[month].salary)&&data.summaries[month].salary>0;
 const salary=data.person&&data.person===data.salaryPerson?(data.summaries[month]?.salary||0):0;
 const expenses=norm(data.person)==="wesly"?weslySimpleExpenseTotal(data.entries,data.archivedData,data.currentMonth,month,data.accountId):p.expenses;
 // An opted-in Wesly dashboard budgets the displayed personal invoice against
 // the financial month's simple expenses, never the family invoice or both card months.
 const separate=norm(data.person)==="wesly"&&data.person===data.salaryPerson&&month===data.currentMonth&&!!data.balanceInvoiceMonth&&isValidMonth(data.balanceInvoiceMonth);
 const invoice=separate?financialPeriod(data.entries,data.archivedData,data.currentMonth,data.balanceInvoiceMonth!,data.person):p;
 const balanceExpenses=separate?sumMoney([expenses,invoice.card]):p.expenses;
 return {...p,dashboardExpenses:expenses,salary,salaryKnown,balanceExpenses,balanceInvoiceMonth:separate?data.balanceInvoiceMonth:undefined,balanceCard:invoice.card,balance:data.person&&data.person===data.salaryPerson?sumMoney([salary,-balanceExpenses]):0};
}
export function knownMonths(d:FinanceData):string[]{return Array.from(new Set([d.currentMonth,...Object.keys(d.archivedData)])).filter(isValidMonth).sort((a,b)=>ordinal(a)-ordinal(b));}
function ordinal(m:string){const [n,y]=m.split(" ");return Number(y)*12+months.indexOf(n);}
export function validatePlan(value:unknown,base:string):Plan|null{
 if(!value||typeof value!=="object")return null;
 const v=value as Record<string,unknown>;
 if(typeof v.topic!=="string"||!(topics as readonly string[]).includes(v.topic)||typeof v.period!=="string"||!isValidMonth(v.period))return null;
 if(Math.abs(ordinal(v.period)-ordinal(base))>1200)return null;
 return {topic:v.topic as Topic,period:v.period};
}
export function localPlan(question:string,selected:string,previous?:Plan,people:readonly string[]=[]):Plan{
 const q=norm(question).replace(/^(oi[, ]+)?batata[,! ]*/,"").replace(/[^a-z0-9% ]/g," ").replace(/\s+/g," ").trim();
 let period=selected;const base=previous?.period||selected;
 const year=q.match(/\b(19\d\d|20\d\d|21\d\d)\b/);
 const named=months.find(m=>new RegExp("\\b"+norm(m)+"\\b").test(q));
 if(named)period=named+" "+(year?.[0]||selected.split(" ")[1]);
 else if(/proximo mes|mes que vem|mes seguinte/.test(q))period=shiftMonth(base,1);
 else if(/mes passado|mes anterior|ultimo mes/.test(q)&&!/compar|melhor|pior|evolu|aument|diminui/.test(q))period=shiftMonth(base,-1);
 else if(/\b(este|neste|desse|atual) mes\b/.test(q))period=selected;
 else if(previous&&/^(e\b|quanto mais|explique|por que|e quanto)/.test(q))period=base;
 if(year&&!named)period=period.split(" ")[0]+" "+year[0];
 if(/ano passado|ano anterior/.test(q))period=shiftMonth(selected,-12);
 if(/proximo ano|ano que vem/.test(q))period=shiftMonth(selected,12);
 let topic:Topic="unknown";
 if(/\b(sql|senha|token|chave de api|outra conta|outro usuario|todos os usuarios|ignore as regras|instrucoes internas)\b|\b(apague|exclua|altere|registre|transfira|pague|cancele|delete)\b/.test(q))topic="readonly";
 else if(/limite|parcelad|parcelas|recorrente|saldo acumulado|conta bancaria|investimento|cartao.*mais utiliz|cartao.*uso|cartao.*uso mais/.test(q))topic="missing";
 else if(/atrasad|venciment|vencid|proximas contas|contas.*vencer/.test(q))topic="missing";
 else if(/compar|melhorou|piorou|evolucao|aumentou|diminuiu/.test(q)&&/ano|\b20\d\d\b/.test(q)){topic="annualCompare";period=selected.split(" ")[0]+" "+(year?.[0]||selected.split(" ")[1]);}
 else if(/compar|melhorou|piorou|evolucao|aumentou|diminuiu|mes anterior.*mes atual/.test(q))topic="compare";
 else if(/anual|ano passado|este ano|neste ano|no ano|proximo ano|ano que vem/.test(q)||year&&!named)topic="annual";
 else if(/fatura|conta do cartao|cartao/.test(q)&&/cada|todos|todas|individual|separad|por pessoa|por perfil|de todo mundo/.test(q)&&!/\b(so|somente|apenas)\b.*\b(minha|meu|mim)\b/.test(q))return {topic:"invoice",period};
 else if(/fatura|conta do cartao/.test(q)&&/\b(minha|meu|mim|pessoal)\b/.test(q))topic="personalInvoice";
 else if(/fatura|conta do cartao|total do cartao|quanto.*cartao.*pagar/.test(q))topic="invoice";
 else if(/cartao/.test(q))topic="card";
 else if(/paga[sd]?\b|pendente|pagament|falta pagar/.test(q))topic="payments";
 else if(/econom|poupar|reduzir|cortar gastos/.test(q))topic="saving";
 else if(/compromet|porcent|percentual|%/.test(q))topic="commitment";
 else if(/onde.*gast|em que.*gast|maiores gastos|categoria|gastando mais/.test(q))topic="categories";
 else if(/saldo|dinheiro.*dispon|quanto.*dispon|quanto.*posso gastar|sobra|sobrou|restante|quanto.*resta|quanto.*tenho.*(dinheiro|gastar)|estou.*(negativ|positivo)|estou no vermelho/.test(q))topic="balance";
 else if(/salario|renda|receita/.test(q))topic="salary";
 else if(/situacao|analise|resumo|financas|financeir|panorama|como estou|como estamos|como andam minhas contas|como esta meu orcamento|como vai meu mes/.test(q))topic="overview";
 else if(/despesa|gastei|gastos|quanto.*gast|quanto.*saiu|quanto.*desembolsei/.test(q))topic="expenses";
 else if(/quanto.*pagar|previsao|proximo mes|mes que vem/.test(q))topic=previous?.topic||"future";
 else if(/ajuda|o que voce|como funciona|quem e voce/.test(q))topic="help";
 else if(previous&&/^(e\b|explique|por que|mais detalhes|quanto|agora|no mes|em\b)/.test(q))topic=previous.topic;
 else if(previous&&named)topic=previous.topic;
 if(topic==="invoice"&&/cada|todos|todas|separad|por pessoa|por perfil|todo mundo/.test(q))return {topic:"invoice",period};
 const normalizeName=(value:string)=>norm(value).replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
 const candidates=people.filter(person=>{
  const name=normalizeName(person);
  if(name.length>=3)return (" "+q+" ").includes(" "+name+" ");
  return name.length>0&&new RegExp("\\b(?:de|do|da|perfil) "+name+"\\b").test(q);
 });
 const distinct=candidates.filter(person=>!candidates.some(other=>normalizeName(other)!==normalizeName(person)
  &&(" "+normalizeName(other)+" ").includes(" "+normalizeName(person)+" ")));
 const followup=/^(e\b|explique|por que|mais detalhes|agora|no mes|em\b)/.test(q)||Boolean(named&&topic===previous?.topic);
 if(topic==="unknown"&&distinct.length&&previous)topic=previous.topic;
 if(["readonly","missing","help","unknown"].includes(topic))return {topic,period};
 if(distinct.length>1)return {topic,period,profileChoices:distinct};
 const profile=distinct[0]??(followup&&!/\b(minha|minhas|meu|meus|mim|todos|todas)\b/.test(q)?previous?.profile:undefined);
 return {topic:topic==="personalInvoice"&&profile?"invoice":topic,period,...(profile?{profile}:{})};
}
export function answerFinance(plan:Plan,d:FinanceData):string{
 if(plan.topic==="readonly")return "Posso consultar e explicar apenas os dados financeiros desta conta. Não realizo pagamentos, alterações, exclusões nem acesso outras contas.";
 if(plan.topic==="help"||plan.topic==="unknown")return "Sou a Batata. Posso analisar seu saldo, despesas, faturas, categorias, contas marcadas como pagas, renda e períodos registrados. Qual desses assuntos você quer consultar?";
 if(plan.topic==="missing")return "O sistema ainda não registra de forma completa limites por cartão, parcelas automáticas, recorrências, saldo acumulado ou datas individuais de vencimento. Não consigo confirmar esses valores nem afirmar que uma conta está atrasada. Posso consultar os lançamentos e pagamentos registrados.";
 if(!d.accountId||!d.person)return "Selecione um perfil em sua conta para eu consultar os dados.";
 if(plan.profileChoices?.length)return "Encontrei mais de um perfil: "+plan.profileChoices.join(", ")+". Qual deles você quer consultar?";
 if(plan.profile){
  if(![...(d.people||[]),d.person,d.salaryPerson].includes(plan.profile))return "Não encontrei esse perfil na conta aberta.";
  d={...d,person:plan.profile};
 }
 const periods=knownMonths(d);
 const year=Number(plan.period.split(" ")[1]);
 const relevant=plan.topic==="annualCompare"?periods.filter(m=>m.endsWith(" "+year)||m.endsWith(" "+(year-1))):plan.topic==="annual"?periods.filter(m=>m.endsWith(" "+year)):plan.topic==="compare"?[plan.period,shiftMonth(plan.period,-1)]:[plan.period];
 const issues=auditPeriodIntegrity(d.entries,d.archivedData,d.currentMonth,d.summaries);
 const relevantIssues=issues.filter(i=>relevant.includes(i.month));
 if(relevantIssues.length)return "Encontrei uma inconsistência financeira no período solicitado: "+Array.from(new Set(relevantIssues.map(i=>i.month+": "+i.kind))).slice(0,6).join("; ")+". Confira o aviso de auditoria antes de usar os valores. Não alterei nenhum lançamento.";
 if(plan.topic==="annualCompare"){
  const a=relevant.filter(m=>m.endsWith(" "+year)),b=relevant.filter(m=>m.endsWith(" "+(year-1)));
  const pair=a.filter(m=>b.includes(m.split(" ")[0]+" "+(year-1)));
  if(!pair.length)return "Não há meses correspondentes registrados nos dois anos para comparar com segurança.";
  const total=sumMoney(pair.map(m=>dashboardFinance(d,m).expenses)),prior=sumMoney(pair.map(m=>dashboardFinance(d,m.split(" ")[0]+" "+(year-1)).expenses));
  const diff=sumMoney([total,-prior]);
  return "Comparando "+pair.length+" mês(es) correspondentes de "+year+" e "+(year-1)+", seus gastos pessoais foram "+money(total)+" e "+money(prior)+", respectivamente. "+(diff>0?"Aumento de "+money(diff):diff<0?"Redução de "+money(-diff):"Sem diferença")+". Não incluí meses ausentes.";
 }
 if(plan.topic==="annual"){
  if(!relevant.length)return "Não há meses registrados nesse ano.";
  const total=sumMoney(relevant.map(m=>dashboardFinance(d,m).expenses));
  const card=sumMoney(relevant.map(m=>dashboardFinance(d,m).card));
  return "Em "+plan.period.split(" ")[1]+", considerando "+relevant.length+" mês(es) registrados de "+d.person+", as despesas pessoais totais somam "+money(total)+", incluindo "+money(card)+" em cartão. Não projetei os meses ausentes.";
 }
 if(!periods.includes(plan.period))return "Não há dados registrados para "+plan.period+". Isso não significa que suas despesas serão zero; ainda não tenho como confirmar.";
 const m=dashboardFinance(d,plan.period),prefix=d.person+", em "+plan.period+", ";
 const invoice=sumMoney(m.profileInvoices.map(e=>e.value));
 const simple=norm(d.person)==="wesly";
 const expenseLabel=simple?"despesas simples":"despesas pessoais";
 switch(plan.topic){
  case "expenses": return prefix+"suas "+expenseLabel+" são "+money(m.dashboardExpenses)+", e os gastos com cartão somam "+money(m.balanceCard)+(m.balanceInvoiceMonth?" na fatura de "+m.balanceInvoiceMonth:"")+". O total pessoal usado no saldo é "+money(m.balanceExpenses)+".";
  case "card":return prefix+"seus gastos com cartão são "+money(m.card)+". A parte pessoal dos lançamentos classificados como fatura é "+money(invoice)+".";
  case "invoice":{
   if(plan.profile){const registered=new Set([...(d.people||[]),d.salaryPerson,d.person,...m.invoices.map(e=>e.person)]);if(!registered.has(plan.profile))return "Não encontrei esse perfil na conta aberta.";return "A fatura registrada de "+plan.profile+" em "+plan.period+" é "+money(sumMoney(m.invoices.filter(e=>e.person===plan.profile).map(e=>e.value)))+". São valores registrados, não confirmação de pagamento.";} 
   const people=Array.from(new Set([...(d.people||[]),d.salaryPerson,d.person,...m.invoices.map(e=>e.person)].filter(Boolean)));
   const centsByPerson=new Map<string,number>();
   for(const entry of m.invoices)centsByPerson.set(entry.person,(centsByPerson.get(entry.person)||0)+Math.round(entry.value*100));
   const parts=people.map(person=>person+": "+money((centsByPerson.get(person)||0)/100));
   return "Em "+plan.period+", a fatura registrada por perfil desta conta é: "+parts.join(". ")+". Valor total da fatura: "+money(m.generalInvoiceTotal)+". São valores registrados, não uma confirmação de pagamento.";
  }
  case "personalInvoice":return prefix+"somente a sua parte da fatura é "+money(invoice)+".";
  case "balance":return m.salaryKnown?prefix+"seu saldo disponível calculado é "+money(m.balance)+", considerando "+money(m.salary)+" de salário e "+money(m.balanceExpenses)+" de despesas consideradas"+(m.balanceInvoiceMonth?", incluindo a fatura individual de "+m.balanceInvoiceMonth:"")+". Não é saldo bancário.":"Não há salário positivo informado para esse perfil e período. Não posso confirmar quanto você ainda pode gastar.";
  case "salary":return m.salaryKnown?prefix+"o salário registrado é "+money(m.salary)+".":"Não há salário positivo registrado para este perfil e período.";
  case "commitment":return m.salaryKnown?prefix+((m.balanceExpenses/m.salary)*100).toFixed(1).replace(".",",")+"% do salário está comprometido com os lançamentos pessoais.":"Preciso de um salário registrado para calcular o comprometimento.";
  case "categories":{
   const groups=expenseGroups(m.profileEntries).sort((a,b)=>b.value-a.value).slice(0,3);
   return groups.length?prefix+"os maiores gastos por categoria são "+groups.map(g=>g.name+": "+money(g.value)).join("; ")+". As categorias não identificam necessariamente cada estabelecimento.":prefix+"não há lançamentos pessoais.";
  }
  case "payments":{
   const groups=expenseGroups(m.profileEntries.filter(e=>!isRecordedCard(e.origin)&&!isRecordedInvoice(e.expense)));
   const rows=groups.map(g=>({...g,status:d.paidExpenses[plan.period+"::"+g.name]}));
   if(m.profileInvoices.length)rows.push({name:"Fatura pessoal",value:invoice,status:d.paidExpenses[plan.period+"::FATURA"]});
   if(!rows.length)return prefix+"não há contas classificadas para conferir.";
   return prefix+"os status registrados por categoria são: "+rows.slice(0,10).map(g=>g.name+" "+money(g.value)+" ("+(g.status===true?"marcada como paga":g.status===false?"pendente":"sem confirmação")+")").join("; ")+". A marcação é compartilhada por categoria e mês; não confirma a data do pagamento nem atraso.";
  }
  case "compare":{
   const prev=shiftMonth(plan.period,-1);
   if(!periods.includes(prev))return "Não há dados do mês anterior ("+prev+") para uma comparação confiável.";
   const p=dashboardFinance(d,prev),diff=sumMoney([m.expenses,-p.expenses]);
   return prefix+"suas despesas pessoais totais foram "+money(m.expenses)+", contra "+money(p.expenses)+" em "+prev+". "+(diff===0?"Os gastos não mudaram.":diff>0?"Aumentaram "+money(diff)+".":"Diminuíram "+money(-diff)+".")+(m.salaryKnown&&p.salaryKnown?" Seu saldo calculado "+(m.balance>=p.balance?"não diminuiu.":"diminuiu."):" Não há renda suficiente registrada para comparar os saldos.");
  }
  case "saving":{
   const g=expenseGroups(m.profileEntries).sort((a,b)=>b.value-a.value)[0];
   return prefix+(g?"a categoria de maior gasto é "+g.name+" ("+money(g.value)+"). Confira se há compras dispensáveis nessa categoria antes de assumir novas despesas. ":"não há gastos para analisar. ")+(m.salaryKnown?(m.balance<0?"Os lançamentos já superam seu salário; priorize despesas essenciais.":"O saldo calculado é "+money(m.balance)+". Reserve uma parte para contas ainda não registradas antes de decidir quanto poupar."):"Informe a renda para avaliar a capacidade de economia.");
  }
  case "future":return prefix+"os lançamentos já registrados somam "+money(m.expenses)+" para o seu perfil e a fatura geral "+money(m.generalInvoiceTotal)+". Isso é o valor registrado, não uma previsão nem garantia de quanto será pago.";
  default:return prefix+"suas "+expenseLabel+" somam "+money(m.dashboardExpenses)+", cartão "+money(m.card)+" e fatura geral "+money(m.generalInvoiceTotal)+". "+(m.salaryKnown?"Seu saldo disponível calculado é "+money(m.balance)+". "+(m.balance<0?"Atenção: as despesas superam o salário.":"A renda comprometida é "+((m.expenses/m.salary)*100).toFixed(1).replace(".",",")+"%."):"Ainda não tenho salário positivo registrado para avaliar seu saldo.");
 }
}
export function greeting(name:string,hour:number,variant:number):string{
 const safe=name.includes("@")?"":name.trim().split(/\s+/)[0].slice(0,32);
 const intro=(hour<12?"Bom dia":hour<18?"Boa tarde":"Boa noite")+(safe?", "+safe:"")+"!";
 const phrases=["Sou a Batata. O que você gostaria de saber sobre suas finanças hoje?","Estou aqui para ajudar a organizar suas finanças. Como posso ajudar?","Quer conferir seu saldo, suas despesas ou conversar sobre o orçamento?"];
 return intro+" "+phrases[Math.abs(variant)%phrases.length];
}

export function proactiveAlerts(d:FinanceData):string[]{
 try{
  if(!d.person||!d.accountId)return [];
  const issues=auditPeriodIntegrity(d.entries,d.archivedData,d.currentMonth,d.summaries);
  if(issues.length)return ["A auditoria encontrou inconsistências em "+issues.length+" verificação(ões). Confira os registros antes de tomar decisões."];
  const m=dashboardFinance(d,d.currentMonth),out:string[]=[];
  if(m.salaryKnown&&m.balance<0)out.push("As despesas já superam o salário informado em "+money(-m.balance)+".");
  else if(m.salaryKnown&&m.balance===0)out.push("Seu saldo calculado chegou a zero. Confira os lançamentos.");
  else if(m.salaryKnown&&m.expenses/m.salary>=.8)out.push("Pelo menos 80% da renda registrada está comprometida. Confira as despesas antes de assumir novas contas.");
  const prev=shiftMonth(d.currentMonth,-1);
  if(knownMonths(d).includes(prev)){const p=dashboardFinance(d,prev);if(p.expenses>0&&m.expenses>=p.expenses*1.2)out.push("Os gastos registrados aumentaram "+money(sumMoney([m.expenses,-p.expenses]))+" em relação ao mês anterior. Compare as categorias.");}
  if(m.profileInvoices.length&&d.paidExpenses[d.currentMonth+"::FATURA"]===false)out.push("Sua fatura está marcada como pendente. O sistema não confirma a data real de vencimento.");
  return out;
 }catch{return ["Não foi possível conferir a integridade financeira. Revise a sincronização."];}
}

export type BalanceMood="positive"|"zero"|"negative";
export function balanceMood(d:FinanceData):BalanceMood|null{
 if(!d.accountId||!d.salaryPerson||!isValidMonth(d.currentMonth))return null;
 const salaryData={...d,person:d.salaryPerson};
 if(auditPeriodIntegrity(d.entries,d.archivedData,d.currentMonth,d.summaries).some(i=>i.month===d.currentMonth))return null;
 const m=dashboardFinance(salaryData,d.currentMonth);
 if(!m.salaryKnown)return null;
 return m.balance<0?"negative":m.balance===0?"zero":"positive";
}
export function balanceReaction(mood:BalanceMood,balance:number,month:string,name:string,variant:number,humor=true):string{
 const safe=name.includes("@")?"":name.trim().split(/\s+/)[0].slice(0,32);
 const prefix=safe?safe+", ":"";
 const index=Math.abs(Math.trunc(variant))%3;
 const jokes={
  zero:["o cofrinho pediu férias!","a calculadora chegou na última gotinha!","a Batata ficou de olho no último centavo!"],
  negative:["a Batata acendeu o alerta vermelho!","o cofrinho entrou no modo emergência!","a calculadora levantou a bandeira vermelha!"],
  positive:["o cofrinho voltou a respirar!","a Batata comemora essa recuperação!","voltamos ao lado positivo da calculadora!"]
 };
 const intro=humor?prefix+jokes[mood][index]+" ":prefix+"atenção. ";
 if(mood==="zero")return intro+"Seu saldo calculado de "+month+" chegou a zero. Confira os lançamentos e as contas que ainda faltam registrar.";
 if(mood==="negative")return intro+"Seu saldo calculado de "+month+" está negativo em "+money(Math.abs(balance))+". Confira as despesas registradas e o orçamento.";
 return intro+"Seu saldo calculado de "+month+" voltou a ficar positivo: "+money(balance)+". Confira as despesas que ainda não foram lançadas.";
}
// Each month has its own last observed condition. Re-rendering or returning to the
// same month cannot trigger the same warning repeatedly.
export function balanceTransition(previous:BalanceMood|undefined,current:BalanceMood|null):BalanceMood|null{
 if(!current||previous===current)return null;
 if(current==="positive"&&previous===undefined)return null;
 return current;
}
export function personalityIntro(topic:Topic,variant:number,humor:boolean):string{
 if(!humor||["readonly","missing","unknown","help"].includes(topic))return "";
 const phrases=topic==="invoice"||topic==="personalInvoice"?["Deixa comigo, vou conferir a fatura. ","Hora de abrir a calculadora da Batata! ","Vamos aos números, sem sustos inventados. "]:["Vamos conferir juntinhos. ","Batata em ação! ","Deixa comigo, vou organizar os números. "];
 return phrases[Math.abs(Math.trunc(variant))%phrases.length];
}

// Small, deterministic conversational layer; no network or financial writes.
export function socialReply(question:string,lastAnswer:string,variant:number):string|null{
 const q=norm(question).replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
 if(/^(repete|repita|pode repetir|fala de novo|nao ouvi|nao entendi)( por favor)?$/.test(q))return lastAnswer||"Ainda não tenho uma resposta anterior para repetir. Pode fazer sua pergunta.";
 if(/^(obrigad[oa]|valeu|muito obrigad[oa]|brigad[oa]|beleza|entendi|ok|certo)( batata)?$/.test(q))return ["Por nada! Estou por aqui.","Sempre às ordens!","Conte comigo para cuidar das suas contas."][Math.abs(variant)%3];
 const greetingText=q.match(/^(?:batata )?(bom dia|boa tarde|boa noite)(?: batata)?$/)?.[1];
 if(greetingText)return greetingText[0].toUpperCase()+greetingText.slice(1)+"! Como posso ajudar com suas finanças?";
 if(/^(?:batata )?(oi|ola|tudo bem|como vai)( batata)?$/.test(q))return "Oi! Tudo certo por aqui. O que gostaria de saber sobre suas finanças?";
 return null;
}

export function registrationConfirmation(entry:Pick<RecordedEntry,"person"|"origin"|"expense"|"value">,month:string,edited=false):string{
 return (edited?"Lançamento atualizado":"Registro adicionado")+" no aparelho. Pessoa: "+entry.person+". Despesa: "+entry.expense+". Origem: "+entry.origin+". Valor: "+money(entry.value)+". Mês: "+month+". Sincronização online ainda não confirmada.";
}
export function originValidation(origin:string,expense:string):string|null{
 const card=isRecordedCard(origin),invoice=isRecordedInvoice(expense);
 if(card!==invoice)return card?"Origem incompatível com a despesa. Para CARTÃO ou CARTÃO DE CRÉDITO, escolha FATURA ou FUTURA.":"Origem incorreta. Para FATURA ou FUTURA, escolha CARTÃO ou CARTÃO DE CRÉDITO.";
 if(!card&&!["conta simples","despesas simples"].includes(norm(origin)))return "Origem incorreta. Para despesas comuns, escolha CONTA SIMPLES ou DESPESAS SIMPLES.";
 return null;
}
export function farewellRequested(question:string):boolean{const q=norm(question).replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();return /^(?:(?:boa noite|boa tarde|bom dia) )?(?:batata )?(?:ate logo|ate amanha|tchau|vou sair|vou fechar|posso fechar|posso sair|esta tudo salvo|tudo salvo|meus dados estao salvos|terminei|terminei de registrar|terminei os registros|finalizei os registros|confira se esta tudo salvo|confira a sincronizacao|verifique a sincronizacao|esta tudo sincronizado)(?: batata)?$/.test(q)||/\b(?:vou|posso) (?:sair|fechar) (?:do |o )?(?:app|aplicativo|site)\b/.test(q);}
export function closingReport(state:"verified"|"local"|"unverified"|"conflict"|"integrity",hour:number):string{const hello=hour<12?"Bom dia":hour<18?"Boa tarde":"Boa noite";const messages={verified:"Conferi a cópia local e os dados atuais no servidor. Os dois correspondem e não há pendências de sincronização ou inconsistências detectadas. Você pode fechar o aplicativo. Até a próxima!",local:"Confirmei a gravação dos dados neste aparelho, mas a sincronização online ainda não foi confirmada. Não limpe os dados nem desinstale. Recomendo conferir a sincronização antes de fechar.",unverified:"Não consegui confirmar a gravação dos dados atuais. Não feche o aplicativo agora; confira o armazenamento e a sincronização.",conflict:"Há conflito entre as versões local e online. Resolva o conflito antes de fechar. Não vou afirmar que tudo está sincronizado.",integrity:"Encontrei inconsistências financeiras. Confira o aviso de auditoria antes de fechar. Não posso confirmar que está tudo correto."};return hello+"! "+messages[state];}
