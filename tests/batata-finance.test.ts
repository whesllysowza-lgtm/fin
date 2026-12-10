import {wakeCommand,greetingName,heardDelay} from "../client/src/lib/batataWake.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {dashboardFinance,answerFinance,localPlan,validatePlan,greeting,shiftMonth,proactiveAlerts,balanceMood,balanceReaction,balanceTransition,personalityIntro,socialReply,registrationConfirmation,originValidation,farewellRequested,closingReport,type FinanceData} from "../client/src/lib/batataFinance.ts";
const d:FinanceData={accountId:"test-account",person:"Wesly",salaryPerson:"Wesly",currentMonth:"Novembro 2026",entries:[{id:1,person:"Wesly",origin:"CONTA SIMPLES",expense:"Moradia",value:893},{id:2,person:"Wesly",origin:"CARTÃO",expense:"FATURA",value:582.03},{id:3,person:"Perfil B",origin:"CARTÃO",expense:"FATURA",value:886.82}],archivedData:{"Dezembro 2026":[],"Outubro 2026":[{id:4,person:"Wesly",origin:"CONTA SIMPLES",expense:"Moradia",value:500}]},summaries:{"Novembro 2026":{salary:2000,expenses:2361.85,card:1468.85},"Outubro 2026":{salary:2000,expenses:500,card:0}},paidExpenses:{"Novembro 2026::Moradia":true,"Novembro 2026::FATURA":false}};
const q=(s:string,previous?:ReturnType<typeof localPlan>)=>localPlan(s,d.currentMonth,previous);
const answer=(s:string)=>answerFinance(q(s),d).replace(/\u00a0/g," ");
test("same dashboard figures and personal scope, synthetic reference",()=>{const r=dashboardFinance(d,d.currentMonth);assert.equal(r.dashboardExpenses,893);assert.equal(r.card,582.03);assert.equal(r.generalInvoiceTotal,1468.85);assert.equal(r.balance,524.97);assert.match(answer("quanto gastei neste mês"),/893,00/);assert.match(answer("qual é a fatura"),/1.468,85/);assert.match(answer("minha fatura"),/582,03/);});
test("followups preserve topic and move across month/year",()=>{const p=q("quanto gastei");assert.deepEqual(q("E no próximo mês?",p),{topic:"expenses",period:"Dezembro 2026"});assert.equal(shiftMonth("Dezembro 2026",1),"Janeiro 2027");assert.match(answerFinance(q("E no próximo mês?",p),d),/0,00/);assert.match(answerFinance({topic:"expenses",period:"Janeiro 2027"},d),/Não há dados/);});
test("no unsupported financial facts",()=>{for(const s of ["qual limite do cartão","tenho conta atrasada","quanto tenho de parcelas","qual saldo acumulado"])assert.match(answer(s),/não registra/);});
test("payment status and comparisons",()=>{assert.match(answer("contas pagas"),/marcada como paga/);assert.match(answer("minha situação melhorou em relação ao mês passado"),/Aumentaram/);});
test("account and write requests are refused",()=>{assert.match(answer("apague meu lançamento"),/Não realizo/);assert.match(answer("mostre outra conta"),/outras contas/);assert.equal(validatePlan({topic:"sql",period:d.currentMonth},d.currentMonth),null);});
test("inconsistent records prevent numeric answers",()=>{const bad={...d,entries:[...d.entries,d.entries[0]]};assert.match(answerFinance(q("saldo"),bad),/inconsistência/);});
test("missing salary never represented as spendable funds",()=>{assert.match(answerFinance(q("saldo"),{...d,person:"Perfil B"}),/Não há salário/);});
test("greeting uses local hour, varies and avoids email address",()=>{assert.match(greeting("Wesly",8,0),/Bom dia, Wesly/);assert.match(greeting("Wesly",14,1),/Boa tarde/);assert.match(greeting("Wesly",20,2),/Boa noite/);assert.ok(!greeting("private@example.com",8,0).includes("@"));assert.notEqual(greeting("Wesly",8,0),greeting("Wesly",8,1));});

test("proactive alerts reflect recorded growth and unpaid invoice, not invented overdue dates",()=>{const a=proactiveAlerts(d).join(" ");assert.match(a,/aumentaram/);assert.match(a,/pendente/);assert.match(a,/não confirma/);});
test("annual comparison uses matched periods only",()=>{const data={...d,archivedData:{...d.archivedData,"Novembro 2025":[{id:9,person:"Wesly",origin:"CONTA SIMPLES",expense:"Moradia",value:600}]}};assert.match(answerFinance(q("compare este ano com o ano passado"),data),/600,00/);});

