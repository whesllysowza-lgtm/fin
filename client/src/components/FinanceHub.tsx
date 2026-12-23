import {useState} from "react";
import {type Book,type Control,type Row,type Candidate,all,amount,bill,card,cents,empty,further,key,money,norm,problems,readInvoice,split,suggest,sum} from "../lib/financeCenter";
import {schedule,scheduleError,seriesKey,remainingParts} from "../lib/invoiceCycles";
import {invoiceProjection} from "../lib/invoiceCycles";
import {isValidMonth,months} from "../lib/financeSafety";
import "./financeHub.css";

export type Ledger=Book & {control?:Control;people:string[];archivedMonths:string[]};
export type Copy={snapshot:Ledger;savedAt:string};
type Props={book:Ledger;month:string;person:string;salary:number;uid:string;copies:Copy[];sync:string;balance:{expenses:number;salary?:number;discount:number;leftover?:number;person:string;period:string};commit:(next:Ledger,label:string,restore?:boolean)=>boolean;back:()=>void;alerts:boolean;toggle:()=>void};
function put(b:Ledger,m:string,rows:Row[]){
 if(!isValidMonth(m)) throw Error("Confira o mês.");
 if(m===b.currentMonth)b.entries=rows;
 else {b.archivedData[m]=rows;if(!b.archivedMonths.includes(m))b.archivedMonths.push(m)}
}
function rowId(){const a=crypto.getRandomValues(new Uint32Array(2));return (a[0]%1048576)*4294967296+a[1]+1}
const tabs=["Parcelas","Previsão","Pagamentos","Dividir","Importar","Conferência","Recuperar"];
const br=(v:number)=>(v/100).toFixed(2).replace(".",",");
export default function FinanceHub({book,month,person,salary,uid,copies,sync,balance,commit,back,alerts,toggle}:Props){
 const [tab,go]=useState(0),[notice,say]=useState(""),[price,setPrice]=useState(""),[count,setCount]=useState("1"),[name,setName]=useState(""),[chosen,setChosen]=useState<string[]>([]),[income,setIncome]=useState(salary?br(cents(salary)):""),[draft,setDraft]=useState<Record<string,string>>({}),[items,setItems]=useState<Candidate[]>([]),[report,setReport]=useState(""),[busy,setBusy]=useState(false),[filter,select]=useState(""),[kind,setKind]=useState("Única"),[part,setPart]=useState("1");
 const ctrl=book.control||empty(),rows=bill(book,month),people=book.people,scope=rows.filter(r=>!filter||r.person===filter);
 const plans=scope.filter(r=>r.value>0&&schedule(r).mode!=="once"),cost=amount(price),n=Number(count);
 const clone=():Ledger=>({...book,archivedMonths:[...book.archivedMonths],archivedData:{...book.archivedData},control:{...ctrl,payments:{...ctrl.payments},trash:[...ctrl.trash]}});
 const send=(b:Ledger,label:string,restore=false)=>{if(!commit(b,label,restore)){say("Não foi possível salvar. Confira o aviso de sincronização.");return false}say(label+" • salvo no aparelho. Confira a sincronização.");return true};
 const pay=(p:string,v:number)=>{
  const total=Math.max(0,sum(rows.filter(r=>r.person===p)));
  if(!Number.isSafeInteger(v)||v<0||v>total){say("Informe um valor entre zero e o total da pessoa.");return}
  const b=clone(); b.control!.payments[key(month,p)]=v;
  if(send(b,"Pagamento de "+p+" em "+month+" • "+money(v)))setDraft({...draft,[p]:br(v)});
 };
 const inclusive=(v:string[],p:string)=>v.includes(p)?v.filter(x=>x!==p):[...v,p];
 const checklist=(v:string[],f:(x:string[])=>void)=><div className="fh-picks">{people.map(p=><button type="button" key={p} aria-pressed={v.includes(p)} onClick={()=>f(inclusive(v,p))}>{p}</button>)}</div>;
 const add=(batch:Candidate[],manual=false)=>{
  const b=clone(),bucket=[...(all(book)[month]||[])];let added=0;
  for(const item of batch){
   const shares=split(item.cost,item.people);
   if(!shares.length||!item.title.trim()||item.duplicate||item.people.some(p=>!people.includes(p)))return say("Confira nome, valor e responsáveis.");
   for(const share of shares){
    const row:Row={id:rowId(),person:share.person,value:share.cost/100,origin:"CARTÃO",expense:"FATURA",purchaseName:item.title.trim()};
    if(norm(row.person)==="wesly")row.invoiceOwnerUserId=uid;
    if(manual){
      row.repeatMode=kind==="Parcelada"?"parts":kind==="Mensal"?"monthly":"once";
      if(kind==="Parcelada"){row.partNumber=part;row.partCount=count;row.purchaseName+=" - Parcela "+part+"/"+count}
    }
    const invalid=scheduleError(row);if(invalid)return say(invalid);
    if([...rows,...bucket.slice((all(book)[month]||[]).length)].some(r=>card(r)&&r.person===row.person&&seriesKey(r,month)===seriesKey(row,month)&&(cents(r.value)===share.cost||schedule(row).mode!=="once")))return say("Possível duplicidade em "+item.title+". Confira antes de continuar.");
    bucket.push(row);added++;
   }
  }
  if(!added||!window.confirm("Registrar "+added+" lançamentos em "+month+" por "+money(batch.reduce((a,r)=>a+r.cost,0))+"?"))return;
  put(b,month,bucket);
  if(send(b,(manual?"Divisão":"Importação")+" • "+month+" • "+added+" lançamentos")){setItems([]);setReport("");setName("");setPrice("");setChosen([])}
 };
 const advance=(r:Row)=>{
   const plan=schedule(r),left=remainingParts(r,month);
   const src=invoiceProjection(book.entries,book.archivedData,book.currentMonth,month).sources.get(r.id)||{month,row:r};
   const raw=all(book),b=clone();
   if(left<1||left>120)return say("Confira o número de parcelas (até 120 para antecipar).");
   for(let i=1;i<=left;i++){
    const target=further(month,i);
    if((raw[target]||[]).some(x=>card(x)&&seriesKey(x,target)===seriesKey(r,month))||!bill(book,target).some(x=>seriesKey(x,target)===seriesKey(r,month)))return say("Há uma alteração futura nessa série. Confira o histórico antes de antecipar.");
   }
   if(!window.confirm("Somar "+money(left*cents(r.value))+" à fatura de "+month+" para "+r.person+" e encerrar as parcelas futuras? Isso só muda o controle no app."))return;
   put(b,src.month,raw[src.month].map(x=>x.id===src.row.id?{...x,stopBefore:further(month,1)}:x));
   const extra:Row={person:r.person,origin:r.origin,expense:r.expense,invoiceOwnerUserId:r.invoiceOwnerUserId,id:rowId(),value:left*cents(r.value)/100,purchaseName:plan.base+" • antecipação "+(plan.part+1)+" a "+(plan.part+left),repeatMode:"once"};
   put(b,month,[...(all(b)[month]||[]),extra]);
   send(b,"Antecipação • "+plan.base+" • "+month);
 };
 const restoreItem=(i:number)=>{
   const x=ctrl.trash[i],b=clone(),m=x.source||x.month,prev=all(book)[m]||[];
   if(x.source){
     if(!prev.some(r=>r.id===x.row.id&&r.stopBefore===x.month&&r.person===x.row.person&&r.purchaseName===x.row.purchaseName&&r.value===x.row.value))return say("A série mudou. Confira o histórico.");
     put(b,m,prev.map(r=>r.id===x.row.id?{...r,stopBefore:x.row.stopBefore}:r));
   }else{
     if(Object.values(all(book)).flat().some(r=>r.id===x.row.id)||bill(book,m).some(r=>r.person===x.row.person&&r.purchaseName&&r.purchaseName===x.row.purchaseName&&r.value===x.row.value))return say("Lançamento já presente.");
     put(b,m,[...prev,x.row]);
   }
   b.control!.trash.splice(i,1);send(b,"Restaurado • "+x.row.person+" • "+x.month);
 };
 const forecast=Array.from({length:12},(_,i)=>{
   const m=further(month,i),projected=bill(book,m),total=sum(projected.filter(r=>!filter||r.person===filter));
   const extra=i<n&&cost>0&&n<=120?cost:0;
   return {m,total,extra};
 });
 const picked=items.filter(i=>i.checked&&!i.duplicate);
 const audit=problems(book);
 const repeats=rows.filter((r,i)=>rows.slice(0,i).some(x=>x.person===r.person&&x.value===r.value&&x.purchaseName===r.purchaseName));
 const settlements=Array.from(new Set([...people,...rows.map(r=>r.person)])).map(p=>({p,total:sum(rows.filter(r=>r.person===p)),paid:ctrl.payments[key(month,p)]||0})).filter(x=>x.total||x.paid);
 const pending=settlements.reduce((s,x)=>s+Math.max(0,x.total-x.paid),0);
 const amountField=<label>Valor por mês (R$)<input inputMode="decimal" placeholder="0,00" value={price} onChange={e=>setPrice(e.target.value)}/></label>;
 const countField=<label>Parcelas<input inputMode="numeric" maxLength={3} value={count} onChange={e=>setCount(e.target.value.replace(/\D/g,""))}/></label>;
 return <section className="fh">
 <header><button onClick={back}>‹ Painel</button><strong>{month}</strong></header>
 <h1>Central da fatura</h1>
 <nav>{tabs.map((t,i)=><button key={t} aria-pressed={tab===i} onClick={()=>{go(i);say("");select(i===1?person:"");setPrice("");setCount("1");setPart("1");setKind("Única")}}>{t}</button>)}</nav>
 {notice&&<p role="status">{notice}</p>}
 {tab<2&&<label>Perfil<select value={filter} onChange={e=>select(e.target.value)}><option value="">Todos os perfis</option>{people.map(p=><option key={p}>{p}</option>)}</select></label>}
 {tab===0&&<>
 <h2>Parcelas e assinaturas</h2><p>Total de parcelas futuras</p>
 <strong className="fh-number">{money(plans.reduce((s,r)=>s+remainingParts(r,month)*cents(r.value),0))}</strong>
 <p>Soma das parcelas que vencem depois da fatura de {month}. Não inclui a fatura atual nem as assinaturas mensais.</p>
 {!plans.length&&<p>Nenhuma compra recorrente neste mês.</p>}
 {plans.map(r=>{const a=schedule(r),remaining=remainingParts(r,month);return <article key={r.id}>
 <div><b>{a.base}</b><strong>{money(cents(r.value))}</strong></div>
 <p>{r.person} · {a.mode==="monthly"?"Assinatura mensal":a.part+" de "+a.count}</p>
 {a.mode==="parts"&&<><progress value={a.part} max={a.count}/><p>{remaining>0?remaining+(remaining===1?" restante · ":" restantes · ")+money(remaining*cents(r.value))+" · até "+further(month,remaining):"Última parcela"}</p>
 {remaining>0&&<button onClick={()=>advance(r)}>Antecipar restantes</button>}</>}</article>})}</>}
 {tab===1&&<>
 <h2>Próximas 12 faturas</h2>
 <p>Simule uma compra sem alterar seus registros. A sobra considera a renda informada e apenas as faturas do perfil selecionado.</p>
 <div className="fh-pair">{amountField}{countField}</div>
 <label>Renda mensal para simulação (R$)<input inputMode="decimal" value={income} onChange={e=>setIncome(e.target.value)}/></label>
 {price&&(!(cost>0)||n<1||n>120)&&<p>Informe o valor e de 1 a 120 parcelas.</p>}
 {forecast.map(x=><article key={x.m}><div><b>{x.m}</b><strong>{money(x.total+x.extra)}</strong></div>
 <progress max={Math.max(1,...forecast.map(y=>y.total+y.extra))} value={x.total+x.extra}/>
 <p>{money(x.total)} atuais{x.extra>0?" + "+money(x.extra):""}{amount(income)>0?" · Sobra "+money(amount(income)-x.total-x.extra):""}</p></article>)}</>}
 {tab===2&&<>
 <h2>Pagamentos individuais</h2><p>Em aberto · todos os perfis</p><strong className="fh-number">{money(pending)}</strong>
 <p>Registre o total já pago. Este controle não altera as compras, o salário ou o saldo.</p>
 {settlements.map(({p,total,paid})=><article key={p}><div><b>{p}</b><strong>{money(total)}</strong></div>
 <p>{total<0?"Crédito":paid>total?"Revise o pagamento":paid===total?"Pago":paid?"Parcial":"Pendente"} · Pago {money(paid)} · Falta {money(Math.max(0,total-paid))}</p>
 <label>Total já pago (R$)<input inputMode="decimal" value={draft[p]??br(paid)} onChange={e=>setDraft({...draft,[p]:e.target.value})}/></label>
 <div><button onClick={()=>pay(p,amount(draft[p]??br(paid)))}>Salvar valor</button><button disabled={total<0} onClick={()=>pay(p,total)}>Marcar pago</button></div></article>)}</>}
 {tab===3&&<>
 <h2>Dividir compra</h2>
 <label>Nome da compra<input value={name} maxLength={60} onChange={e=>setName(e.target.value)}/></label>
 <label>Repetição<select value={kind} onChange={e=>setKind(e.target.value)}>{["Única","Parcelada","Mensal"].map(t=><option key={t}>{t}</option>)}</select></label>
 {kind==="Parcelada"&&<div className="fh-pair"><label>Parcela atual<input inputMode="numeric" value={part} maxLength={3} onChange={e=>setPart(e.target.value.replace(/\D/g,""))}/></label>{countField}</div>}
 {amountField}<p>Selecione quem divide o valor total desta cobrança.</p>{checklist(chosen,setChosen)}
 {split(cost,chosen).map(x=><div key={x.person}><span>{x.person}</span><strong>{money(x.cost)}</strong></div>)}
 <button className="fh-primary" disabled={!name.trim()||chosen.length<2||cost<chosen.length||!Number.isFinite(cost)} onClick={()=>add([{title:name,cost,people:chosen,checked:true,duplicate:false,reason:""}],true)}>Conferir divisão</button></>}

 {tab===4&&<>
 <h2>Importar do Nubank</h2>
 <p>PDF com texto ou CSV. O arquivo é lido neste aparelho. Revise os nomes, as parcelas e os responsáveis. Confira o mês no topo. Pagamentos e estornos devem ser conferidos à parte.</p>
 <label>Selecionar arquivo<input type="file" accept=".csv,.pdf" disabled={busy} onChange={async e=>{
 const f=e.target.files?.[0];if(!f)return;e.target.value="";setBusy(true);setItems([]);setReport("Lendo arquivo…");
 try{const data=await readInvoice(f),seen=new Set<string>();
 setItems(data.out.map(x=>{const item=suggest(x.title,x.cost,book,month,people),id=norm(x.title)+x.cost;
 if(seen.has(id)){item.duplicate=true;item.reason="Linha repetida. Confira manualmente."}seen.add(id);return item}));
 setReport(data.out.length+" compras • "+money(data.out.reduce((a,x)=>a+x.cost,0))+" • "+data.skipped+" linhas ignoradas");
 }catch{setReport("Não foi possível ler o arquivo. Use CSV com title e amount ou PDF com texto, sem senha, de até 8 MB.")}finally{setBusy(false)}
 }}/></label>
 <p>{report}</p>
 {items.map((x,i)=><article key={i}><div><b>{x.title}</b><strong>{money(x.cost)}</strong></div><p>{x.reason}</p>
 {!x.duplicate&&<>{checklist(x.people,ps=>setItems(items.map((a,j)=>i===j?{...a,people:ps,checked:false}:a)))}
 <p>{split(x.cost,x.people).map(s=>s.person+" "+money(s.cost)).join(" · ")}</p>
 <button disabled={!x.people.length} aria-pressed={x.checked} onClick={()=>setItems(items.map((a,j)=>i===j?{...a,checked:!a.checked}:a))}>{x.checked?"✓ Selecionada":"Incluir na prévia"}</button></>}</article>)}
 {!!items.length&&<button className="fh-primary" disabled={!picked.length} onClick={()=>add(picked)}>Importar {picked.length} · {money(picked.reduce((a,x)=>a+x.cost,0))}</button>}</>}
 {tab===5&&<>
 <h2>Conferência</h2><article><b>{sync}</b><p>{rows.length} lançamentos · {money(sum(rows))}</p>
 <p>{sum(rows)===settlements.reduce((s,x)=>s+x.total,0)?"Soma dos perfis confere.":"Há valores fora dos perfis cadastrados."}</p>
 {!audit.length&&<p>Sem erros de identificador, mês ou valor detectados.</p>}
 {audit.map((a,i)=><p key={i}>{a}</p>)}
 {repeats.map(r=><p key={r.id}>Possível repetição · {r.person} · {r.purchaseName||r.expense} · {money(cents(r.value))}</p>)}</article>
 <article><b>{balance.person} · {balance.period}</b>
 <p>Despesas do painel · {money(cents(balance.expenses))}</p>
 <p>Fatura individual · {money(sum(rows.filter(r=>r.person===balance.person)))}</p>
 {balance.salary!==undefined&&balance.salary>0&&balance.leftover!==undefined&&<><p>Salário {money(cents(balance.salary))} · Descontos {money(cents(balance.discount))}</p><p>{cents(balance.salary)-cents(balance.discount)===cents(balance.leftover)?"Saldo conferido":"Confira o saldo"} · {money(cents(balance.leftover))}</p></>}</article>
 <h2>Avisos da fatura</h2><p>Últimas parcelas e assinaturas desta fatura. Os avisos do Android usam o mês em aberto ao entrar no aplicativo.</p>
 {plans.filter(r=>{const a=schedule(r);return a.mode==="monthly"||a.part===a.count}).map(r=><p key={r.id}>{r.person} · {schedule(r).base} · {schedule(r).mode==="monthly"?"Renovação":"Última parcela"}</p>)}
 <p>Pagamentos em aberto · {money(pending)}</p><button onClick={toggle}>{alerts?"Desativar resumo no Android":"Ativar resumo no Android"}</button></>}
 {tab===6&&<>
 <h2>Lixeira</h2><p>Últimas 40 exclusões a partir desta versão.</p>
 {!ctrl.trash.length&&<p>Lixeira vazia.</p>}
 {ctrl.trash.map((x,i)=><article key={i}><b>{x.row.purchaseName||x.row.expense}</b><p>{x.month} · {x.row.person} · {money(cents(x.row.value))}</p><button onClick={()=>{if(window.confirm("Restaurar esta compra e sua repetição original?"))restoreItem(i)}}>Restaurar</button></article>)}
 <h2>Histórico de alterações</h2>{ctrl.log.map((l,i)=><p key={i}>{l}</p>)}
 <h2>Cópias neste aparelho</h2><p>Versões recentes e até sete cópias diárias, nos dias de uso. Restaurar substitui os dados atuais da conta após sincronizar.</p>
 {copies.map((x,i)=><article key={i}><b>{new Date(x.savedAt).toLocaleString("pt-BR")}</b><p>{Object.values(all(x.snapshot)).flat().length} lançamentos registrados · {month} {money(sum(bill(x.snapshot,month)))}</p><button onClick={()=>{if(window.confirm("Substituir os registros, pagamentos e ajustes da conta pela cópia de "+new Date(x.savedAt).toLocaleString("pt-BR")+"?"))send(x.snapshot,"Versão recuperada",true)}}>Restaurar versão</button></article>)}</>}
 <button onClick={back}>Voltar ao painel</button>
 </section>;
}
