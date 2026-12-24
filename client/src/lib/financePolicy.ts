import {expenseGroups,financialPeriod, isValidMonth, isRecordedCard,isRecordedInvoice,sumMoney,weslySimpleExpenseTotal,type RecordedEntry} from "./financeSafety.ts";
export type FinancePolicyInput<T extends RecordedEntry=RecordedEntry>={accountId:string;person:string;salaryPerson:string;currentMonth:string;entries:T[];archivedData:Record<string,T[]>;summaries:Record<string,{salary:number;expenses:number;card:number}>;paidExpenses:Record<string,boolean>;balanceInvoiceMonth?:string};
export function financePolicy<T extends RecordedEntry>(data:FinancePolicyInput<T>,financialMonth:string){
 const financial=financialPeriod(data.entries,data.archivedData,data.currentMonth,financialMonth,data.person);
 const separate=financialMonth===data.currentMonth&&!!data.balanceInvoiceMonth&&isValidMonth(data.balanceInvoiceMonth);
 const invoiceMonth=separate?data.balanceInvoiceMonth!:financialMonth;
 const invoice=financialPeriod(data.entries,data.archivedData,data.currentMonth,invoiceMonth,data.person);
 const isWesly=data.person.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toUpperCase()==="WESLY";
 const salaryOwner=!!data.person&&data.person===data.salaryPerson;
 const salary=salaryOwner?(data.summaries[financialMonth]?.salary||0):0;
 const salaryKnown=salaryOwner&&Number.isFinite(salary)&&salary>0;
 const simpleExpenses=isWesly?weslySimpleExpenseTotal(data.entries,data.archivedData,data.currentMonth,financialMonth,data.accountId):sumMoney(financial.profileEntries.filter(e=>!isRecordedCard(e.origin)&&!isRecordedInvoice(e.expense)).map(e=>e.value));
 const personalInvoice=sumMoney(invoice.profileInvoices.map(e=>e.value));
 const familyInvoice=invoice.generalInvoiceTotal;
 const dashboardExpenses=isWesly?simpleExpenses:financial.expenses;
 const balanceExpenses=separate&&isWesly&&salaryOwner?sumMoney([simpleExpenses,personalInvoice]):financial.expenses;
 const balance=salaryOwner?sumMoney([salary,-balanceExpenses]):0;
 const invoicePaid=data.paidExpenses[invoiceMonth+"::FATURA"]===true;
 return {financial,invoice,financialMonth,invoiceMonth,separate,salary,salaryKnown,simpleExpenses,personalInvoice,familyInvoice,dashboardExpenses,balanceExpenses,balance,invoicePaid};
}

// Both periods already contain the dashboard's net, projected rows for one profile.
// Replace the calendar's invoice rows instead of appending a second billing cycle.
export function financialInsights<T extends RecordedEntry>(policy:ReturnType<typeof financePolicy<T>>){
 const {financial,invoice,financialMonth,invoiceMonth,personalInvoice}=policy;
 const other=financial.profileEntries.filter(e=>!(isRecordedCard(e.origin)&&isRecordedInvoice(e.expense)));
 const purchases=invoice.profileInvoices;
 const rows=[
   ...other.map(entry=>({entry,billed:false})),
   ...purchases.map(entry=>({entry,billed:true}))
 ].sort((a,b)=>b.entry.id-a.entry.id);
 const categories=expenseGroups(other).filter(g=>g.value>0).sort((a,b)=>b.value-a.value);
 // Keep the invoice visible even when it is the smallest category.
 const limit=personalInvoice>0?5:6;
 const groups=categories.length>limit
   ? [...categories.slice(0,limit-1),{name:"Outras categorias",value:sumMoney(categories.slice(limit-1).map(g=>g.value))}]
   : categories;
 if(personalInvoice>0)groups.push({name:"FATURA",value:personalInvoice});
 groups.sort((a,b)=>b.value-a.value);
 return {financialMonth,invoiceMonth,personalInvoice,rows,groups,chartTotal:sumMoney(groups.map(g=>g.value))};
}