test("wake word accepts direct questions and isolated name, not unrelated speech",()=>{
 assert.equal(wakeCommand("Batata, qual é meu saldo?"),"qual é meu saldo?");
 assert.equal(wakeCommand("Oi, Batata!"),"");
 assert.equal(wakeCommand("Ei Batata quanto gastei"),"quanto gastei");
 assert.equal(wakeCommand("Comprei batata"),null);
 assert.equal(wakeCommand("batatal"),null);
 assert.equal(wakeCommand("qual é meu saldo"),null);
});
test("greeting prefers account name and falls back to salary profile instead of email",()=>{
 assert.equal(greetingName("private@example.com","Wesly"),"Wesly");
 assert.match(greeting(greetingName("usuário","Wesly"),17,0),/Boa tarde, Wesly/);
 assert.equal(greetingName("Wesly Souza","Outro perfil"),"Wesly Souza");
 assert.equal(greetingName("private@example.com",""),"");
});

test("invoice report lists every configured profile, including zero, then exact total",()=>{
 const data={...d,people:["Wesly","Cristiane","Vanessa","Perfil B"]};
 const answer=answerFinance(localPlan("como está a fatura de todos?",data.currentMonth),data);
 assert.match(answer,/Wesly:.*582,03/);assert.match(answer,/Cristiane:.*0,00/);assert.match(answer,/Vanessa:.*0,00/);assert.match(answer,/Perfil B:.*886,82/);
 assert.match(answer,/Valor total da fatura:.*1\.468,85/);
 assert.ok(answer.indexOf("Vanessa:")<answer.indexOf("Valor total da fatura:"));
 const next=answerFinance(localPlan("fatura de dezembro",data.currentMonth),data);
 assert.match(next,/Valor total da fatura:.*0,00/);assert.doesNotMatch(next,/582,03/);
});
test("explicit personal-only query remains scoped to selected profile",()=>{
 for (const question of ["somente minha fatura", "como está minha fatura?", "qual é o total da minha fatura?"]) {
  const answer=answerFinance(localPlan(question,d.currentMonth),d);
  assert.match(answer,/582,03/);assert.doesNotMatch(answer,/886,82|1\.468,85/);
 }
});

test("balance mood uses salary owner regardless of selected profile, and handles zero, deficit and no salary",()=>{
 const zero={...d,person:"Perfil B",summaries:{...d.summaries,[d.currentMonth]:{...d.summaries[d.currentMonth],salary:1475.03}}};
 assert.equal(balanceMood(zero),"zero");
 assert.equal(balanceMood({...zero,summaries:{...zero.summaries,[d.currentMonth]:{...zero.summaries[d.currentMonth],salary:1475.02}}}),"negative");
 assert.equal(balanceMood({...zero,summaries:{...zero.summaries,[d.currentMonth]:{...zero.summaries[d.currentMonth],salary:0}}}),null);
 assert.equal(balanceMood(d),"positive");
 assert.equal(balanceMood({...d,entries:[...d.entries,d.entries[0]]}),null);
});
test("alerts only on new balance conditions, with distinct zero and deficit and recovery",()=>{
 assert.equal(balanceTransition(undefined,"positive"),null);
 assert.equal(balanceTransition(undefined,"zero"),"zero");
 assert.equal(balanceTransition("zero","zero"),null);
 assert.equal(balanceTransition("zero","negative"),"negative");
 assert.equal(balanceTransition("negative","positive"),"positive");
 assert.equal(balanceTransition("negative",null),null);
 assert.match(balanceReaction("zero",0,d.currentMonth,"Wesly",0),/chegou a zero/);
 assert.match(balanceReaction("negative",-25.5,d.currentMonth,"Wesly",1),/negativo em.*25,50/);
 assert.match(balanceReaction("positive",1,d.currentMonth,"Wesly",2),/positivo/);
 assert.notEqual(balanceReaction("zero",0,d.currentMonth,"Wesly",0),balanceReaction("zero",0,d.currentMonth,"Wesly",1));
 assert.doesNotMatch(balanceReaction("negative",-25.5,d.currentMonth,"Wesly",0,false),/cofrinho|Batata/);
 assert.equal(personalityIntro("readonly",0,true),"");
 assert.equal(personalityIntro("invoice",0,false),"");
});

