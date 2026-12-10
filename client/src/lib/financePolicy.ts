import {financialPeriod, isValidMonth, isRecordedCard,isRecordedInvoice,sumMoney,weslySimpleExpenseTotal,type RecordedEntry} from "./financeSafety.ts";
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