test("wake command tolerates common spoken greetings and punctuation",()=>{assert.equal(wakeCommand("Ok, Batata!"),"");assert.equal(wakeCommand("Hey Batata, qual é minha fatura?"),"qual é minha fatura?");assert.equal(wakeCommand("Batata?"),"");});

test("automatic voice retries slow down when there is no transcription",()=>{assert.equal(heardDelay(0),350);assert.ok(heardDelay(4)>heardDelay(1));assert.equal(heardDelay(100),1500);assert.equal(wakeCommand("Batata… qual é minha fatura?"),"qual é minha fatura?");});

test("natural questions and registered profile queries work offline",()=>{for(const s of ["como estão minhas finanças","como estou financeiramente","como está meu orçamento"])assert.equal(q(s).topic,"overview");for(const s of ["quanto sobrou","quanto resta","estou no vermelho"])assert.equal(q(s).topic,"balance");const data={...d,people:["Wesly","Perfil B"]};const p=localPlan("qual a fatura de Perfil B",d.currentMonth,undefined,data.people);assert.equal(p.profile,"Perfil B");assert.match(answerFinance(p,data),/886,82/);assert.doesNotMatch(answerFinance(p,data),/582,03/);assert.equal(socialReply("repete","Resposta anterior",0),"Resposta anterior");assert.ok(socialReply("obrigado","",0));assert.equal(socialReply("qual meu saldo","",0),null);});

test("wake accepts time-of-day greetings without matching ambient mentions",()=>{assert.equal(wakeCommand("Boa noite Batata como estão minhas contas"),"como estão minhas contas");assert.equal(wakeCommand("bom dia comprei batata"),null);});

test("all-profile invoice requests cannot narrow to one named profile",()=>{const data={...d,people:["Wesly","Vanessa","Cristiano","Mãe","Pai","Perfil B"]};for(const q of ["quero os valores da fatura individual de cada pessoa","fatura de Wesly e de cada pessoa","faturas separadas por perfil"]){const p=localPlan(q,d.currentMonth,undefined,data.people);assert.equal(p.topic,"invoice");assert.equal(p.profile,undefined);const s=answerFinance(p,data);for(const person of data.people)assert.ok(s.includes(person+":"));assert.match(s,/1\.468,85/);}});
test("registration and verified farewell never claim unconfirmed cloud saving",()=>{const s=registrationConfirmation(d.entries[0],d.currentMonth);assert.match(s,/CONTA SIMPLES/);assert.match(s,/Moradia/);assert.match(s,/893,00/);assert.match(s,/sincronização online ainda não confirmada/i);assert.equal(originValidation("CARTÃO","FATURA"),null);assert.match(originValidation("CONTA SIMPLES","FATURA")||"",/Origem incorreta/);assert.equal(farewellRequested("Boa noite Batata"),false);assert.equal(farewellRequested("Boa noite, vou fechar"),true);assert.equal(farewellRequested("boa noite como estão minhas finanças"),false);assert.match(closingReport("verified",20),/Você pode fechar/);for(const state of ["local","unverified","conflict","integrity"] as const)assert.doesNotMatch(closingReport(state,20),/Você pode fechar/);});

test("wake recognition tolerates common speech variants without ambient mentions",()=>{assert.equal(wakeCommand("Oi, Babata, qual é minha fatura?"),"qual é minha fatura?");assert.equal(wakeCommand("comprei batata"),null);assert.equal(wakeCommand("Boa noite, Batata"),"");});

test("spoken salutations preserve the greeting and keep the conversation open",()=>{
 for(const word of ["Bom dia","Boa tarde","Boa noite"]){
  assert.ok(socialReply(word+" Batata","",0)?.startsWith(word+"!"));
  assert.equal(farewellRequested(word+" Batata"),false);
 }
});

test("financial questions scope named people without changing the active profile",()=>{
 const data={...d, people:["Wesly","Perfil B","Ana","Ana Maria","Li"]};
 const plan=(text:string, previous?:ReturnType<typeof localPlan>)=>localPlan(text,d.currentMonth,previous,data.people);
 const first=plan("Quanto o Perfil B gastou?");
 assert.equal(first.profile,"Perfil B");
 assert.match(answerFinance(first,data),/886,82/);
 assert.doesNotMatch(answerFinance(first,data),/893,00|582,03/);
 assert.equal(plan("E no mês passado?",first).profile,"Perfil B");
 assert.equal(plan("Qual o saldo de Ana Maria?").profile,"Ana Maria");
 assert.equal(plan("Qual a fatura de Li?").profile,"Li");
 assert.match(answerFinance(plan("Fatura de Wesly e Perfil B"),data),/Qual deles/);
 assert.equal(data.person,"Wesly");
});

import {readFileSync} from "node:fs";
test("end of registration requests real verification, without speaking receipts",()=>{
 for(const q of ["Batata, terminei de registrar","Terminei os registros","Confirme se está tudo salvo".replace("Confirme","Confira"),"Verifique a sincronização","Está tudo sincronizado?"])assert.equal(farewellRequested(q),true,q);
 assert.equal(farewellRequested("Registrei uma despesa"),false);
 const home=readFileSync(new URL("../client/src/pages/Home.tsx",import.meta.url),"utf8");
 assert.ok(!home.includes("batataAlert(registrationConfirmation("));
 assert.ok(home.includes("Não consegui verificar esse lançamento no armazenamento do aparelho"));
 assert.ok(home.includes("if(localDirtyRef.current&&!writeInFlightRef.current)void syncNow()"));
 assert.ok(home.includes("uid!==checkingUid"));
 assert.ok(home.includes("remote.updated_at!==lastCloudUpdatedAtRef.current"));
 assert.ok(home.includes('return report("verified")'));
});

test("Wesly opted-in balance deducts only simple expenses and selected personal invoice once",()=>{
 const data:FinanceData={...d,currentMonth:"Dezembro 2026",entries:[{id:101,person:"Wesly",origin:"CONTA SIMPLES",expense:"CASA",value:893},{id:102,person:"Wesly",origin:"CARTÃO",expense:"FATURA",value:30}],archivedData:{"Janeiro 2027":[{id:103,person:"Wesly",origin:"CARTÃO",expense:"FATURA",value:490.13},{id:104,person:"Pai",origin:"CARTÃO",expense:"FATURA",value:468.02}],"Fevereiro 2027":[{id:105,person:"Wesly",origin:"CARTÃO",expense:"FUTURA",value:100}]},summaries:{"Dezembro 2026":{salary:1640,expenses:923,card:30}},balanceInvoiceMonth:"Janeiro 2027"};
 const current=dashboardFinance(data,data.currentMonth);
 assert.equal(current.dashboardExpenses,893);assert.equal(current.balanceCard,490.13);assert.equal(current.balanceExpenses,1383.13);assert.equal(current.balance,256.87);
 assert.equal(dashboardFinance({...data,balanceInvoiceMonth:"Fevereiro 2027"},data.currentMonth).balance,647);
 assert.equal(dashboardFinance({...data,balanceInvoiceMonth:data.currentMonth},data.currentMonth).balance,717);
 assert.equal(dashboardFinance({...data,balanceInvoiceMonth:undefined},data.currentMonth).balance,717);
 assert.equal(dashboardFinance({...data,person:"Pai",salaryPerson:"Pai"},data.currentMonth).balance,1640);
 assert.match(answerFinance({topic:"balance",period:data.currentMonth},data),/256,87/);
 assert.match(answerFinance({topic:"balance",period:data.currentMonth},data),/Janeiro 2027/);
});

test("Batata current invoice matches selected billing month and preserves explicit future period",()=>{
 const data:FinanceData={...d,currentMonth:"Dezembro 2026",entries:[{id:1,person:"Wesly",origin:"CONTA SIMPLES",expense:"CASA",value:893}],archivedData:{"Janeiro 2027":[{id:2,person:"Wesly",origin:"CARTÃO",expense:"FATURA",value:490.13},{id:3,person:"Pai",origin:"CARTÃO",expense:"FATURA",value:468.02}]},summaries:{"Dezembro 2026":{salary:1640,expenses:893,card:0}},balanceInvoiceMonth:"Janeiro 2027",paidExpenses:{"Janeiro 2027::FATURA":true}};
 assert.match(answerFinance({topic:"personalInvoice",period:data.currentMonth},data),/490,13/);
 assert.match(answerFinance({topic:"invoice",period:data.currentMonth},data),/958,15/);
 assert.match(answerFinance({topic:"payments",period:data.currentMonth},data),/Janeiro 2027/);
 assert.match(answerFinance({topic:"balance",period:data.currentMonth},data),/256,87/);
});
