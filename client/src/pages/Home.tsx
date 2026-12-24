import FinanceHub,{type Ledger,type Copy} from "@/components/FinanceHub";
import {type Control,type Book,categoryGuard,profileInUse,renameControl,norm as categoryNorm,empty,checkChange,comparison,bill,sum,key as paymentKey,all,card as isCardRow} from "@/lib/financeCenter";
import {openInvoiceMonth} from "@/lib/invoiceRegistration";
import { bindEditViewport } from "@/lib/editViewport";
import EntryAmountPad from "@/components/EntryAmountPad";
import {renderInvoicePoster} from "@/lib/invoicePoster";
import {individualInvoiceMessage,whatsappInvoiceUrl} from "@/lib/invoiceShare";
import {syncStatus} from "@/lib/syncStatus";
import {financePolicy,financialInsights} from "@/lib/financePolicy";
import {invoicePreferenceKey,invoiceMode,invoiceAccountField,invoicePendingKey,invoicePreferenceDecision,invoiceMonthOptions,insertRegistration} from "@/lib/invoiceRegistration";
import {dashboardFinance,originValidation} from "@/lib/batataFinance";
import {applyPresentationTheme,saveDevicePalette,retiredPreset} from "@/lib/presentationTheme";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { FinanceBiometric, setVaultUser, offlineUser, restoreOnline, clearOfflineSession } from "@/lib/nativeBiometric";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { NativeReminder } from "@/lib/nativeReminder";
import { moveMonth, nextMonthSafe, writeVerified, readDraft, chooseOfflineSnapshot, invoiceEntriesForMonth, recordedMonthGroups, parseMoney, sumMoney, changeRecordedEntry, isValidMonth, financialPeriod, auditPeriodIntegrity, netEntries, csvName, recoverBackup, recordedEntriesForMonth, isRecordedCard, isRecordedInvoice, weslySimpleExpenseTotal, bindInvoiceOwner, reconcileDerivedSummaries } from "@/lib/financeSafety";
import {type PurchaseInfo, schedule, scheduleError, invoiceProjection, seriesKey, invoiceContext, displayedInvoice, formDestination} from "@/lib/invoiceCycles";
import FinanceMascot from "@/components/FinanceMascot";
import AppUpdateSettings from "@/components/AppUpdateSettings";
import PasskeySettings from "@/components/PasskeySettings";
import EmeraldSelect from "@/components/EmeraldSelect";
import AuroraThemeButton from "@/components/AuroraThemeButton";
import AuroraInsights, { AuroraBalanceRing, AuroraMoney } from "@/components/AuroraInsights";
import { isPaidExpense, normalizePaidExpenses, paidExpenseKey, renamePaidExpense, togglePaidExpense as togglePaidExpenseState } from "@/lib/monthlyPaidExpenses";
import { useTheme } from "@/contexts/ThemeContext";
import { Menu, BarChart3, ChevronDown, CirclePlus, ClipboardList, History, Home as HomeIcon, Plus, Search, Settings2, Download, X, Pencil, Trash2, Undo2, LogOut, Eye, EyeOff, Bold, RefreshCw, MessageCircle } from "lucide-react";


const purchaseTypes = [
  "Alimentação", "Assinaturas", "Combustível", "Compras online", "Educação",
  "Eletrônicos", "Farmácia", "Lazer", "Mercado", "Moradia", "Roupas",
  "Saúde", "Serviços", "Telefonia", "Transporte", "Viagens", "Outros"
];

function purchaseInfo(row: PurchaseInfo & { origin: string; expense: string }): PurchaseInfo {
  if (!isCardOrigin(row.origin) || !isInvoiceExpense(row.expense)) return {};
  const purchaseType = row.purchaseType?.trim();
  const purchaseName = row.purchaseName?.trim();
  const plan=schedule(row);
  const details:PurchaseInfo={...(purchaseType && {purchaseType}),...(purchaseName && {purchaseName})};
  if(row.repeatMode || plan.mode!=="once") details.repeatMode=plan.mode;
  if(plan.mode==="parts"){
    details.partNumber=String(plan.part);
    details.partCount=String(plan.count);
    details.purchaseName=plan.base+" - Parcela "+plan.part+"/"+plan.count;
  }
  return details;
}

function purchaseLabel(row: PurchaseInfo & { origin: string; expense: string }) {
  const { purchaseType, purchaseName } = purchaseInfo(row);
  return [purchaseType, purchaseName, schedule(row).mode==="monthly"?"Mensal":""].filter(Boolean).join(" · ");
}

function PurchaseFields({ row, onChange, section }: {
  section?: "details" | "payment";
  row: PurchaseInfo & { origin: string; expense: string };
  onChange: (patch: PurchaseInfo) => void;
}) {
  if (!isCardOrigin(row.origin) || !isInvoiceExpense(row.expense)) return null;
  const plan=schedule(row);
  return <>
    {section!=="payment" && <>
    <Field label="Nome da compra">
      <input className="sheet-input" aria-label="Nome da compra" maxLength={80}
        placeholder="Ex.: Netflix ou Shopee" value={row.purchaseName || ""}
        onChange={e => onChange({ purchaseName: e.currentTarget.value })} />
    </Field>
    <Field label="Tipo de compra">
      <select className="sheet-input" aria-label="Tipo de compra" value={row.purchaseType || ""}
        onChange={e => onChange({ purchaseType: e.currentTarget.value })}>
        <option value="">Escolha o tipo (opcional)</option>
        {purchaseTypes.map(type => <option key={type} value={type}>{type}</option>)}
      </select>
    </Field>
    </>}
    {section!=="details" && <>
    <div className="payment-frequency" role="group" aria-label="Repetição">
      <span>Repetição</span>
      <div>{([["once","Única"],["parts","Parcelada"],["monthly","Assinatura"]] as const).map(([mode,title])=>
        <button type="button" key={mode} aria-pressed={plan.mode===mode}
          onClick={()=>{if(mode!==plan.mode)onChange({repeatMode:mode,partNumber:undefined,partCount:undefined})}}>{title}</button>)}</div>
    </div>
    {plan.mode==="parts" && <>
      <Field label="Parcela atual"><input className="sheet-input" inputMode="numeric" maxLength={3}
        value={row.partNumber ?? String(plan.part)} onChange={e=>onChange({partNumber:e.currentTarget.value.replace(/\D/g,"")})}/></Field>
      <Field label="Total de parcelas"><input className="sheet-input" inputMode="numeric" maxLength={3} placeholder="Ex.: 10"
        value={row.partCount ?? (plan.count ? String(plan.count) : "")} onChange={e=>onChange({partCount:e.currentTarget.value.replace(/\D/g,"")})}/></Field>
      <small>Informe o valor de uma parcela. A última encerra a compra automaticamente.</small>
    </>}
    {plan.mode==="monthly" && <small>Repete todo mês. Para encerrar, selecione “Única” na última cobrança.</small>}
    {row.stopBefore && <small>Repetição encerrada antes de {row.stopBefore}.</small>}
    </>}
  </>;
}

type Entry = PurchaseInfo & { id: number; person: string; origin: string; expense: string; value: number; purchaseDate?: string; invoiceOwnerUserId?: string | null };
type InvoiceEntry = Entry & { sourceMonth: string };
type InvoiceCycleGroup = { month: string; entries: InvoiceEntry[] };
type HistoryRowEntry = Entry & { sourceMonth?: string };
type ExpenseForm = PurchaseInfo & { person: string; origin: string; expense: string; value: string; purchaseDate: string; invoiceMonth?: string };
type PendingSyncConflict = { localPayload: Record<string, unknown>; remotePayload: Record<string, unknown> | null; remoteUpdatedAt: string | null };
type MonthlySummary = { salary: number; expenses: number; card: number };
type IndicatorKey = "salary" | "expenses" | "leftover" | "card";
type IndicatorSettings = Record<IndicatorKey, boolean>;
type ThemePalette = { primary: string; background: string; card: string; text: string; end?: string; angle?: number };
type AppIcon = "finance-wallet" | "finance-chart" | "finance-coin" | "finance-piggy";
const appIconOptions: { id: AppIcon; label: string }[] = [{ id: "finance-wallet", label: "Carteira" }, { id: "finance-chart", label: "Gráfico" }, { id: "finance-coin", label: "Moeda" }, { id: "finance-piggy", label: "Cofrinho" }];
const emptyMonthlySummary = (): MonthlySummary => ({ salary: 0, expenses: 0, card: 0 });

const defaultPalette: ThemePalette = { primary: "#38a9e8", background: "#f0f9ff", card: "#d9f1ff", text: "#12344d" };
const gradientPresets = [["Petróleo","#08756f","#08756f"],["Esmeralda","#06543d","#15966c"],["Oceano","#164492","#287bc2"],["Dourado","#795018","#ae8739"],["Rosé","#8f3155","#c45f89"],["Grafite","#303030","#606775"],["Turquesa","#075b61","#159b94"],["Rubi","#881c39","#bc4056"],["Safira","#293779","#6269bc"],["Prata","#354e56","#4e6871"]];
const validColor = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
function gradientEnd(primary:string) {const {h,s}=hexToHsl(primary);return hslToHex(h,Math.max(.25,s),.43); }
function smartPalette(primary: string): ThemePalette {
  const { h, s } = hexToHsl(primary);
  const intensity = Math.max(0.28, Math.min(0.78, s || 0.45));
  return {
    primary: primary.toLowerCase(),
    background: hslToHex(h, Math.min(0.22, intensity * 0.34), 0.97),
    card: hslToHex(h, Math.min(0.34, intensity * 0.58), 0.93),
    text: hslToHex(h, Math.min(0.42, intensity * 0.7), 0.18),
  };
}
type AppSnapshot = { control?:Control; boldText: boolean; appIcon: AppIcon; people: string[]; origins: string[]; expenses: string[]; hiddenExpensesByMonth: Record<string, string[]>; paidExpenses: Record<string, boolean>; entries: Entry[]; archivedMonths: string[]; archivedData: Record<string, Entry[]>; summaries: Record<string, MonthlySummary>; indicatorSettings: Record<string, IndicatorSettings>; palette: ThemePalette; currentMonth: string; alertEmail: string; selectedPerson: string; reminderEnabled: boolean; billingCycleMigrationVersion?: number;
 reminderTime: string; reminderDay: number };

const localBackupKey = (userId: string) => `finance-json-backups:${userId}`;
const registerPluginForUpdate=registerPlugin<{check():Promise<{available:boolean;version?:string}>}>("FinanceUpdate");
const offlineCacheKey = (userId:string) => `finance-offline-cache:${userId}`;
const offlineBaseKey = (userId:string) => `finance-offline-base:${userId}`;
const localBackupResolvedKey = (userId: string) => `finance-json-backup-resolved:${userId}`;
const localDraftSavedAtKey = (userId: string) => `finance-state-draft-saved-at:${userId}`;
function journal(c:Control|undefined,label:string):Control{
 const prev=c||empty();
 return {...prev,log:[new Date().toLocaleString("pt-BR")+" · "+label,...prev.log].slice(0,60)};
}
function copiesFor(uid:string):Copy[]{
 if(!uid)return [];
 try{
  const k=localBackupKey(uid);
  return [...JSON.parse(localStorage.getItem(k)||"[]"),...JSON.parse(localStorage.getItem(k+":daily")||"[]")]
   .filter((c,i,a)=>c?.savedAt && c.snapshot && isSnapshotComplete(c.snapshot) && a.findIndex(x=>x.savedAt===c.savedAt)===i);
 }catch{return []}
}
function dailyBackup(uid:string,snapshot:AppSnapshot){
 if(!uid||!isSnapshotComplete(snapshot as unknown as Record<string,unknown>))return;
 const k=localBackupKey(uid)+":daily";
 const today=new Date().toDateString();
 const previous:Copy[]=JSON.parse(localStorage.getItem(k)||"[]");
 if(previous.some(c=>new Date(c.savedAt).toDateString()===today))return;
 writeVerified(localStorage,k,[{savedAt:new Date().toISOString(),snapshot},...previous].slice(0,7));
}
function saveLocalJsonBackup(userId: string, snapshot: AppSnapshot) {
  if (!isSnapshotComplete(snapshot as unknown as Record<string, unknown>)) return;
  try {
    const key = localBackupKey(userId);
    let previous: Array<{ savedAt: string; snapshot: AppSnapshot }> = [];
    try {
      const stored = JSON.parse(localStorage.getItem(key) || "[]");
      if (Array.isArray(stored)) previous = stored;
    } catch {
      previous = [];
    }
    const next = [{ savedAt: new Date().toISOString(), snapshot }, ...previous].slice(0, 12);
    localStorage.setItem(key, JSON.stringify(next));
  } catch (error) {
    console.warn("[Backup local] Não foi possível salvar o JSON:", error);
  }
}

async function saveMonthlySnapshotRow(row: Record<string, unknown>, initial?: {payload:unknown;source_updated_at:string|null} | null): Promise<{ written: boolean; error: Error | null }> {
  const userId = String(row.user_id);
  const month = String(row.month);
  const sourceUpdatedAt = String(row.source_updated_at);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data: current, error: readError } = attempt===0&&initial!==undefined?{data:initial,error:null}:await supabase.from("finance_month_snapshots")
      .select("payload, source_updated_at")
      .eq("user_id", userId)
      .eq("month", month)
      .maybeSingle();
    if (readError) return { written: false, error: new Error(readError.message) };

    if (!current) {
      const { error: insertError } = await supabase.from("finance_month_snapshots").insert(row);
      if (!insertError) return { written: true, error: null };
      if (insertError.code === "23505") continue;
      return { written: false, error: new Error(insertError.message) };
    }

    const currentVersion = typeof current.source_updated_at === "string" ? current.source_updated_at : null;
    const versionOrder = currentVersion ? compareTimestamps(currentVersion, sourceUpdatedAt) : -1;
    if (versionOrder !== null && versionOrder > 0) return { written: false, error: null };
    if (versionOrder === 0 && sameSnapshot(current.payload, row.payload)) return { written: false, error: null };

    let updateQuery = supabase.from("finance_month_snapshots")
      .update({ payload: row.payload, source_updated_at: sourceUpdatedAt })
      .eq("user_id", userId)
      .eq("month", month);
    updateQuery = currentVersion ? updateQuery.eq("source_updated_at", currentVersion) : updateQuery.is("source_updated_at", null);
    const { data: updated, error: updateError } = await updateQuery.select("source_updated_at").maybeSingle();
    if (updateError) return { written: false, error: new Error(updateError.message) };
    if (updated) return { written: true, error: null };
  }
  return { written: false, error: new Error(`O snapshot de ${month} mudou repetidamente; tente sincronizar novamente.`) };
}

async function saveMonthlySnapshots(userId: string, snapshot: AppSnapshot, sourceUpdatedAt: string) {
  snapshot = reconcileDerivedSummaries(snapshot);
  const months = Array.from(new Set([
    snapshot.currentMonth,
    ...Object.keys(snapshot.summaries),
    ...Object.keys(snapshot.archivedData),
  ].filter(Boolean)));
  const rows = months.map((month) => ({
    user_id: userId,
    month,
    payload: {
      version: 1,
      month,
      entries: snapshot.currentMonth === month ? snapshot.entries : (snapshot.archivedData[month] || []),
      summary: snapshot.summaries[month] || emptyMonthlySummary(),
      people: snapshot.people,
      origins: snapshot.origins,
      expenses: snapshot.expenses,
      hiddenExpensesByMonth: { [month]: snapshot.hiddenExpensesByMonth[month] || [] },
      paidExpenses: Object.fromEntries(Object.entries(snapshot.paidExpenses).filter(([key]) => key.startsWith(`${month}::`))),
      indicatorSettings: snapshot.indicatorSettings,
      palette: snapshot.palette,
      selectedPerson: snapshot.selectedPerson,
      currentMonth: snapshot.currentMonth,
      boldText: snapshot.boldText,
      appIcon: snapshot.appIcon,
    },
    updated_at: new Date().toISOString(),
    source_updated_at: sourceUpdatedAt,
  }));
  if (!rows.length) return null;
  const {data:existing,error:readError}=await supabase.from("finance_month_snapshots").select("month,payload,source_updated_at").eq("user_id",userId).in("month",months);
  if(readError)return new Error(readError.message);
  const byMonth=new Map((existing||[]).map(row=>[row.month,row]));
  const results = await Promise.all(rows.map((row) => saveMonthlySnapshotRow(row,byMonth.get(row.month)||null)));
  const failedResult = results.find((result) => result.error);
  if (failedResult?.error) return failedResult.error;
  const historyRows = rows.filter((_, index) => results[index].written).map(({ updated_at: _updatedAt, ...row }) => row);
  if (!historyRows.length) return null;
  const { error: historyError } = await supabase.from("finance_month_snapshot_history").insert(historyRows);
  return historyError ? new Error(historyError.message) : null;
}

const initialEntries: Entry[] = [
  { id: 1, person: "Vanessa", origin: "CARTÃO", expense: "FATURA", value: 10.9 },
  { id: 2, person: "Pai", origin: "CARTÃO", expense: "FATURA", value: 40 },
  { id: 3, person: "Mãe", origin: "CARTÃO", expense: "FATURA", value: 20 },
  { id: 4, person: "Wesly", origin: "CARTÃO", expense: "FATURA", value: 47.49 },
  { id: 5, person: "Wesly", origin: "DESPESAS SIMPLES", expense: "ACADEMIA", value: 85 },
  { id: 6, person: "Wesly", origin: "CARTÃO", expense: "FATURA", value: 48.76 },
  { id: 7, person: "Wesly", origin: "CARTÃO", expense: "FATURA", value: 105.7 },
  { id: 8, person: "Cristiano", origin: "CARTÃO", expense: "FATURA", value: 16.71 },
  { id: 9, person: "Wesly", origin: "CARTÃO", expense: "FATURA", value: 10 },
  { id: 10, person: "Wesly", origin: "CARTÃO", expense: "FATURA", value: 17.7 },
  { id: 11, person: "Wesly", origin: "DESPESAS SIMPLES", expense: "INTERNET", value: 80 },
  { id: 12, person: "Wesly", origin: "DESPESAS SIMPLES", expense: "CASA", value: 588 },
];

const defaultPeople: string[] = [];
const defaultOrigins: string[] = [];
const defaultExpenses: string[] = [];
const defaultIndicatorSettings: Record<string, IndicatorSettings> = {
  Wesly: { salary: true, expenses: true, leftover: true, card: true },
  Pai: { salary: false, expenses: true, leftover: false, card: true },
  Mãe: { salary: false, expenses: true, leftover: false, card: true },
  Vanessa: { salary: false, expenses: true, leftover: false, card: true },
  Cristiano: { salary: false, expenses: true, leftover: false, card: true },
  Vô: { salary: false, expenses: true, leftover: false, card: true },
};
function readIndicatorSettings(): Record<string, IndicatorSettings> {
  try {
    const stored = JSON.parse(localStorage.getItem("wesly-indicator-settings") || "null");
    return stored && typeof stored === "object" ? { ...defaultIndicatorSettings, ...stored } : defaultIndicatorSettings;
  } catch {
    return defaultIndicatorSettings;
  }
}
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const monthNames = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const legacyStorageKeys = ["wesly-people", "wesly-origins", "wesly-expenses", "wesly-current-month", "wesly-archived-months", "wesly-archived-data", "wesly-current-entries", "wesly-monthly-summaries", "wesly-indicator-settings"];

function parseAmount(input: string) { return parseMoney(input); }
function normalizedLabel(value: string) {
  return value.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleUpperCase("pt-BR");
}
function isCardOrigin(value: string) {
  return isRecordedCard(value);
}
function isInvoiceExpense(value: string) {
  return isRecordedInvoice(value);
}
const WESLY_CARD_CLOSING_DAY = 6;
const WESLY_FATURA_MIGRATION_VERSION = 3;
function isWeslyFaturaEntry(person: string, origin: string, expense: string) {
  return normalizedLabel(person) === "WESLY" && isCardOrigin(origin) && isInvoiceExpense(expense);
}
function displayedExpenseCategories(expenses: string[]) {
  const firstInvoiceCategory = expenses.findIndex(isInvoiceExpense);
  return expenses.filter((expense, index) => !isInvoiceExpense(expense) || index === firstInvoiceCategory);
}
function getExpenseValueForCategory(expense: string, entries: Entry[], weslyInvoiceEntries: InvoiceEntry[], selectedPerson: string) {
  if (normalizedLabel(selectedPerson) === "WESLY" && isInvoiceExpense(expense)) {
    return weslyInvoiceEntries .reduce((sum, entry) => sumMoney([sum, entry.value]), 0);
  }
  return entries.filter((entry) => entry.person === selectedPerson && entry.expense === expense) .reduce((sum, entry) => sumMoney([sum, entry.value]), 0);
}
function calculatePaidExpenseTotal(month: string, expenses: string[], entries: Entry[], invoiceCycles: InvoiceCycleGroup[], selectedPerson: string, paidExpenses: Record<string, boolean>, currentInvoiceMonth: string) {
  const regularPaidTotal = displayedExpenseCategories(expenses).filter((expense) => !isInvoiceExpense(expense)).reduce((sum, expense) => (
    isPaidExpense(paidExpenses, month, expense)
      ? sumMoney([sum, getExpenseValueForCategory(expense, entries, [], selectedPerson)])
      : sum
  ), 0);
  const paidInvoiceTotal = sumMoney(invoiceCycles.filter(group => group.month === currentInvoiceMonth && getInvoicePaidStatus(paidExpenses, group.month) === true).flatMap(group => group.entries.map(entry => entry.value)));
  return sumMoney([regularPaidTotal, paidInvoiceTotal]);
}
function entryFingerprint(entry: Entry) {
  return JSON.stringify([entry.id, normalizedLabel(entry.person), normalizedLabel(entry.origin), normalizedLabel(entry.expense), entry.value, entry.purchaseDate || "", ...Object.values(purchaseInfo(entry))]);
}
function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object).filter((key) => object[key] !== undefined).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(object[key])}`).join(",")}}`;
  }
  const encoded = JSON.stringify(value);
  return encoded === undefined ? "null" : encoded;
}
function sameSnapshot(left: unknown, right: unknown) {
  return stableStringify(left) === stableStringify(right);
}
function sameFinancialSnapshot(left: Record<string, unknown>, right: Record<string, unknown>) {
  // Excluir apenas preferências de aparência, navegação e lembretes.
  const presentation = new Set(["boldText","appIcon","palette","currentMonth","selectedPerson","alertEmail","reminderEnabled","reminderTime","reminderDay"]);
  const financial = (v:Record<string,unknown>)=>{
    const data=Object.fromEntries(Object.entries(v).filter(([k])=>!presentation.has(k)));
    if(Array.isArray(data.entries)&&data.archivedData&&typeof data.currentMonth==="string"&&isValidMonth(data.currentMonth)){
      const archive=data.archivedData as Record<string,Entry[]>;
      if(!archive[data.currentMonth]){
        data.archivedData={...archive,[data.currentMonth]:data.entries};
        delete data.entries;
        if(Array.isArray(data.archivedMonths))data.archivedMonths=Array.from(new Set([...data.archivedMonths,v.currentMonth])).sort();
      }
    }
    return data;
  };
  return sameSnapshot(financial(left), financial(right));
}
function emptyRegistrationForm(): ExpenseForm {
  return { person: "", origin: "", expense: "", value: "", purchaseDate: localDateInputValue() };
}
function localDateInputValue() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
function validPurchaseDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
function formatPurchaseDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}
function previousMonth(label: string) {
  const [month, yearText] = label.split(" ");
  const index = monthNames.indexOf(month);
  const year = Number(yearText) || new Date().getFullYear();
  if (index < 0) return label;
  return `${monthNames[(index + 11) % 12]} ${index === 0 ? year - 1 : year}`;
}
function monthOrdinal(label: string) {
  const [month, yearText] = label.split(" ");
  const index = monthNames.indexOf(month);
  const year = Number(yearText);
  return index < 0 || !Number.isFinite(year) ? null : year * 12 + index;
}
function getInvoicePaidStatus(paidExpenses: Record<string, boolean>, invoiceMonth: string, legacyMonth?: string) {
  const currentKey = paidExpenseKey(invoiceMonth, "FATURA");
  if (typeof paidExpenses[currentKey] === "boolean") return paidExpenses[currentKey];
  if (legacyMonth) {
    const legacyKey = paidExpenseKey(legacyMonth, "FATURA");
    if (typeof paidExpenses[legacyKey] === "boolean") return paidExpenses[legacyKey];
  }
  return undefined;
}
function migrateLegacyWeslyFaturaEntries(payload: Record<string, unknown>) {
  // Never reassign saved entries during migration or loading.
  const versioned = Number(payload.billingCycleMigrationVersion) >= WESLY_FATURA_MIGRATION_VERSION
    ? payload : {...payload, billingCycleMigrationVersion: WESLY_FATURA_MIGRATION_VERSION};
  const repaired = reconcileDerivedSummaries(versioned);
  return { payload: repaired, changed: repaired !== payload, moved: 0 };
}
function isSimpleOrigin(value: string) {
  return ["CONTA SIMPLES", "DESPESAS SIMPLES"].includes(normalizedLabel(value));
}
function hexToHsl(hex: string) {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0;
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  return { h: Math.round((h + 360) % 360), s, l };
}
function hslToHex(h: number, s: number, l: number) {
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const x = chroma * (1 - Math.abs((h / 60) % 2 - 1));
  const m = l - chroma / 2;
  const [r, g, b] = h < 60 ? [chroma, x, 0] : h < 120 ? [x, chroma, 0] : h < 180 ? [0, chroma, x] : h < 240 ? [0, x, chroma] : h < 300 ? [x, 0, chroma] : [chroma, 0, x];
  return `#${[r, g, b].map((channel) => Math.round((channel + m) * 255).toString(16).padStart(2, "0")).join("")}`;
}

function readLegacyState(): Record<string, unknown> | null {
  const readText = (key: string) => {
    try { return localStorage.getItem(key); } catch { return null; }
  };
  const readJson = (key: string) => {
    try { return JSON.parse(readText(key) || "null"); } catch { return null; }
  };
  const value = {
    people: readJson("wesly-people"),
    origins: readJson("wesly-origins"),
    expenses: readJson("wesly-expenses"),
    currentMonth: readText("wesly-current-month"),
    archivedMonths: readJson("wesly-archived-months"),
    archivedData: readJson("wesly-archived-data"),
    entries: readJson("wesly-current-entries"),
    summaries: readJson("wesly-monthly-summaries"),
    indicatorSettings: readJson("wesly-indicator-settings"),
  };
  return Object.values(value).some((item) => item !== null) ? value : null;
}

function applyCloudState(payload: Record<string, unknown> | null, setters: {
  setPeople: (value: string[]) => void;
  setOrigins: (value: string[]) => void;
  setExpenses: (value: string[]) => void;
  setHiddenExpensesByMonth: (value: Record<string, string[]>) => void;
  setPaidExpenses: (value: Record<string, boolean>) => void;
  setEntries: (value: Entry[]) => void;
  setArchivedMonths: (value: string[]) => void;
  setArchivedData: (value: Record<string, Entry[]>) => void;
  setSummaries: (value: Record<string, MonthlySummary>) => void;
  setIndicatorSettings: (value: Record<string, IndicatorSettings>) => void;
  setPalette: (value: ThemePalette) => void;
  setCurrentMonth: (value: string) => void;
  setAlertEmail: (value: string) => void;
  setSelectedPerson: (value: string) => void;
  setReminderEnabled: (value: boolean) => void;
  setReminderTime: (value: string) => void;
  setReminderDay: (value: number) => void;
  setBoldText: (value: boolean) => void;
  setAppIcon: (value: AppIcon) => void;
}) {
  if (!payload) return;
  if (Array.isArray(payload.people)) setters.setPeople(payload.people as string[]);
  if (Array.isArray(payload.origins)) setters.setOrigins(payload.origins as string[]);
  if (Array.isArray(payload.expenses)) setters.setExpenses(payload.expenses as string[]);
  if (payload.hiddenExpensesByMonth && typeof payload.hiddenExpensesByMonth === "object" && !Array.isArray(payload.hiddenExpensesByMonth)) setters.setHiddenExpensesByMonth(payload.hiddenExpensesByMonth as Record<string, string[]>);
  if (payload.paidExpenses && typeof payload.paidExpenses === "object") setters.setPaidExpenses(normalizePaidExpenses(payload.paidExpenses, typeof payload.currentMonth === "string" ? payload.currentMonth : calendarMonth()));
  if (Array.isArray(payload.entries)) setters.setEntries(payload.entries as Entry[]);
  if (Array.isArray(payload.archivedMonths)) setters.setArchivedMonths(payload.archivedMonths as string[]);
  if (payload.archivedData && typeof payload.archivedData === "object") setters.setArchivedData(payload.archivedData as Record<string, Entry[]>);
  if (payload.summaries && typeof payload.summaries === "object") setters.setSummaries(payload.summaries as Record<string, MonthlySummary>);
  if (payload.indicatorSettings && typeof payload.indicatorSettings === "object") setters.setIndicatorSettings(payload.indicatorSettings as Record<string, IndicatorSettings>);
  if (payload.palette && typeof payload.palette === "object") {
    const saved = payload.palette as Partial<ThemePalette>;
    const primary = validColor(saved.primary) ? saved.primary.toLowerCase() : defaultPalette.primary;
    setters.setPalette({...smartPalette(primary), ...(validColor(saved.end) ? {end:saved.end} : {}), ...([90,135,180].includes(saved.angle || 0) ? {angle:saved.angle} : {})});
  }
  if (typeof payload.currentMonth === "string") setters.setCurrentMonth(payload.currentMonth);
  if (typeof payload.alertEmail === "string") setters.setAlertEmail(payload.alertEmail);
  if (typeof payload.selectedPerson === "string") setters.setSelectedPerson(payload.selectedPerson);
  if (typeof payload.reminderEnabled === "boolean") setters.setReminderEnabled(payload.reminderEnabled);
  if (typeof payload.reminderTime === "string") setters.setReminderTime(payload.reminderTime);
  if (typeof payload.reminderDay === "number" && payload.reminderDay >= 1 && payload.reminderDay <= 31) setters.setReminderDay(payload.reminderDay);
  if (typeof payload.boldText === "boolean") setters.setBoldText(payload.boldText);
  if (typeof payload.appIcon === "string" && appIconOptions.some((option) => option.id === payload.appIcon)) setters.setAppIcon(payload.appIcon as AppIcon);
}

async function compareAndSaveFinanceState(userId: string, payload: AppSnapshot, expectedUpdatedAt: string | null) {
  payload = reconcileDerivedSummaries(payload);
  const previousTimestamp = expectedUpdatedAt ? Date.parse(expectedUpdatedAt) : 0;
  const updatedAt = new Date(Math.max(Date.now(), Number.isFinite(previousTimestamp) ? previousTimestamp + 1 : 0)).toISOString();
  if (expectedUpdatedAt) {
    const { data, error } = await supabase.from("finance_state")
      .update({ payload, updated_at: updatedAt })
      .eq("user_id", userId)
      .eq("updated_at", expectedUpdatedAt)
      .select("updated_at")
      .maybeSingle();
    return { updatedAt: data?.updated_at || updatedAt, error, conflict: !error && !data };
  }

  const { data, error } = await supabase.from("finance_state")
    .insert({ id: userId, user_id: userId, payload, updated_at: updatedAt })
    .select("updated_at")
    .maybeSingle();
  if (error?.code === "23505") return { updatedAt, error: null, conflict: true };
  return { updatedAt: data?.updated_at || updatedAt, error, conflict: !error && !data };
}

function compareTimestamps(left: string, right: string) {
  const leftMs = Date.parse(left), rightMs = Date.parse(right);
  if (!Number.isFinite(leftMs) || !Number.isFinite(rightMs)) return null;
  if (leftMs !== rightMs) return leftMs < rightMs ? -1 : 1;
  const subMillisecond = (value: string) => {
    const fraction = value.match(/\.(\d+)(?=Z|[+-]\d{2}:?\d{2}$)/i)?.[1] || "";
    return Number(fraction.padEnd(6, "0").slice(3, 6) || 0);
  };
  const leftRemainder = subMillisecond(left), rightRemainder = subMillisecond(right);
  return leftRemainder === rightRemainder ? 0 : leftRemainder < rightRemainder ? -1 : 1;
}

function calendarMonth() { const now = new Date(); return `${monthNames[now.getMonth()]} ${now.getFullYear()}`; }
function reminderTarget(now: Date, selectedDay: number) {
  let year = now.getFullYear();
  let monthIndex = now.getMonth();
  let lastDay = new Date(year, monthIndex + 1, 0).getDate();
  let day = Math.min(selectedDay, lastDay);
  if (now.getDate() > day) {
    monthIndex += 1;
    if (monthIndex > 11) { monthIndex = 0; year += 1; }
    lastDay = new Date(year, monthIndex + 1, 0).getDate();
    day = Math.min(selectedDay, lastDay);
  }
  return { day, month: `${monthNames[monthIndex]} ${year}` };
}
function monthEndReminderKey(userId: string, month: string) { return `finance-month-end-reminder:${userId}:${month}`; }
async function showMonthEndReminder(userId: string, month: string) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const key = monthEndReminderKey(userId, month);
  if (localStorage.getItem(key) === "sent") return;
  const title = "Lembrete de pagamento";
  const options: NotificationOptions = { body: `Confira e marque as contas pagas de ${month}.`, icon: "/icons/premium-petrol-web-192.png", badge: "/icons/premium-petrol-web-192.png", tag: `finance-month-end-${month}` };
  try {
    const registration = await navigator.serviceWorker?.ready;
    if (registration?.showNotification) await registration.showNotification(title, options);
    else new Notification(title, options);
    localStorage.setItem(key, "sent");
  } catch (error) {
    console.warn("[Notificação] Não foi possível mostrar o lembrete:", error);
  }
}
function hasAnyDetailedEntries(payload: Record<string, unknown> | null) {
  if (!payload) return false;
  if (Array.isArray(payload.entries) && payload.entries.length > 0) return true;
  const archivedData = payload.archivedData;
  return Boolean(archivedData && typeof archivedData === "object" && !Array.isArray(archivedData) && Object.values(archivedData as Record<string, unknown>).some((value) => Array.isArray(value) && value.length > 0));
}
function hasRecoverableSnapshotData(payload: Record<string, unknown> | null) {
  if (!payload) return false;
  if (hasAnyDetailedEntries(payload)) return true;
  if (["people", "origins", "expenses", "archivedMonths"].some((key) => Array.isArray(payload[key]) && (payload[key] as unknown[]).length > 0)) return true;
  const summaries = isSnapshotRecord(payload.summaries) ? Object.values(payload.summaries) : [];
  if (summaries.some((summary) => isSnapshotRecord(summary) && [summary.salary, summary.expenses, summary.card].some((value) => typeof value === "number" && Number.isFinite(value) && value !== 0))) return true;
  if (["hiddenExpensesByMonth", "paidExpenses"].some((key) => isSnapshotRecord(payload[key]) && Object.keys(payload[key] as Record<string, unknown>).length > 0)) return true;
  const customSettings = isSnapshotRecord(payload.indicatorSettings) && !sameSnapshot(payload.indicatorSettings, defaultIndicatorSettings);
  const customPalette = isSnapshotRecord(payload.palette) && !sameSnapshot(payload.palette, defaultPalette);
  return Boolean(customSettings || customPalette || payload.alertEmail || payload.reminderEnabled || payload.boldText || (payload.appIcon && payload.appIcon !== "finance-wallet") || payload.selectedPerson);
}
function hasUnreflectedLocalEntries(localPayload: Record<string, unknown>, remotePayload: Record<string, unknown>) {
  const fingerprints = (payload: Record<string, unknown>) => {
    const current = Array.isArray(payload.entries) ? payload.entries as Entry[] : [];
    const archived = payload.archivedData && typeof payload.archivedData === "object" && !Array.isArray(payload.archivedData)
      ? Object.values(payload.archivedData as Record<string, unknown>).flatMap((rows) => Array.isArray(rows) ? rows as Entry[] : [])
      : [];
    return new Set([...current, ...archived].filter((entry) => entry && typeof entry === "object" && typeof entry.id === "number" && typeof entry.person === "string" && typeof entry.origin === "string" && typeof entry.expense === "string" && typeof entry.value === "number").map(entryFingerprint));
  };
  const remoteFingerprints = fingerprints(remotePayload);
  return Array.from(fingerprints(localPayload)).some((fingerprint) => !remoteFingerprints.has(fingerprint));
}
function isSnapshotRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
function isSnapshotComplete(value: Record<string, unknown>) {
  return ["people", "origins", "expenses", "entries", "archivedMonths"].every((key) => Array.isArray(value[key]))
    && ["archivedData", "summaries", "hiddenExpensesByMonth", "paidExpenses", "indicatorSettings", "palette"].every((key) => isSnapshotRecord(value[key]))
    && ["appIcon", "currentMonth", "alertEmail", "selectedPerson", "reminderTime"].every((key) => typeof value[key] === "string")
    && typeof value.boldText === "boolean" && typeof value.reminderEnabled === "boolean" && Number.isFinite(value.reminderDay);
}
function readNewestLocalJsonBackup(userId: string): { snapshot: Record<string, unknown>; savedAt: number } | null {
  try {
    const backups = JSON.parse(localStorage.getItem(localBackupKey(userId)) || "[]") as Array<{ savedAt?: string; snapshot?: unknown }>;
    if (!Array.isArray(backups)) return null;
    const candidates = backups
      .filter((item) => isSnapshotRecord(item?.snapshot))
      .map((item) => ({ snapshot: item.snapshot as Record<string, unknown>, savedAt: Date.parse(item.savedAt || "") }))
      .filter((item) => Number.isFinite(item.savedAt))
      .sort((left, right) => right.savedAt - left.savedAt);
    const newest = candidates[0];
    if (!newest || isSnapshotComplete(newest.snapshot)) return newest || null;
    const newestComplete = candidates.find((item) => isSnapshotComplete(item.snapshot));
    if (!newestComplete) return null;
    const snapshot = recoverBackup(newestComplete.snapshot, newest.snapshot);
    if (!isSnapshotComplete(snapshot)) return newestComplete;
    return { snapshot, savedAt: newest.savedAt };
  } catch {
    return null;
  }
}
function nextMonth(label: string) { return nextMonthSafe(label); }

export default function Home() {
  const [tab, setTab] = useState("PAINEL");
  const [availableUpdate,setAvailableUpdate]=useState<string|null>(null);
  const [menuOpen,setMenuOpen]=useState(false);
  const [settingsTab,setSettingsTab]=useState("Aparência");
  const [notificationReliability,setNotificationReliability]=useState<{exact:boolean;unrestricted:boolean;granted:boolean}|null>(null);
  useEffect(()=>{if(!Capacitor.isNativePlatform())return;const refresh=()=>{if(document.visibilityState==="visible")void NativeReminder.reliability().then(setNotificationReliability).catch(()=>{});};refresh();document.addEventListener("visibilitychange",refresh);return()=>document.removeEventListener("visibilitychange",refresh);},[]);
  const [cardClosing,setCardClosing]=useState(()=>Number(localStorage.getItem("finance-notify-closing")||0));
  const [cardDue,setCardDue]=useState(()=>Number(localStorage.getItem("finance-notify-due")||0));
  const [mascotActive,setMascotActive]=useState(false);
  const [customGradient,setCustomGradient]=useState(false);
  const {mode,setMode}=useTheme();
  useEffect(()=>{if(!menuOpen)return;const close=(e:KeyboardEvent)=>{if(e.key==="Escape")setMenuOpen(false)};window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close)},[menuOpen]);
  const [boldText, setBoldText] = useState(false);
  const [appIcon, setAppIcon] = useState<AppIcon>("finance-wallet");
  const [people, setPeople] = useState<string[]>(defaultPeople);
  const [origins, setOrigins] = useState<string[]>(defaultOrigins);
  const [expenses, setExpenses] = useState<string[]>(defaultExpenses);
  const [hiddenExpensesByMonth, setHiddenExpensesByMonth] = useState<Record<string, string[]>>({});
  const [paidExpenses, setPaidExpenses] = useState<Record<string, boolean>>({});
  const [control,setControl]=useState<Control|undefined>();
  const [alertTick,bumpAlert]=useState(0);
  const [backupWarn,setBackupWarn]=useState(false);
  const [selectedPerson, setSelectedPerson] = useState("");
  const [showInvoiceShare,setShowInvoiceShare]=useState(false);
  const [currentMonth, setCurrentMonth] = useState(calendarMonth);
  const [archivedMonths, setArchivedMonths] = useState<string[]>([]);
  const [archivedData, setArchivedData] = useState<Record<string, Entry[]>>({});
  const [entries, setEntries] = useState<Entry[]>([]);
  const [storedSummaries, setSummaries] = useState<Record<string, MonthlySummary>>({});
  // Derive only the two aggregate fields; keep salary and other manual values intact.
  const summaries = useMemo(() => reconcileDerivedSummaries({entries, archivedData, currentMonth, summaries: storedSummaries}).summaries, [entries, archivedData, currentMonth, storedSummaries]);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<ExpenseForm>(emptyRegistrationForm);
  const [useInvoiceMonth,setUseInvoiceMonth]=useState(false);
  const [invoicePrefRequest,setInvoicePrefRequest]=useState(0);
  const [invoicePrefPending,setInvoicePrefPending]=useState(false);
  const invoicePrefBusyRef=useRef(false);
  const [billView,setBillView]=useState({key:"",context:"",month:""});
  const lastSubmittedFormRef = useRef<ExpenseForm | null>(null);
  const [message, setMessage] = useState("");
  const [showNewMonthConfirm, setShowNewMonthConfirm] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showIconPicker, setShowIconPicker] = useState(false);
  const [showSalaryEditor, setShowSalaryEditor] = useState(false);
  const [salaryDraft, setSalaryDraft] = useState("");
  const [showSalary, setShowSalary] = useState(false);
  const [indicatorSettings, setIndicatorSettings] = useState<Record<string, IndicatorSettings>>({});
  const [palette, setPalette] = useState<ThemePalette>(defaultPalette);
  const [showMascot, setShowMascot] = useState(() => { try { return localStorage.getItem("finance-mascot-visible") !== "false"; } catch { return true; } });
  const [alertEmail, setAlertEmail] = useState("");
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState("20:00");
  const [reminderDay, setReminderDay] = useState(28);
  const [accountLabel, setAccountLabel] = useState("usuário");
  const [cloudLoaded, setCloudLoaded] = useState(false);
  const [networkOnline,setNetworkOnline]=useState(navigator.onLine);
  const [pendingLocal,setPendingLocal]=useState(false);
  const [syncReceipt,setSyncReceipt]=useState<{uid:string;at:number}|null>(null);
  const [syncFailed,setSyncFailed]=useState(false);
  const [syncClock,setSyncClock]=useState(Date.now);
  useEffect(()=>{const tick=()=>setSyncClock(Date.now());const timer=window.setInterval(tick,15000);document.addEventListener("visibilitychange",tick);return()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",tick)}},[]);
  useEffect(()=>{const update=()=>setNetworkOnline(navigator.onLine);window.addEventListener("online",update);window.addEventListener("offline",update);return()=>{window.removeEventListener("online",update);window.removeEventListener("offline",update)}},[]);
  const [cloudLoadError, setCloudLoadError] = useState("");
  const [legacyRecoveryPayload, setLegacyRecoveryPayload] = useState<Record<string, unknown> | null>(null);
  const [legacyRecoveryError, setLegacyRecoveryError] = useState("");
  const [syncConflict, setSyncConflict] = useState<PendingSyncConflict | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const writeInFlightRef = useRef(false);
  const queuedSyncRef = useRef(false);
  const [backupPending,setBackupPending]=useState(false);
  const [autoSyncing,setAutoSyncing]=useState(false);
  const lastSnapshotRef = useRef<AppSnapshot | null>(null);
  const undoSnapshotRef = useRef<AppSnapshot | null>(null);
  const skipHistoryRef = useRef(false);
  const persistTimerRef = useRef<number | null>(null);
  const userIdRef = useRef<string | null>(null);
  const skipNextPersistRef = useRef(false);
  const hydratingRef = useRef(false);
  const latestSnapshotRef = useRef<AppSnapshot | null>(null);
  const lastCloudUpdatedAtRef = useRef<string | null>(null);
  const syncConflictRefreshSequenceRef = useRef(0);
  const localDirtyRef = useRef(false);
  const pendingSyncConflictRef = useRef<PendingSyncConflict | null>(null);
  const legacyImportPendingRef = useRef(false);
  latestSnapshotRef.current = { boldText, appIcon, people, origins, expenses, hiddenExpensesByMonth, paidExpenses, control, entries, archivedMonths, archivedData, summaries, indicatorSettings, palette, currentMonth, alertEmail, selectedPerson, reminderEnabled, reminderTime, reminderDay, billingCycleMigrationVersion: WESLY_FATURA_MIGRATION_VERSION };

  useEffect(() => {
    const saveBeforeLeaving = () => {
      const userId = userIdRef.current;
      const snapshot = latestSnapshotRef.current;
      if (userId && snapshot && localDirtyRef.current && !pendingSyncConflictRef.current) { try { writeVerified(localStorage,`finance-state-draft:${userId}`,snapshot); localStorage.setItem(localDraftSavedAtKey(userId),String(Date.now())); } catch { console.warn("Não foi possível persistir o rascunho ao fechar."); } saveLocalJsonBackup(userId,snapshot); }
    };
    const onVisibilityChange = () => { if (document.visibilityState === "hidden") saveBeforeLeaving(); };
    window.addEventListener("pagehide", saveBeforeLeaving);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", saveBeforeLeaving);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    const title = accountLabel !== "usuário" ? `Finanças de ${accountLabel}` : "Finanças";
    document.title = title;
    const appTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    appTitle?.setAttribute("content", title);
    return () => {
      document.title = "Finanças";
      appTitle?.setAttribute("content", "Finanças");
    };
  }, [accountLabel]);

  useEffect(() => {
    const iconPath = Capacitor.isNativePlatform() ? "/icons/premium-petrol-192.png" : "/icons/premium-petrol-web-192.png";
    document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.setAttribute("href", iconPath);
    document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')?.setAttribute("href", iconPath);
    document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.setAttribute("href", `/manifests/${appIcon}.webmanifest?v=27`);
  }, [appIcon]);
  useEffect(() => {
    let active = true;
    const loadCloudState = async () => {
      let localIdentity = Capacitor.isNativePlatform() ? offlineUser() : null;
      if(localIdentity && navigator.onLine){const uid=localIdentity.id;const candidates=[readDraft<Record<string,unknown>>(localStorage,`finance-state-draft:${uid}`),readDraft<Record<string,unknown>>(localStorage,offlineCacheKey(uid)),readDraft<Record<string,unknown>>(localStorage,localBackupResolvedKey(uid)),readNewestLocalJsonBackup(uid)?.snapshot];if(!candidates.some(v=>v&&isSnapshotComplete(v))){try{await restoreOnline(supabase.auth);localIdentity=null;}catch{}}}
      const { data: userData, error: userError } = localIdentity ? {data:{user:null},error:null} : await supabase.auth.getUser();
      const user = localIdentity || userData.user;
      if (userError || !user) {
        setCloudLoadError("Não foi possível identificar sua conta. Volte ao acesso seguro e tente novamente.");setCloudLoaded(true);
        return;
      }
      userIdRef.current = user.id;
      setSyncReceipt(null);setSyncFailed(false);
      try{
        const decision=invoicePreferenceDecision(localStorage,user.id,localIdentity?undefined:user.user_metadata?.[invoiceAccountField]);
        setUseInvoiceMonth(decision.enabled);setInvoicePrefPending(decision.upload!==undefined);
        if(decision.upload===undefined)localStorage.setItem(invoicePreferenceKey(user.id),String(decision.enabled));
      }catch{setUseInvoiceMonth(false);setInvoicePrefPending(false);}
      const metadata = user.user_metadata as { full_name?: string; name?: string } | undefined;
      setAccountLabel(metadata?.full_name?.trim() || metadata?.name?.trim() || user.email || "usuário");
      const { data, error } = localIdentity ? {data:null,error:new Error("Offline")} : await supabase.from("finance_state").select("user_id, payload, updated_at").eq("user_id", user.id).maybeSingle();
      if (!active) return;
      if (data && data.user_id !== user.id) { setCloudLoadError("Não foi possível confirmar a titularidade dos dados."); setCloudLoaded(true); return; }
      if (error) {
        const localDraftKey = `finance-state-draft:${user.id}`;
        const draft=readDraft<Record<string,unknown>>(localStorage,localDraftKey);
        const cache=readDraft<Record<string,unknown>>(localStorage,offlineCacheKey(user.id));
        const resolved=readDraft<Record<string,unknown>>(localStorage,localBackupResolvedKey(user.id));
        const backup=readNewestLocalJsonBackup(user.id)?.snapshot || null;
        const recovery=chooseOfflineSnapshot(draft,cache,resolved,backup,isSnapshotComplete);
        if(!recovery){
          setCloudLoadError("Nenhuma cópia completa desta conta foi encontrada. Conecte à internet uma vez para preparar o modo offline.");
          setCloudLoaded(true);return;
        }
        const migration=migrateLegacyWeslyFaturaEntries(recovery.snapshot);
        const payload=migration.payload as Record<string,unknown>;
        // Historical backups without a verified revision must never overwrite cloud data automatically.
        lastCloudUpdatedAtRef.current=recovery.source==="backup"||recovery.source==="resolved"?null:readDraft<string>(localStorage,offlineBaseKey(user.id));
        const pending=recovery.source==="draft"||recovery.source==="backup"||migration.changed;
        localDirtyRef.current=pending;setPendingLocal(pending);
        hydratingRef.current=true;skipNextPersistRef.current=false;
        if(pending){try{writeVerified(localStorage,localDraftKey,payload);localStorage.setItem(localDraftSavedAtKey(user.id),String(Date.now()));}catch{setCloudLoadError("Falha ao proteger os registros locais. Não limpe os dados do aplicativo.");setCloudLoaded(true);return;}}
        applyPayloadToState(payload);setCloudLoadError("");setCloudLoaded(true);
        notify("Painel carregado do aparelho.");
        return;
      }
      const loadedUpdatedAt = typeof data?.updated_at === "string" && Number.isFinite(Date.parse(data.updated_at)) ? data.updated_at : null;
      lastCloudUpdatedAtRef.current = loadedUpdatedAt;
      const localDraftKey = `finance-state-draft:${user.id}`;
      let localDraft: Record<string, unknown> | null = null;
      try { localDraft = JSON.parse(localStorage.getItem(localDraftKey) || "null") as Record<string, unknown> | null; } catch { localDraft = null; }
      if (!isSnapshotRecord(localDraft)) localDraft = null;
      const rawCloudState = data?.payload;
      const cloudState = rawCloudState && typeof rawCloudState === "object" && !Array.isArray(rawCloudState) && Object.keys(rawCloudState).length > 0
        ? rawCloudState as Record<string, unknown>
        : null;
      const localDraftNormalized = localDraft ? migrateLegacyWeslyFaturaEntries(localDraft).payload : null;
      const cloudStateNormalized = cloudState ? migrateLegacyWeslyFaturaEntries(cloudState).payload : null;
      const localDraftMatchesCloud = Boolean(localDraft && cloudStateNormalized && sameSnapshot(localDraftNormalized, cloudStateNormalized));
      if (localDraftMatchesCloud) {
        localStorage.removeItem(localDraftKey);
        localStorage.removeItem(localDraftSavedAtKey(user.id));
        localDraft = null;
      }
      let recoveredFromBackup = false;
      const backupResolutionMatchesCloud = Boolean(cloudStateNormalized && localStorage.getItem(localBackupResolvedKey(user.id)) === stableStringify(cloudStateNormalized));
      const localBackup = !backupResolutionMatchesCloud ? readNewestLocalJsonBackup(user.id) : null;
      const draftSavedAt = Number(localStorage.getItem(localDraftSavedAtKey(user.id)) || 0);
      // Backups automáticos são cópias históricas, não rascunhos pendentes.
      // Uma cópia já sincronizada ou com diferenças apenas de visualização não
      // deve interromper a abertura. Rascunhos e diferenças financeiras continuam protegidos.
      const backupNormalized = localBackup ? migrateLegacyWeslyFaturaEntries(localBackup.snapshot).payload as Record<string, unknown> : null;
      const backupWasAcknowledged = Boolean(backupNormalized && localStorage.getItem(localBackupResolvedKey(user.id)) === stableStringify(backupNormalized));
      const backupDiffersFromCloud = Boolean(backupNormalized && cloudStateNormalized && !backupWasAcknowledged && !sameFinancialSnapshot(backupNormalized, cloudStateNormalized as Record<string, unknown>));
      const legacyStateWithoutCloud = !cloudState && !localDraft ? readLegacyState() : null;
      if (legacyStateWithoutCloud && !hasRecoverableSnapshotData(localBackup?.snapshot || null)) {
        setLegacyRecoveryPayload(legacyStateWithoutCloud);
        setLegacyRecoveryError("");
        return;
      }
      if (localBackup && !localDraft && (!cloudState || backupDiffersFromCloud)) {
        localDraft = localBackup.snapshot;
        recoveredFromBackup = true;
        localStorage.setItem(localDraftKey, JSON.stringify(localDraft));
        localStorage.setItem(localDraftSavedAtKey(user.id), String(Date.now()));
      } else if (localBackup && localDraft && (!cloudState || backupDiffersFromCloud)) {
        const backupIsNewer = localBackup.savedAt > draftSavedAt;
        if (!isSnapshotComplete(localDraft)) {
          const recovered=recoverBackup(localBackup.snapshot,localDraft);
          writeVerified(localStorage, "finance-incomplete-draft:"+user.id+":"+Date.now(), localDraft);
          localDraft=backupIsNewer||!isSnapshotComplete(recovered)?localBackup.snapshot:recovered;
          recoveredFromBackup = true;
          localStorage.setItem(localDraftKey, JSON.stringify(localDraft));
          localStorage.setItem(localDraftSavedAtKey(user.id), String(Date.now()));
        } else if (isSnapshotComplete(localBackup.snapshot) && backupIsNewer && !sameSnapshot(localBackup.snapshot, localDraft)) {
          saveLocalJsonBackup(user.id, localDraft as unknown as AppSnapshot);
          localDraft = localBackup.snapshot;
          recoveredFromBackup = true;
          localStorage.setItem(localDraftKey, JSON.stringify(localDraft));
          localStorage.setItem(localDraftSavedAtKey(user.id), String(Date.now()));
        }
      }
      if(localDraft&&!isSnapshotComplete(localDraft)){
        const recovered=recoverBackup(localBackup?.snapshot||cloudStateNormalized||{},localDraft);
        if(isSnapshotComplete(recovered)) localDraft=recovered;
        else {
          writeVerified(localStorage,"finance-incomplete-draft:"+user.id+":"+Date.now(),localDraft);
          if(!cloudState){setCloudLoadError("Rascunho incompleto preservado. Não há uma cópia online confirmada.");setCloudLoaded(true);return;}
          localDraft=null;
          notify("Rascunho incompleto preservado à parte. Usando a versão online.");
        }
      }
      if (!cloudState && !localDraft) {
        const legacyState = readLegacyState();
        if (legacyState) {
          setLegacyRecoveryPayload(legacyState);
          setLegacyRecoveryError("");
          return;
        }
      }
      if (localDraft && cloudStateNormalized && sameFinancialSnapshot(migrateLegacyWeslyFaturaEntries(localDraft).payload, cloudStateNormalized)) {
        localStorage.removeItem(localDraftKey);
        localStorage.removeItem(localDraftSavedAtKey(user.id));
        localDraft = null;
        recoveredFromBackup = false;
      }
      const baseMatches = Boolean(localDraft && loadedUpdatedAt && readDraft<string>(localStorage,offlineBaseKey(user.id))===loadedUpdatedAt);
      const hasSyncConflict = Boolean(localDraft && cloudState && !baseMatches && !sameSnapshot(migrateLegacyWeslyFaturaEntries(localDraft).payload, cloudStateNormalized));
      if(cloudStateNormalized && !hasSyncConflict){try{writeVerified(localStorage,offlineCacheKey(user.id),cloudStateNormalized);writeVerified(localStorage,offlineBaseKey(user.id),loadedUpdatedAt);saveLocalJsonBackup(user.id,cloudStateNormalized as AppSnapshot);}catch{notify("Não foi possível preparar o armazenamento offline.");}}
      if(baseMatches){localDirtyRef.current=true;setPendingLocal(true);}
      if (!hasSyncConflict && cloudStateNormalized) localStorage.setItem(localBackupResolvedKey(user.id), stableStringify(cloudStateNormalized));
      const sourcePayload = ((baseMatches ? localDraft : cloudState) || localDraft) as Record<string, unknown> | null;
      if (!sourcePayload) {
        if(Capacitor.isNativePlatform() && !data){try{const initial=latestSnapshotRef.current;if(initial){writeVerified(localStorage,offlineCacheKey(user.id),initial);writeVerified(localStorage,offlineBaseKey(user.id),null);}}catch{notify("Não foi possível preparar o armazenamento offline.");}}
        setCloudLoaded(true);
        return;
      }
      const migration = migrateLegacyWeslyFaturaEntries(sourcePayload);
      const cloudPayload = migration.payload as Record<string, unknown>;
      if (hasSyncConflict && localDraft) {
        queueSyncConflict({ localPayload: localDraft, remotePayload: cloudPayload, remoteUpdatedAt: loadedUpdatedAt });
      } else if (!cloudState && localDraft) {
        notify(recoveredFromBackup ? "Backup local recuperado; será sincronizado novamente na nuvem." : "Rascunho deste usuário recuperado do aparelho; será salvo novamente na nuvem.");
      }
      if (migration.moved > 0) notify(`${migration.moved} lançamento(s) de FATURA de Wesly foram reclassificados pela data da compra.`);
      hydratingRef.current = !(!hasSyncConflict && (!cloudState || baseMatches || migration.changed));
      skipNextPersistRef.current = false;
      applyPayloadToState(cloudPayload);
      const localBold = localStorage.getItem(`finance-bold:${user.id}`);
      if (localBold !== null) setBoldText(localBold === "true");
      const savedIcon = cloudPayload.appIcon;
      if (typeof savedIcon === "string" && appIconOptions.some((option) => option.id === savedIcon)) localStorage.setItem(`finance-app-icon:${user.id}`, savedIcon);
      setCloudLoaded(true);
    };
    void loadCloudState().catch(()=>{if(active){setCloudLoadError("Não foi possível abrir os dados protegidos. Tente novamente sem limpar o armazenamento.");setCloudLoaded(true);}});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!cloudLoaded || cloudLoadError) return;
    if (hydratingRef.current) {
      hydratingRef.current = false;
      skipNextPersistRef.current = false;
      return;
    }
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }
    if (pendingSyncConflictRef.current) return;
    const payload: AppSnapshot = { boldText, appIcon, people, origins, expenses, hiddenExpensesByMonth, paidExpenses, control, entries, archivedMonths, archivedData, summaries, indicatorSettings, palette, currentMonth, alertEmail, selectedPerson, reminderEnabled, reminderTime, reminderDay, billingCycleMigrationVersion: WESLY_FATURA_MIGRATION_VERSION };
    if (skipHistoryRef.current) {
      skipHistoryRef.current = false;
      undoSnapshotRef.current = null;
      setCanUndo(false);
    } else if (lastSnapshotRef.current) {
      undoSnapshotRef.current = lastSnapshotRef.current;
      setCanUndo(true);
    }
    lastSnapshotRef.current = payload;
    const userId = userIdRef.current;
    if (!userId) return;
    const localDraftKey = `finance-state-draft:${userId}`;
    // Grava imediatamente um rascunho e uma cópia versionada antes de tocar no Supabase.
    localDirtyRef.current = true;
    try { writeVerified(localStorage,localDraftKey,payload); localStorage.setItem(localDraftSavedAtKey(userId), String(Date.now())); } catch { notify("Falha no armazenamento local. Não feche o aplicativo; tente sincronizar."); return; }
    saveLocalJsonBackup(userId, payload);
    setPendingLocal(true);setSyncFailed(false);
    if(!navigator.onLine){notify("Salvo no aparelho. Aguardando internet.");return;}
    notify("Salvando alteração...");
    if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
    persistTimerRef.current = window.setTimeout(() => {
      persistTimerRef.current = null;
      if(writeInFlightRef.current){queuedSyncRef.current=true;return;}
      writeInFlightRef.current=true;
      setAutoSyncing(true);
      void (async () => { try {
      await restoreOnline(supabase.auth);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || user.id!==userId) return;
      const { data: remoteState, error: remoteReadError } = await supabase.from("finance_state").select("payload, updated_at").eq("user_id", user.id).maybeSingle();
      if (remoteReadError) {
        console.warn("[Supabase] Não foi possível validar o estado remoto antes de salvar:", remoteReadError.message);
        notify("Não foi possível validar os dados antes de salvar. Tente novamente.");markSyncFailure();
        return;
      }
      const remotePayload = remoteState?.payload as Record<string, unknown> | null;
      if (hasAnyDetailedEntries(remotePayload) && !hasAnyDetailedEntries(payload)) {
        console.error("[Supabase] Gravação bloqueada: o novo estado não possui lançamentos, mas o estado remoto possui dados.");
        setSyncFailed(true);notify("Gravação bloqueada para proteger seus lançamentos. Atualize a página.");
        return;
      }
      const expectedUpdatedAt = remoteState?.updated_at || null;
      if (expectedUpdatedAt !== lastCloudUpdatedAtRef.current) {
        if (remotePayload && sameFinancialSnapshot(reconcileDerivedSummaries(remotePayload), reconcileDerivedSummaries(payload) as unknown as Record<string,unknown>)) lastCloudUpdatedAtRef.current = expectedUpdatedAt;
        else {
          await refreshSyncConflict(user.id, payload as unknown as Record<string, unknown>);
          return;
        }
      }
      const saveResult = await compareAndSaveFinanceState(user.id, payload, expectedUpdatedAt);
      if (saveResult.error) {
        console.warn("[Supabase] Não foi possível salvar o estado online:", saveResult.error.message);
        notify("Não foi possível salvar esta alteração. Tente novamente.");markSyncFailure();
        return;
      }
      if (saveResult.conflict) {
        await refreshSyncConflict(user.id, payload as unknown as Record<string, unknown>);
        return;
      }
      lastCloudUpdatedAtRef.current = saveResult.updatedAt;
      try { localStorage.setItem(localBackupResolvedKey(userIdRef.current || user.id), stableStringify(payload)); } catch {}
      writeVerified(localStorage,offlineCacheKey(user.id),payload);writeVerified(localStorage,offlineBaseKey(user.id),saveResult.updatedAt);
      setBackupPending(true);
      const monthlyError = await saveMonthlySnapshots(user.id, payload, saveResult.updatedAt);
      if (monthlyError) {
        console.warn("[Supabase] Estado principal salvo, mas o snapshot mensal falhou:", monthlyError.message);
        notify("Dados principais salvos; não foi possível criar a cópia mensal.");markSyncFailure();
        return;
      }
      setBackupPending(false);
      if (sameSnapshot(latestSnapshotRef.current, payload)) {
        localDirtyRef.current = false;
        localStorage.removeItem(localDraftKey);
        localStorage.removeItem(localDraftSavedAtKey(userId));
      } else {
        localDirtyRef.current = true;
      }
      if (legacyImportPendingRef.current) {
        legacyStorageKeys.forEach((key) => localStorage.removeItem(key));
        legacyImportPendingRef.current = false;
      }
      if(!localDirtyRef.current){setPendingLocal(false);if(userIdRef.current===userId){const at=Date.now();setSyncReceipt({uid:userId,at});setSyncClock(at);setSyncFailed(false);}}
      notify("Alteração salva no Supabase.");
      } catch { notify("Sincronização interrompida. O rascunho local foi preservado.");markSyncFailure(); } finally { writeInFlightRef.current=false;setAutoSyncing(false);drainQueuedSync(userId); }
      })();
    }, 350);
    return () => { if (persistTimerRef.current !== null) { window.clearTimeout(persistTimerRef.current); persistTimerRef.current = null; } };
  }, [cloudLoaded, cloudLoadError, boldText, appIcon, people, origins, expenses, hiddenExpensesByMonth, paidExpenses, control, entries, archivedMonths, archivedData, summaries, indicatorSettings, palette, currentMonth, alertEmail, selectedPerson, reminderEnabled, reminderTime, reminderDay, syncConflict]);
  const salaryPerson = people[0] || "";
  const isSalaryPerson = Boolean(selectedPerson) && selectedPerson === salaryPerson;
  const summary = useMemo(() => summaries[currentMonth] || emptyMonthlySummary(), [summaries, currentMonth]);
  const visibleExpenses = useMemo(() => expenses.filter((expense) => !(hiddenExpensesByMonth[currentMonth] || []).includes(expense)), [expenses, hiddenExpensesByMonth, currentMonth]);
  // Single read model: only the selected recorded period, never a date-derived cycle.


  const billNow=new Date();
  const billKey=userIdRef.current ? "finance-panel-invoice:"+userIdRef.current : "";
  const billContext=invoiceContext(currentMonth,billNow);
  const panelInvoiceMonth=useMemo(()=>{
    if(!billKey) return "";
    if(billView.key===billKey && billView.context===billContext) return billView.month;
    try {
      const saved=JSON.parse(localStorage.getItem(billKey)||"null");
      if(saved?.context===billContext && typeof saved.month==="string" && isValidMonth(saved.month))return saved.month as string;
    } catch {}
    return "";
  },[billView,billKey,billContext]);
  function setPanelInvoiceMonth(month:string,financial=currentMonth){
    const choice={key:billKey,context:invoiceContext(financial,new Date()),month};
    setBillView(choice);
    if(billKey)try{if(month)localStorage.setItem(billKey,JSON.stringify(choice));else localStorage.removeItem(billKey);}catch{}
  }
  const invoiceMonth=useInvoiceMonth?displayedInvoice(currentMonth,panelInvoiceMonth,billNow):currentMonth;
  const balanceInvoiceMonth=useInvoiceMonth?invoiceMonth:undefined;
  const projected=useMemo(()=>{
    const active=invoiceProjection(entries,archivedData,currentMonth,currentMonth).rows;
    const archive={...archivedData};
    for(const target of Array.from(new Set([...Object.keys(archivedData),invoiceMonth]))){
      if(target!==currentMonth && isValidMonth(target)) archive[target]=invoiceProjection(entries,archivedData,currentMonth,target).rows;
    }
    return {active,archive};
  },[entries,archivedData,currentMonth,invoiceMonth]);
  const period=useMemo(()=>financialPeriod(projected.active,projected.archive,currentMonth,currentMonth,selectedPerson),[projected,currentMonth,selectedPerson]);
  const selectedEntries=period.profileEntries;
  const financeData = {people,accountId:userIdRef.current||"",person:selectedPerson,salaryPerson,currentMonth,entries:projected.active,archivedData:projected.archive,summaries,paidExpenses,balanceInvoiceMonth};
  const dashboardRead = useMemo(()=>dashboardFinance(financeData,currentMonth),[entries,archivedData,currentMonth,selectedPerson,salaryPerson,summaries,userIdRef.current,balanceInvoiceMonth]);
  const selectedExpenses = dashboardRead.balanceExpenses;
  const dashboardExpenses = dashboardRead.dashboardExpenses;
  const policy=financePolicy(financeData,currentMonth);
  const invoiceRead=policy.invoice;
  const generalInvoiceEntries=invoiceRead.invoices.map(entry=>({...entry,sourceMonth:invoiceMonth}));
  const visibleWeslyInvoiceCycles:InvoiceCycleGroup[]=useInvoiceMonth?(policy.personalInvoice!==0?[{month:invoiceMonth,entries:invoiceRead.profileInvoices.map(entry=>({...entry,sourceMonth:invoiceMonth}))}]:[]):[{month:currentMonth,entries:period.profileInvoices.map(entry=>({...entry,sourceMonth:currentMonth}))}];
  const selectedCard = useInvoiceMonth?policy.personalInvoice:dashboardRead.card;
  const generalInvoiceTotal = useInvoiceMonth?policy.familyInvoice:dashboardRead.generalInvoiceTotal;
  const selectedSalary = dashboardRead.salary;
  const leftover = dashboardRead.balance;
  const integrityIssues = useMemo(() => auditPeriodIntegrity(entries, archivedData, currentMonth, summaries), [entries, archivedData, currentMonth, summaries]);
  const selectPerson = (name: string) => setSelectedPerson(name);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("pt-BR");
    if (!q) return selectedEntries;
    return selectedEntries.filter((entry) => `${entry.person} ${entry.origin} ${entry.expense} ${purchaseLabel(entry)}`.toLocaleLowerCase("pt-BR").includes(q));
  }, [selectedEntries, search]);

  const markSyncFailure=()=>setSyncFailed(true);
  const verifyLocalRegistration = (uid: string, entry: Entry, month: string) => {
    // Verify the committed local draft after the state change.
    window.setTimeout(() => {
      if (userIdRef.current !== uid) return;
      const stored = readDraft<AppSnapshot>(localStorage, `finance-state-draft:${uid}`) ??
        readDraft<AppSnapshot>(localStorage, offlineCacheKey(uid));
      const entries = stored ? recordedEntriesForMonth(stored.entries, stored.archivedData ?? {}, stored.currentMonth, month) : [];
      if (Array.isArray(entries) && entries.some(saved => saved?.id === entry.id && sameSnapshot(saved, entry))) {
        // Successful local verification is intentionally silent.
      } else {
        notify("Não consegui verificar esse lançamento no armazenamento do aparelho. Confira o histórico e a sincronização.");
      }
    }, 300);
  };
  const rejectRegistration = (reason:string) => {notify(reason);};
  const notify = (text: string) => {
    if(Capacitor.isNativePlatform() && /sincronização interrompida|não foi possível sincronizar|não foi possível salvar esta alteração|falha no armazenamento local|cópia mensal pendente/i.test(text))void NativeReminder.event({kind:"error"}).catch(()=>{});
    setMessage(text);
    window.setTimeout(() => setMessage(""), 2400);
  };
  const applyPayloadToState = (payload: Record<string, unknown>) => { setControl(payload.control as Control|undefined);applyCloudState(payload, { setPeople, setOrigins, setExpenses, setHiddenExpensesByMonth, setPaidExpenses, setEntries, setArchivedMonths, setArchivedData, setSummaries, setIndicatorSettings, setPalette, setCurrentMonth, setAlertEmail, setSelectedPerson, setReminderEnabled, setReminderTime, setReminderDay, setBoldText, setAppIcon }); };
  const queueSyncConflict = (conflict: PendingSyncConflict, allowCurrentDeletion = false) => {
    const existing = pendingSyncConflictRef.current;
    if (existing?.remoteUpdatedAt) {
      if (!conflict.remoteUpdatedAt && !allowCurrentDeletion) return;
      if (conflict.remoteUpdatedAt) {
        const order = compareTimestamps(conflict.remoteUpdatedAt, existing.remoteUpdatedAt);
        if (order !== null && order < 0) return;
      }
    }
    const localPayload = conflict.localPayload;
    const nextConflict = { ...conflict, localPayload };
    pendingSyncConflictRef.current = nextConflict;
    setSyncConflict(nextConflict);
    if (persistTimerRef.current) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    localDirtyRef.current = true;
    const userId = userIdRef.current;
    if (userId) {
      localStorage.setItem(`finance-state-draft:${userId}`, JSON.stringify(localPayload));
      localStorage.setItem(localDraftSavedAtKey(userId), String(Date.now()));
      saveLocalJsonBackup(userId, localPayload as unknown as AppSnapshot);
    }
    notify("Detectamos duas versões diferentes. Sua cópia local foi preservada; escolha qual manter.");markSyncFailure();
  };
  const refreshSyncConflict = async (userId: string, localPayload: Record<string, unknown>) => {
    const refreshSequence = ++syncConflictRefreshSequenceRef.current;
    const { data, error } = await supabase.from("finance_state").select("payload, updated_at").eq("user_id", userId).maybeSingle();
    if (refreshSequence !== syncConflictRefreshSequenceRef.current || userIdRef.current !== userId) return;
    if (error) {
      console.warn("[Supabase] Não foi possível reler a versão concorrente:", error.message);
      notify("Conflito detectado. O rascunho foi mantido neste aparelho; tente sincronizar novamente.");
      return;
    }
    const remotePayload = data?.payload && typeof data.payload === "object" && !Array.isArray(data.payload) ? data.payload as Record<string, unknown> : null;
    const remoteUpdatedAt = typeof data?.updated_at === "string" ? data.updated_at : null;
    const currentLocalPayload = (latestSnapshotRef.current as unknown as Record<string, unknown> | null) || localPayload;
    if (remotePayload && sameFinancialSnapshot(remotePayload, currentLocalPayload)) {
      lastCloudUpdatedAtRef.current = remoteUpdatedAt;
      localDirtyRef.current = false;
      localStorage.removeItem(`finance-state-draft:${userId}`);
      localStorage.removeItem(localDraftSavedAtKey(userId));
      if (pendingSyncConflictRef.current) {
        pendingSyncConflictRef.current = null;
        setSyncConflict(null);
      }
      notify("A outra sessão já salvou as mesmas alterações.");
      return;
    }
    queueSyncConflict({ localPayload: currentLocalPayload, remotePayload, remoteUpdatedAt }, true);
  };
  useEffect(() => {
    if (!cloudLoaded || cloudLoadError) return;
    const userId = userIdRef.current;
    if (!userId) return;
    let active = true;
    const localDraftKey = `finance-state-draft:${userId}`;

    const applyRemoteRow = (row: Record<string, unknown> | null) => {
      if (!active || !row || row.user_id !== userId || userIdRef.current !== userId || writeInFlightRef.current) return;
      const remoteUpdatedAt = typeof row.updated_at === "string" && Number.isFinite(Date.parse(row.updated_at)) ? row.updated_at : null;
      const remotePayload = row.payload;
      if (remoteUpdatedAt === null) return;
      if (!remotePayload || typeof remotePayload !== "object" || Array.isArray(remotePayload)) return;
      const versionOrder = lastCloudUpdatedAtRef.current ? compareTimestamps(remoteUpdatedAt, lastCloudUpdatedAtRef.current) : 1;
      if (versionOrder !== null && versionOrder <= 0) return;
      syncConflictRefreshSequenceRef.current += 1;
      const remoteState = remotePayload as Record<string, unknown>;
      const currentSnapshot = latestSnapshotRef.current;
      if (currentSnapshot && sameFinancialSnapshot(currentSnapshot, remoteState)) {
        lastCloudUpdatedAtRef.current = remoteUpdatedAt;
        localDirtyRef.current = false;
        localStorage.removeItem(localDraftKey);
        localStorage.removeItem(localDraftSavedAtKey(userId));
        if (pendingSyncConflictRef.current) {
          pendingSyncConflictRef.current = null;
          setSyncConflict(null);
        }
        return;
      }
      if (currentSnapshot && hasAnyDetailedEntries(currentSnapshot as unknown as Record<string, unknown>) && !hasAnyDetailedEntries(remoteState)) {
        queueSyncConflict({ localPayload: currentSnapshot as unknown as Record<string, unknown>, remotePayload: remoteState, remoteUpdatedAt });
        return;
      }
      if (pendingSyncConflictRef.current || localDirtyRef.current || persistTimerRef.current) {
        const localConflictPayload = (currentSnapshot as unknown as Record<string, unknown> | null) || pendingSyncConflictRef.current?.localPayload || remoteState;
        queueSyncConflict({ localPayload: localConflictPayload, remotePayload: remoteState, remoteUpdatedAt });
        return;
      }
      localStorage.removeItem(localDraftKey);
      localStorage.removeItem(localDraftSavedAtKey(userId));

      const migration = migrateLegacyWeslyFaturaEntries(remoteState);
      let appliedPayload = (migration.payload || remoteState) as Record<string, unknown>;
      // A newer remote snapshot may be stored with another open month. Keep the
      // local selection while rotating the complete, authoritative month buckets.
      if (currentSnapshot && appliedPayload.currentMonth !== currentSnapshot.currentMonth) {
        try {
          if (!isSnapshotComplete(appliedPayload)) throw new Error("Snapshot incompleto");
          appliedPayload = moveMonth(appliedPayload as unknown as AppSnapshot, currentSnapshot.currentMonth) as unknown as Record<string, unknown>;
        } catch {
          queueSyncConflict({localPayload: currentSnapshot as unknown as Record<string,unknown>, remotePayload: remoteState, remoteUpdatedAt});
          return;
        }
      }
      lastCloudUpdatedAtRef.current = remoteUpdatedAt;
      try{writeVerified(localStorage,offlineCacheKey(userId),appliedPayload);writeVerified(localStorage,offlineBaseKey(userId),remoteUpdatedAt);}catch{}
      if (sameSnapshot(latestSnapshotRef.current, appliedPayload)) return;

      localDirtyRef.current = false;
      skipNextPersistRef.current = !migration.changed;
      lastSnapshotRef.current = appliedPayload as AppSnapshot;
      undoSnapshotRef.current = null;
      setCanUndo(false);
      applyPayloadToState(appliedPayload);
      notify("Painel atualizado em tempo real.");
    };

    const checkRemote=()=>{if(!active||!navigator.onLine||writeInFlightRef.current||localDirtyRef.current||pendingSyncConflictRef.current)return;void supabase.from("finance_state").select("user_id, payload, updated_at").eq("user_id",userId).maybeSingle().then(({data,error})=>{if(!error&&data)applyRemoteRow(data as unknown as Record<string,unknown>);});};
    const onResume=()=>{if(document.visibilityState==="visible")checkRemote();};
    window.addEventListener("online",checkRemote);document.addEventListener("visibilitychange",onResume);
    const channel = supabase
      .channel(`finance-state-sync:${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "finance_state", filter: `user_id=eq.${userId}` }, (change) => {
        if (change.eventType === "DELETE") {
          const localPayload = latestSnapshotRef.current as unknown as Record<string, unknown> | null;
          if (localPayload) void refreshSyncConflict(userId, localPayload);
          return;
        }
        applyRemoteRow(change.new as Record<string, unknown> | null);
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          void supabase.from("finance_state").select("user_id, payload, updated_at").eq("user_id", userId).maybeSingle().then(({ data, error }) => {
            if (!active) return;
            if (error) console.warn("[Supabase Realtime] Não foi possível conferir o estado mais recente:", error.message);
            else if (data) applyRemoteRow(data as unknown as Record<string, unknown>);
          });
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.warn("[Supabase Realtime] Canal de sincronização indisponível:", status);
        }
      });

    return () => {
      active = false;
      window.removeEventListener("online",checkRemote);document.removeEventListener("visibilitychange",onResume);
      void supabase.removeChannel(channel);
    };
  }, [cloudLoaded, cloudLoadError]);

  const drainQueuedSync=(uid:string)=>{
    if(!queuedSyncRef.current)return;
    queuedSyncRef.current=false;
    if(userIdRef.current!==uid||!localDirtyRef.current||pendingSyncConflictRef.current||!navigator.onLine||persistTimerRef.current)return;
    window.setTimeout(()=>{if(userIdRef.current===uid&&localDirtyRef.current&&!pendingSyncConflictRef.current&&!writeInFlightRef.current&&!persistTimerRef.current&&navigator.onLine)void syncNow();},0);
  };
  const syncNow = async () => {
    const userId = userIdRef.current;
    const payload = latestSnapshotRef.current;
    if (!userId || !payload || !navigator.onLine) return;
    if(writeInFlightRef.current){if(localDirtyRef.current)queuedSyncRef.current=true;return;}
    if (pendingSyncConflictRef.current) {
      notify("Escolha qual versão manter antes de sincronizar.");
      return;
    }
    writeInFlightRef.current = true;
    setIsSyncing(true);setSyncFailed(false);setPendingLocal(true);
    const localDraftKey = `finance-state-draft:${userId}`;
    localDirtyRef.current = true;
    try {
      writeVerified(localStorage,localDraftKey,payload);
      localStorage.setItem(localDraftSavedAtKey(userId), String(Date.now()));
      notify("Sincronizando com o Supabase...");
      await restoreOnline(supabase.auth);
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user || user.id !== userId) throw new Error("Sessão não autenticada.");
      const { data: remoteState, error: remoteReadError } = await supabase.from("finance_state").select("payload, updated_at").eq("user_id", userId).maybeSingle();
      if (remoteReadError) throw remoteReadError;
      const remotePayload = remoteState?.payload as Record<string, unknown> | null;
      if (hasAnyDetailedEntries(remotePayload) && !hasAnyDetailedEntries(payload)) {
        setSyncFailed(true);notify("Sincronização bloqueada para proteger seus lançamentos.");
        return;
      }
      const expectedUpdatedAt = remoteState?.updated_at || null;
      if (expectedUpdatedAt !== lastCloudUpdatedAtRef.current) {
        if (remotePayload && sameFinancialSnapshot(reconcileDerivedSummaries(remotePayload), reconcileDerivedSummaries(payload) as unknown as Record<string,unknown>)) lastCloudUpdatedAtRef.current = expectedUpdatedAt;
        else {
          await refreshSyncConflict(userId, payload as unknown as Record<string, unknown>);
          return;
        }
      }
      const saveResult = await compareAndSaveFinanceState(userId, payload, expectedUpdatedAt);
      if (saveResult.error) throw saveResult.error;
      if (saveResult.conflict) {
        await refreshSyncConflict(userId, payload as unknown as Record<string, unknown>);
        return;
      }
      lastCloudUpdatedAtRef.current = saveResult.updatedAt;
      try { localStorage.setItem(localBackupResolvedKey(userId), stableStringify(payload)); } catch {}
      writeVerified(localStorage,offlineCacheKey(userId),payload);writeVerified(localStorage,offlineBaseKey(userId),saveResult.updatedAt);
      setBackupPending(true);
      const monthlyError = await saveMonthlySnapshots(userId, payload, saveResult.updatedAt);
      if (monthlyError) throw monthlyError;
      setBackupPending(false);
      if (sameSnapshot(latestSnapshotRef.current, payload)) {
        localDirtyRef.current = false;
        localStorage.removeItem(localDraftKey);
        localStorage.removeItem(localDraftSavedAtKey(userId));
        setPendingLocal(false);
        if(userIdRef.current===userId){const at=Date.now();setSyncReceipt({uid:userId,at});setSyncClock(at);setSyncFailed(false);}
        notify("Sincronização concluída no Supabase.");
      } else {
        localDirtyRef.current = true;
        notify("Uma edição mais recente continua salva no aparelho.");
      }
      if (legacyImportPendingRef.current && sameSnapshot(latestSnapshotRef.current, payload)) {
        legacyStorageKeys.forEach((key) => localStorage.removeItem(key));
        legacyImportPendingRef.current = false;
      }
    } catch (error) {
      console.warn("[Supabase] Sincronização manual falhou:", error);
      notify("Não foi possível sincronizar. O rascunho local foi preservado.");markSyncFailure();
    } finally {
      writeInFlightRef.current = false;
      setIsSyncing(false);
      drainQueuedSync(userId);
    }
  };
  useEffect(() => {
    if (!cloudLoaded || cloudLoadError) return;
    const retry = () => {
      if(!navigator.onLine||pendingSyncConflictRef.current||writeInFlightRef.current||persistTimerRef.current)return;
      if(localDirtyRef.current||backupPending){void syncNow();return;}
      if(offlineUser()){writeInFlightRef.current=true;void restoreOnline(supabase.auth).then(()=>{notify("Conexão restabelecida.");}).catch(()=>{setSyncFailed(true);notify("Não foi possível restabelecer a sessão online. Seus dados locais continuam disponíveis.");}).finally(()=>{writeInFlightRef.current=false;});return;}
      if(!syncReceipt||syncReceipt.uid!==userIdRef.current)void syncNow();
    };
    retry();
    window.addEventListener("online",retry);
    const resume=()=>{if(document.visibilityState==="visible")retry();};
    document.addEventListener("visibilitychange",resume);
    const timer=window.setInterval(retry,10000);
    return ()=>{window.removeEventListener("online",retry);document.removeEventListener("visibilitychange",resume);window.clearInterval(timer);};
  },[cloudLoaded,cloudLoadError,syncConflict,syncReceipt,backupPending]);
  useEffect(()=>{
    if(!Capacitor.isNativePlatform())return;
    let active=true,checking=false,lastCheck=0;
    const check=()=>{
      if(!active||checking||!navigator.onLine||Date.now()-lastCheck<60000)return;
      checking=true;lastCheck=Date.now();
      void registerPluginForUpdate.check().then(r=>{if(active)setAvailableUpdate(r.available?(r.version||"Nova versão"):null);}).catch(()=>{}).finally(()=>{checking=false;});
    };
    const visible=()=>{if(document.visibilityState==="visible")check();};
    check();window.addEventListener("online",check);document.addEventListener("visibilitychange",visible);
    const timer=window.setInterval(check,3600000);
    return()=>{active=false;window.removeEventListener("online",check);document.removeEventListener("visibilitychange",visible);window.clearInterval(timer);};
  },[]);
  // Account metadata contains a user preference only, never authorization.
  // Separate it from finance_state to avoid conflicts with financial snapshots.
  useEffect(()=>{
    if(!cloudLoaded||cloudLoadError)return;
    const uid=userIdRef.current;if(!uid)return;
    let active=true;
    const reconcile=async()=>{
      if(!active||!navigator.onLine||invoicePrefBusyRef.current||offlineUser())return;
      invoicePrefBusyRef.current=true;
      try{
        const {data:{user},error}=await supabase.auth.getUser();
        if(error||!user||user.id!==uid||!active||userIdRef.current!==uid)return;
        const decision=invoicePreferenceDecision(localStorage,uid,user.user_metadata?.[invoiceAccountField]);
        setUseInvoiceMonth(decision.enabled);
        if(decision.upload===undefined){
          localStorage.setItem(invoicePreferenceKey(uid),String(decision.enabled));setInvoicePrefPending(false);return;
        }
        setInvoicePrefPending(true);
        const pendingAtStart=localStorage.getItem(invoicePendingKey(uid));
        const result=await supabase.auth.updateUser({data:{[invoiceAccountField]:decision.upload}});
        if(result.error||result.data.user?.id!==uid||!active||userIdRef.current!==uid)return;
        const verified=await supabase.auth.getUser();
        if(verified.error||verified.data.user?.id!==uid||verified.data.user.user_metadata?.[invoiceAccountField]!==decision.upload||!active||userIdRef.current!==uid)return;
        // Do not discard a newer explicit change while the request was running.
        if(localStorage.getItem(invoicePendingKey(uid))!==pendingAtStart)return;
        localStorage.setItem(invoicePreferenceKey(uid),String(decision.upload));
        localStorage.removeItem(invoicePendingKey(uid));
        setUseInvoiceMonth(decision.upload);setInvoicePrefPending(false);
      }catch{if(active&&userIdRef.current===uid)setInvoicePrefPending(true);}
      finally{invoicePrefBusyRef.current=false;}
    };
    const check=()=>{void reconcile();};
    check();window.addEventListener("online",check);
    const visible=()=>{if(document.visibilityState==="visible")check();};
    document.addEventListener("visibilitychange",visible);
    const timer=window.setInterval(check,15000);
    return()=>{active=false;window.removeEventListener("online",check);document.removeEventListener("visibilitychange",visible);window.clearInterval(timer);};
  },[cloudLoaded,cloudLoadError,invoicePrefRequest]);
  const closeSettings = () => {
    setShowSettings(false);
    notify("Cores e configurações salvas.");
  };
  const undoLastAction = () => {
    const snapshot = undoSnapshotRef.current;
    if (!snapshot) {
      notify("Não há nenhuma ação para desfazer.");
      return;
    }
    skipHistoryRef.current = true;
    setPeople(snapshot.people);
    setOrigins(snapshot.origins);
    setExpenses(snapshot.expenses);
    setHiddenExpensesByMonth(snapshot.hiddenExpensesByMonth || {});
    setPaidExpenses(snapshot.paidExpenses);
    setControl(snapshot.control);
    setEntries(snapshot.entries);
    setArchivedMonths(snapshot.archivedMonths);
    setArchivedData(snapshot.archivedData);
    setSummaries(snapshot.summaries);
    setIndicatorSettings(snapshot.indicatorSettings);
    setPalette(snapshot.palette);
    setCurrentMonth(snapshot.currentMonth);
    setSelectedPerson(snapshot.selectedPerson);
    undoSnapshotRef.current = null;
    setCanUndo(false);
    notify("Última alteração desfeita.");
  };

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isEditing = target?.matches("input:not([type=\"color\"]), textarea, select, [contenteditable=\"true\"]");
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !isEditing && canUndo) {
        event.preventDefault();
        undoLastAction();
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [canUndo]);

  const openSalaryEditor = () => {
    if (selectedPerson !== salaryPerson) return;
    setSalaryDraft(String(summary.salary).replace(".", ","));
    setShowSalaryEditor(true);
  };

  const sendSalaryAlert = async (salary: number, month: string) => {
    if (!alertEmail.trim()) return;
    const { error } = await supabase.functions.invoke("send-salary-alert", { body: { to: alertEmail.trim(), month, salary } });
    if (error) notify("Salário salvo, mas o alerta por e-mail ainda precisa ser configurado.");
    else notify(`Alerta enviado para ${alertEmail.trim()}.`);
  };

  const saveSalary = () => {
    const salary = parseAmount(salaryDraft);
    if (!Number.isFinite(salary) || salary < 0) {
      notify("Informe um salário válido.");
      return;
    }
    setSummaries((current) => ({
      ...current,
      [currentMonth]: { ...(current[currentMonth] || { salary: 0, expenses: 0, card: 0 }), salary },
    }));
    setShowSalaryEditor(false);
    notify(`Salário de ${currentMonth} atualizado. Salvando...`);
  };


  // A abertura do app não troca o mês automaticamente. A troca automática
  // podia sobrescrever um mês arquivado ou uma recuperação local; o usuário
  // pode abrir o mês atual pelo botão "MÊS ATUAL".

  const updateCategory = (kind: "people" | "origins" | "expenses", index: number, nextName: string) => {
    const name = nextName.trim();
    if (!name) return;
    if(pendingSyncConflictRef.current || !cloudLoaded || cloudLoadError){notify("Confira a sincronização antes de alterar o cadastro.");return;}
    const list={people,origins,expenses}[kind];
    const previousName=list[index];
    const issue=categoryGuard(kind,list,index,name);
    if(issue){notify(issue);return;}
    if(kind==="people"){
      if(people.filter(x=>categoryNorm(x)===categoryNorm(previousName)).length>1){
        notify("Há perfis repetidos. Confira as compras antes de renomear.");return;
      }
      if(categoryNorm(name)!==categoryNorm(previousName)&&profileInUse({entries,archivedData,currentMonth},control,name)){
        notify("Esse nome já tem lançamentos ou pagamentos. Escolha outro.");return;
      }
      if(control){
        try{setControl(renameControl(control,previousName,name))}
        catch{notify("Confira os pagamentos dos dois nomes antes de renomear.");return;}
      }
    }
    const field=kind==="people"?"person":kind==="origins"?"origin":"expense";
    setForm(f=>f[field]===previousName?{...f,[field]:name}:f);
    const setters = { people: setPeople, origins: setOrigins, expenses: setExpenses };
    setters[kind]((current) => current.map((item, itemIndex) => itemIndex === index ? name : item));
    if (kind === "people") {
      const previous = people[index];
      if (previous && previous !== name) {
        if (selectedPerson === previous) setSelectedPerson(name);
        setEntries((current) => current.map((entry) => entry.person === previous ? { ...entry, person: name } : entry));
        setArchivedData((current) => Object.fromEntries(Object.entries(current).map(([month, rows]) => [month, rows.map((entry) => entry.person === previous ? { ...entry, person: name } : entry)])));
      }
    } else {
      const previous = (kind === "origins" ? origins : expenses)[index];
      if (previous && previous !== name) {
        if (kind === "expenses") {
          setPaidExpenses((current) => {
            return renamePaidExpense(current, previous, name);
          });
          setHiddenExpensesByMonth((current) => Object.fromEntries(Object.entries(current).map(([month, hidden]) => [month, hidden.map((item) => item === previous ? name : item)])));
        }
        setEntries((current) => current.map((entry) => kind === "origins" ? (entry.origin === previous ? { ...entry, origin: name } : entry) : (entry.expense === previous ? { ...entry, expense: name } : entry)));
        setArchivedData((current) => Object.fromEntries(Object.entries(current).map(([month, rows]) => [month, rows.map((entry) => kind === "origins" ? (entry.origin === previous ? { ...entry, origin: name } : entry) : (entry.expense === previous ? { ...entry, expense: name } : entry))])));
      }
    }
  };
  const addCategory = (kind: "people" | "origins" | "expenses", name: string) => {
    const value = name.trim();
    if (!value) return;
    const lists = { people, origins, expenses };
    const setters = { people: setPeople, origins: setOrigins, expenses: setExpenses };
    if (!lists[kind].some((item) => categoryNorm(item) === categoryNorm(value))) {
      setters[kind]((current) => [...current, value]);
      if (kind === "people" && people.length === 0) setSelectedPerson(value);
    }
    if (kind === "expenses") setHiddenExpensesByMonth((current) => ({ ...current, [currentMonth]: (current[currentMonth] || []).filter((item) => item.toLocaleLowerCase("pt-BR") !== value.toLocaleLowerCase("pt-BR")) }));
  };
  const removeCategory = (kind: "people" | "origins" | "expenses", index: number) => {
    const lists = { people, origins, expenses };
    const removed = lists[kind][index];
    if(pendingSyncConflictRef.current || !cloudLoaded || cloudLoadError){notify("Confira a sincronização antes de excluir.");return;}
    const issue=categoryGuard(kind,lists[kind],index);
    if(issue){notify(issue);return;}
    if(kind==="people"&&profileInUse({entries,archivedData,currentMonth},control,removed)){
      notify("Esse perfil tem histórico ou pagamentos. Renomeie em vez de excluir.");return;
    }
    if(kind==="people"&&form.person===removed)setForm(f=>({...f,person:""}));
    if(kind==="origins"&&form.origin===removed)setForm(f=>({...f,origin:""}));
    const setters = { people: setPeople, origins: setOrigins, expenses: setExpenses };
    if (kind !== "expenses") setters[kind]((current) => current.filter((_, itemIndex) => itemIndex !== index));
    if (kind === "expenses") {
      // A despesa é ocultada somente no mês aberto. O nome continua disponível
      // nos demais meses e os lançamentos antigos permanecem no histórico.
      setHiddenExpensesByMonth((current) => ({ ...current, [currentMonth]: Array.from(new Set([...(current[currentMonth] || []), removed])) }));
      setPaidExpenses((current) => {
        const next = { ...current };
        delete next[paidExpenseKey(currentMonth, removed)];
        delete next[removed];
        return next;
      });
    }
    if (kind === "people" && selectedPerson === removed) setSelectedPerson(people.find((item) => item !== removed) || "");
  };
  const togglePaidExpense = (expense: string) => {
    notify("Salvando marcação da Lista...");
    setPaidExpenses((current) => togglePaidExpenseState(current, currentMonth, expense));
  };
  const toggleInvoicePaid = (invoiceMonth: string) => {
    notify(`Salvando pagamento da fatura de ${invoiceMonth}...`);
    setPaidExpenses((current) => togglePaidExpenseState(current, invoiceMonth, "FATURA"));
  };
  const toggleBoldText = () => setBoldText((current) => {
    const next = !current;
    const userId = userIdRef.current;
    if (userId) localStorage.setItem(`finance-bold:${userId}`, String(next));
    return next;
  });
  useEffect(() => { try { localStorage.setItem("finance-mascot-visible", String(showMascot)); } catch {} }, [showMascot]);
  const chooseAppIcon = (next: AppIcon) => {
    setAppIcon(next);
    const userId = userIdRef.current;
    if (userId) localStorage.setItem(`finance-app-icon:${userId}`, next);
  };

  const requestNewMonth = () => setShowNewMonthConfirm(true);

  const resetAppState = () => {
    setTab("PAINEL");
    setShowInvoiceShare(false);
    setAccountLabel("usuário");
    setUseInvoiceMonth(false);setInvoicePrefPending(false);
    setPanelInvoiceMonth("");
    setPeople([]);
    setOrigins([]);
    setExpenses([]);
    setHiddenExpensesByMonth({});
    setPaidExpenses({});
    setControl(undefined);
    setSelectedPerson("");
    setCurrentMonth(calendarMonth());
    setArchivedMonths([]);
    setArchivedData({});
    setEntries([]);
    setSummaries({});
    setSearch("");
    setForm(emptyRegistrationForm());
    setShowNewMonthConfirm(false);
    setShowSettings(false);
    setShowSalaryEditor(false);
    setSalaryDraft("");
    setShowSalary(false);
    setIndicatorSettings({});
    setReminderEnabled(false);
    setReminderTime("20:00");
    setReminderDay(28);
    setPalette(defaultPalette);
    setBoldText(false);
    setAppIcon("finance-wallet");
    setCanUndo(false);
    lastSnapshotRef.current = null;
    undoSnapshotRef.current = null;
    localDirtyRef.current = false;
    lastCloudUpdatedAtRef.current = null;
    syncConflictRefreshSequenceRef.current += 1;
    pendingSyncConflictRef.current = null;
    legacyImportPendingRef.current = false;
    setSyncConflict(null);
    setLegacyRecoveryPayload(null);
    setLegacyRecoveryError("");
    setCloudLoadError("");
  };
  const downloadJsonBackup = () => {
    const userId = userIdRef.current;
    const snapshot = latestSnapshotRef.current;
    if (!userId || !snapshot) return;
    saveLocalJsonBackup(userId, snapshot);
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), userId, snapshot }, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `financas-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    notify("Backup JSON salvo no aparelho.");
  };
  const handleSignOut = async () => {
    if(Capacitor.isNativePlatform()){
      const uid=userIdRef.current,snapshot=latestSnapshotRef.current;
      try{
        const status=await FinanceBiometric.status({userId:uid||""});
        if(uid && status.userId===uid && snapshot){
          // The existing biometric vault was already authenticated. Local locking must not require a network session.
          const conflict=pendingSyncConflictRef.current;
          if(conflict)writeVerified(localStorage,`finance-state-draft:${uid}`,conflict.localPayload);
          else if(localDirtyRef.current || persistTimerRef.current || writeInFlightRef.current)writeVerified(localStorage,`finance-state-draft:${uid}`,snapshot);
          else writeVerified(localStorage,offlineCacheKey(uid),snapshot);
          if(persistTimerRef.current){window.clearTimeout(persistTimerRef.current);persistTimerRef.current=null;}
          await FinanceBiometric.lock();clearOfflineSession();
          window.location.reload();
          return;
        }
        if(!navigator.onLine){notify("Ative a digital com internet antes de sair.");return;}
      }catch{notify("Não foi possível conferir a cópia local ou a digital. Seus dados continuam abertos.");return;}
    }
    if(writeInFlightRef.current){notify("Aguarde a sincronização antes de sair.");return;}
    if (pendingSyncConflictRef.current) {
      notify("Resolva o conflito entre as versões antes de sair.");
      return;
    }
    const userId = userIdRef.current;
    if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
    if (userId) {
      const payload: AppSnapshot = { boldText, appIcon, people, origins, expenses, hiddenExpensesByMonth, paidExpenses, control, entries, archivedMonths, archivedData, summaries, indicatorSettings, palette, currentMonth, alertEmail, selectedPerson, reminderEnabled, reminderTime, reminderDay, billingCycleMigrationVersion: WESLY_FATURA_MIGRATION_VERSION };
      const localDraftKey = `finance-state-draft:${userId}`;
      localDirtyRef.current = true;
      localStorage.setItem(localDraftKey, JSON.stringify(payload));
      const { data: { user } } = await supabase.auth.getUser();
      if (user?.id === userId) {
        const { data: remoteState, error: remoteReadError } = await supabase.from("finance_state").select("payload, updated_at").eq("user_id", userId).maybeSingle();
        if (remoteReadError) {
          console.warn("[Supabase] Não foi possível conferir os dados antes do logout:", remoteReadError.message);
          notify("Não foi possível salvar seus dados. Você continua conectado para tentar novamente.");
          return;
        }
        const expectedUpdatedAt = remoteState?.updated_at || null;
        if (expectedUpdatedAt !== lastCloudUpdatedAtRef.current) {
          const localPayload = payload as unknown as Record<string, unknown>;
          if (remoteState?.payload && sameFinancialSnapshot(reconcileDerivedSummaries(remoteState.payload as Record<string,unknown>), reconcileDerivedSummaries(payload) as unknown as Record<string,unknown>)) lastCloudUpdatedAtRef.current = expectedUpdatedAt;
          else {
            await refreshSyncConflict(userId, localPayload);
            return;
          }
        }
        const saveResult = await compareAndSaveFinanceState(userId, payload, expectedUpdatedAt);
        if (saveResult.error) {
          console.warn("[Supabase] Não foi possível salvar antes do logout:", saveResult.error.message);
          notify("Não foi possível salvar seus dados. Você continua conectado para tentar novamente.");
          return;
        }
        if (saveResult.conflict) {
          await refreshSyncConflict(userId, payload as unknown as Record<string, unknown>);
          return;
        }
        lastCloudUpdatedAtRef.current = saveResult.updatedAt;
        const archiveError = await saveMonthlySnapshots(userId, payload, saveResult.updatedAt);
        if (archiveError) { notify("Dados principais salvos; cópia mensal pendente. Tente sair novamente."); return; }
      try { localStorage.setItem(localBackupResolvedKey(userIdRef.current || user.id), stableStringify(payload)); } catch {}
        if (sameSnapshot(latestSnapshotRef.current, payload)) {
          localDirtyRef.current = false;
          localStorage.removeItem(localDraftKey);
          localStorage.removeItem(localDraftSavedAtKey(userId));
        } else {
          localDirtyRef.current = true;
        }
      }
    }
    if(Capacitor.isNativePlatform()){
      // Native account switching is a local lock; do not revoke other biometric vaults.
      try{await FinanceBiometric.lock();}catch{notify("Não foi possível bloquear a sessão. Tente novamente.");return;}clearOfflineSession();window.location.reload();return;
    }
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) { notify("Não foi possível sair. Tente novamente."); return; }
    clearOfflineSession();
    resetAppState();
    pendingSyncConflictRef.current = null;
    setSyncConflict(null);
    setLegacyRecoveryPayload(null);
    legacyImportPendingRef.current = false;
    userIdRef.current = null;
    setCloudLoaded(false);
  };
  const recoverLegacyData = () => {
    if (!legacyRecoveryPayload) return;
    const migration = migrateLegacyWeslyFaturaEntries(legacyRecoveryPayload);
    legacyImportPendingRef.current = true;
    hydratingRef.current = false;
    skipNextPersistRef.current = false;
    applyPayloadToState(migration.payload as Record<string, unknown>);
    setLegacyRecoveryPayload(null);
    setCloudLoaded(true);
    notify("Dados antigos carregados. Uma cópia local será feita antes da sincronização.");
  };
  const leaveLegacyRecovery = async () => {
    setLegacyRecoveryError("");
    if (Capacitor.isNativePlatform()) {
      try{await FinanceBiometric.lock();}catch{notify("Não foi possível bloquear a sessão. Tente novamente.");return;}clearOfflineSession();window.location.reload();return;
    }
    const { error } = await supabase.auth.signOut();
    if (error) {
      setLegacyRecoveryError("Não foi possível sair agora. Os dados antigos continuam preservados neste aparelho.");
      return;
    }
    clearOfflineSession();
    resetAppState();
    userIdRef.current = null;
    legacyImportPendingRef.current = false;
    setLegacyRecoveryPayload(null);
    setCloudLoaded(false);
  };
  const resolveSyncConflict = (choice: "local" | "remote") => {
    const conflict = pendingSyncConflictRef.current;
    if (!conflict || (choice === "remote" && !conflict.remotePayload)) return;
    if (persistTimerRef.current) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    pendingSyncConflictRef.current = null;
    setSyncConflict(null);
    lastCloudUpdatedAtRef.current = conflict.remoteUpdatedAt;
    if (choice === "local") {
      const migration = migrateLegacyWeslyFaturaEntries(conflict.localPayload);
      localDirtyRef.current = true;
      skipNextPersistRef.current = false;
      hydratingRef.current = false;
      applyPayloadToState(migration.payload as Record<string, unknown>);
      notify("Rascunho restaurado. Ele será sincronizado e substituirá a versão online se ela não mudar novamente.");
      return;
    }
    const migration = migrateLegacyWeslyFaturaEntries(conflict.remotePayload as Record<string, unknown>);
    const remoteSnapshot = migration.payload as Record<string, unknown>;
    localDirtyRef.current = false;
    legacyImportPendingRef.current = false;
    skipNextPersistRef.current = !migration.changed;
    hydratingRef.current = false;
    const userId = userIdRef.current;
    if (userId) {
      localStorage.removeItem(`finance-state-draft:${userId}`);
      localStorage.removeItem(localDraftSavedAtKey(userId));
      localStorage.setItem(localBackupResolvedKey(userId), stableStringify(remoteSnapshot));
      saveLocalJsonBackup(userId, remoteSnapshot as unknown as AppSnapshot);
    }
    lastSnapshotRef.current = remoteSnapshot as unknown as AppSnapshot;
    undoSnapshotRef.current = null;
    setCanUndo(false);
    applyPayloadToState(remoteSnapshot);
    notify("Versão online aplicada. A cópia de segurança local não foi apagada.");
  };
  const settingsForPerson: IndicatorSettings = indicatorSettings[selectedPerson] || (isSalaryPerson
    ? { salary: true, expenses: true, leftover: true, card: true }
    : { salary: false, expenses: true, leftover: false, card: true });
  const updateIndicator = (key: IndicatorKey, visible: boolean) => setIndicatorSettings((current) => ({ ...current, [selectedPerson]: { ...(current[selectedPerson] || settingsForPerson), [key]: visible } }));
  const configurableIndicators: [IndicatorKey, string][] = isSalaryPerson ? [["salary", "Salário"], ["expenses", "Despesas"], ["leftover", "Sobrou"], ["card", "Gastos com cartão"]] : [["expenses", "Despesas"], ["card", "Gastos com cartão"]];
  const switchMonth = (targetMonth: string) => {
    if (!isValidMonth(targetMonth)) return;
    const userId = userIdRef.current, snapshot = latestSnapshotRef.current;
    if (snapshot?.currentMonth === targetMonth) return;
    if (!userId || !snapshot || pendingSyncConflictRef.current) { notify("Resolva a sincronização antes de trocar o mês."); return; }
    try {
      const next = moveMonth(snapshot, targetMonth);
      next.summaries = {...next.summaries,[targetMonth]:next.summaries[targetMonth] || emptyMonthlySummary()};
      writeVerified(localStorage,`finance-month-checkpoint:${userId}:${snapshot.currentMonth}`,snapshot);
      writeVerified(localStorage,`finance-state-draft:${userId}`,next);
      localStorage.setItem(localDraftSavedAtKey(userId),String(Date.now()));
      localDirtyRef.current=true;
      setPendingLocal(true);
      latestSnapshotRef.current=next;
      setArchivedMonths(next.archivedMonths);
      setArchivedData(next.archivedData);
      setEntries(next.entries);
      setSummaries(next.summaries);
      setCurrentMonth(next.currentMonth);
      setPanelInvoiceMonth(targetMonth===calendarMonth() ? "" : targetMonth,targetMonth);
      setSearch("");
      setForm(emptyRegistrationForm());
      setTab("PAINEL");
      notify("Mês aberto com segurança. Sincronizando...");
    } catch { notify("Não foi possível conferir o backup local. O mês não foi alterado."); }
  };
  const goToCurrentMonth = () => { const target=calendarMonth(); if(target===currentMonth){setPanelInvoiceMonth("");setTab("PAINEL");return;} switchMonth(target); };
  const startNewMonth = () => { try { switchMonth(nextMonth(latestSnapshotRef.current?.currentMonth || currentMonth)); } catch { notify("Mês inválido. Nenhum registro foi alterado."); } };

  const recalculateMonth = (month: string, rows: Entry[], current: Record<string, MonthlySummary>) => {
    const previous = current[month] || emptyMonthlySummary();
    const totals = financialPeriod(rows, {}, month, month, "");
    return { ...current, [month]: { ...previous, expenses: totals.allExpenses, card: totals.allCard } };
  };
  // Prepare and verify the complete next snapshot before any financial mutation is shown.
  const commitEntryChange = (month: string, id: number, updated: Entry | null, requestedMonth?: string) => {
    const uid = userIdRef.current, snapshot = latestSnapshotRef.current;
    if (!uid || !snapshot || pendingSyncConflictRef.current) { rejectRegistration("Resolva a sincronização antes de alterar."); return false; }
    const destination = requestedMonth || month;
    try {
      if (updated && (!Number.isFinite(updated.value) || updated.value <= 0 || !updated.person.trim() || !updated.origin.trim() || !updated.expense.trim())) throw new Error("Lançamento inválido.");
      if(updated){const invalid=originValidation(updated.origin,updated.expense);if(invalid)throw new Error(invalid);}
      let baseState=snapshot;
      const source=invoiceProjection(snapshot.entries,snapshot.archivedData,snapshot.currentMonth,month).sources.get(id);
      let editId=id;
      if(source){
        if(destination!==month)throw new Error("Ajuste a repetição no mês de origem antes de mover esta compra.");
        baseState=changeRecordedEntry<Entry,AppSnapshot>(snapshot,source.month,source.row.id,{...source.row,stopBefore:month});
        if(updated){
          editId=Date.now()*4096+crypto.getRandomValues(new Uint16Array(1))[0]%4096;
          updated={...updated,id:editId};
          const bucket=insertRegistration(baseState.entries,baseState.archivedData,baseState.currentMonth,month,updated);
          if(month===baseState.currentMonth) baseState.entries=bucket;
          else {
            baseState.archivedData[month]=bucket;
            baseState.archivedMonths=Array.from(new Set([month,...baseState.archivedMonths]));
          }
        }
      }
      const original = (month===baseState.currentMonth?baseState.entries:baseState.archivedData[month]||[]).find(e=>e.id===editId);
      const attributed = updated ? bindInvoiceOwner(updated, uid, original) : null;
      const next = source && !updated ? baseState : changeRecordedEntry<Entry, AppSnapshot>(baseState, month, editId, attributed, destination);
      let summaries = recalculateMonth(month, month === next.currentMonth ? next.entries : (next.archivedData[month] || []), snapshot.summaries);
      if (destination !== month && updated) summaries = recalculateMonth(destination, destination === next.currentMonth ? next.entries : (next.archivedData[destination] || []), summaries);
      next.summaries = summaries;
      checkChange(snapshot,next);
      next.control=journal(snapshot.control,(updated?"Edição":"Exclusão")+" • "+month+" • "+(updated||source?.row||original)?.person);
      if(!updated && (source||original)){
        next.control.trash=[{month,row:source?.row||original!,time:new Date().toISOString(),source:source?.month},...next.control.trash].slice(0,40);
      }
      writeVerified(localStorage, `finance-edit-checkpoint:${uid}`, snapshot);
      writeVerified(localStorage, `finance-state-draft:${uid}`, next);
      localStorage.setItem(localDraftSavedAtKey(uid), String(Date.now()));
      localDirtyRef.current = true;
      setPendingLocal(true);
      latestSnapshotRef.current = next;
      setEntries(next.entries);
      setArchivedData(next.archivedData);
      setArchivedMonths(next.archivedMonths);
      setSummaries(next.summaries);
      setControl(next.control);
      notify(updated ? "Lançamento atualizado. Salvando..." : "Lançamento apagado. Salvando...");
       if(attributed)verifyLocalRegistration(uid,attributed,destination);
      return true;
    } catch (error) { rejectRegistration(error instanceof Error ? error.message : "Não foi possível salvar a alteração."); return false; }
  };
  const editEntry = (month: string, updated: Entry, requestedMonth?: string) => commitEntryChange(month, updated.id, updated, requestedMonth);
  const deleteEntry = (month:string,id:number) => {
    const item=recordedEntriesForMonth(projected.active,projected.archive,currentMonth,month).find(e=>e.id===id);
    if(item && schedule(item).mode!=="once" && !window.confirm("Excluir esta cobrança e encerrar as repetições a partir de "+month+"? Os meses anteriores serão mantidos.")) return;
    commitEntryChange(month,id,null);
  };

  const register = (event: FormEvent, shownMonth:string) => {
    event.preventDefault();
    if (lastSubmittedFormRef.current === form) return;
    if(pendingSyncConflictRef.current){rejectRegistration("Resolva o conflito de sincronização antes de registrar.");return;}
    const value = parseAmount(form.value);
    const person = form.person.trim();
    const origin = form.origin.trim();
    const expense = form.expense.trim();
    if (!person || !origin || !expense) {
      rejectRegistration("Preencha pessoa, origem e despesa.");
      return;
    }
    if (!Number.isFinite(value) || value <= 0) {
      rejectRegistration("Informe um valor maior que zero. Use vírgula ou ponto.");
      return;
    }
    const invalidOrigin=originValidation(origin,expense);
    if(invalidOrigin){rejectRegistration(invalidOrigin);return;}
    const usesBillingCycle = isWeslyFaturaEntry(person, origin, expense);
    const separateInvoice = useInvoiceMonth && isCardOrigin(origin) && isInvoiceExpense(expense);
    const purchaseDate = form.purchaseDate.trim();
    if (usesBillingCycle && !separateInvoice && !validPurchaseDate(purchaseDate)) {
      rejectRegistration("Informe uma data de compra válida.");
      return;
    }
    let entryMonth:string;
    try {
      entryMonth=formDestination(useInvoiceMonth,form,currentMonth,invoiceMonth,new Date());
      if(entryMonth!==shownMonth){rejectRegistration("O mês mudou. Confira a fatura antes de registrar.");return;}
    }catch{rejectRegistration("Escolha um mês de fatura válido.");return;}
    const snapshot=latestSnapshotRef.current,uid=userIdRef.current;
    if(!snapshot||!uid||snapshot.currentMonth!==currentMonth){rejectRegistration("Não foi possível confirmar a conta e o mês selecionado. Tente novamente.");return;}
    const problem=scheduleError(form);
    if(problem){rejectRegistration(problem);return;}
    const newEntry: Entry = bindInvoiceOwner({ id: Date.now()*4096+crypto.getRandomValues(new Uint16Array(1))[0]%4096, person, origin, expense, value, ...purchaseInfo(form), ...(usesBillingCycle && !separateInvoice ? { purchaseDate } : {}) },uid);
    if(schedule(newEntry).mode!=="once" && invoiceProjection(snapshot.entries,snapshot.archivedData,currentMonth,entryMonth).rows.some(r=>
      isCardOrigin(r.origin)&&isInvoiceExpense(r.expense)&&seriesKey(r,entryMonth)===seriesKey(newEntry,entryMonth))){
      rejectRegistration("Esta compra já aparece na fatura. Edite o lançamento existente.");return;
    }
    if(!Number.isSafeInteger(newEntry.id) || [snapshot.entries,...Object.values(snapshot.archivedData)].some(rows=>rows.some(row=>row.id===newEntry.id))){rejectRegistration("Identificador em conflito. Tente registrar novamente.");return;}
    if(newEntry.purchaseName && schedule(newEntry).mode==="once" && bill(snapshot,entryMonth).some(r=>r.person===person && r.value===value && normalizedLabel(r.purchaseName||"")===normalizedLabel(newEntry.purchaseName||"")) && !window.confirm("Já existe uma compra com esse nome e valor na fatura. Registrar outra?"))return;
    const nextMonthRows = insertRegistration(snapshot.entries,snapshot.archivedData,currentMonth,entryMonth,newEntry);
    const draft:AppSnapshot={...snapshot,entries:entryMonth===currentMonth?nextMonthRows:snapshot.entries,archivedData:entryMonth===currentMonth?snapshot.archivedData:{...snapshot.archivedData,[entryMonth]:nextMonthRows},archivedMonths:entryMonth===currentMonth?snapshot.archivedMonths:Array.from(new Set([entryMonth,...snapshot.archivedMonths])),summaries:recalculateMonth(entryMonth,nextMonthRows,snapshot.summaries)};
    if(usesBillingCycle||separateInvoice){draft.selectedPerson=person;const k=paidExpenseKey(entryMonth,"FATURA");if(typeof draft.paidExpenses[k]!=="boolean")draft.paidExpenses={...draft.paidExpenses,[k]:false};}
    try{checkChange(snapshot,draft);draft.control=journal(snapshot.control,"Registro • "+person+" • "+entryMonth);writeVerified(localStorage,`finance-state-draft:${uid}`,draft);localStorage.setItem(localDraftSavedAtKey(uid),String(Date.now()));localDirtyRef.current=true;setPendingLocal(true);latestSnapshotRef.current=draft;lastSubmittedFormRef.current=form;}catch{notify("Não foi possível confirmar a gravação. Confira o rascunho antes de tentar novamente.");return;}
    setControl(draft.control);
    if (entryMonth === currentMonth) setEntries(nextMonthRows);
    else {
      setArchivedData((current) => ({ ...current, [entryMonth]: nextMonthRows }));
      setArchivedMonths((current) => current.includes(entryMonth) ? current : [entryMonth, ...current]);
    }
    if (usesBillingCycle||separateInvoice) {
      setSelectedPerson(person);
      setPaidExpenses((current) => {
        const key = paidExpenseKey(entryMonth, "FATURA");
        return typeof current[key] === "boolean" ? current : { ...current, [key]: false };
      });
    }
    setSummaries((current) => recalculateMonth(entryMonth, nextMonthRows, current));
    setForm(emptyRegistrationForm());
    if(separateInvoice)setPanelInvoiceMonth(entryMonth);
    if(Capacitor.isNativePlatform())void NativeReminder.event({kind:"register"}).catch(()=>{});
    notify(usesBillingCycle||separateInvoice ? `Fatura de ${person} registrada em ${entryMonth}.` : "Registro adicionado. Salvando...");
    verifyLocalRegistration(uid,newEntry,entryMonth);
    setTab("HISTÓRICO");
  };

  useEffect(()=>{if(!cloudLoaded||tab!=="PAINEL"||!showMascot){setMascotActive(false);return;}setMascotActive(true);const t=window.setTimeout(()=>setMascotActive(false),10000);return()=>window.clearTimeout(t)},[cloudLoaded,tab,showMascot,selectedExpenses]);
  // Leave saved account palettes intact. Adopt the new brand locally until the next explicit color selection.
  const [useBrand,setUseBrand]=useState(()=>{try{return localStorage.getItem("finance-custom-colors-v2")!=="1"}catch{return true}});
  const choosePalette=(next:ThemePalette)=>{
    try{localStorage.setItem("finance-custom-colors-v2","1")}catch{}
    setUseBrand(false);
    setPalette(next);
  };
  const brandActive = useBrand || retiredPreset(palette.primary,palette.end);
  const chosenColor = brandActive || !validColor(palette.primary) ? "#08756f" : palette.primary;
  const endColor = brandActive ? "#08756f" : validColor(palette.end) ? palette.end : gradientEnd(chosenColor);
  const gradientAngle = [90,135,180].includes(palette.angle || 0) ? palette.angle! : 135;
  // Wait for the account's palette to hydrate; never overwrite the pre-login palette with a loading default.
  useEffect(()=>{
    if(!cloudLoaded||cloudLoadError||!userIdRef.current)return;
    const chosen={start:chosenColor,end:endColor,angle:gradientAngle};
    applyPresentationTheme(document.documentElement,chosen);
    saveDevicePalette(localStorage,chosen);
  },[cloudLoaded,cloudLoadError,chosenColor,endColor,gradientAngle]);


  const hubUid=userIdRef.current||"";
  const alertKey="finance-alerts:"+hubUid;
  const alerts=!!hubUid&&readDraft<boolean>(localStorage,alertKey)===true;
  const today=new Date().toDateString();
  useEffect(()=>{
    if(!hubUid||!cloudLoaded||syncConflict||cloudLoadError||!latestSnapshotRef.current)return;
    try{dailyBackup(hubUid,latestSnapshotRef.current);setBackupWarn(false)}catch{setBackupWarn(true)}
  },[hubUid,cloudLoaded,today,syncConflict,cloudLoadError]);
  useEffect(()=>{
    if(!alerts||!cloudLoaded||cloudLoadError||syncConflict||!Capacitor.isNativePlatform())return;
    const target=openInvoiceMonth(new Date());
    const upcoming=bill({entries,archivedData,currentMonth},target);
    const names=Array.from(new Set(upcoming.map(r=>r.person)));
    const kinds=[
      upcoming.some(r=>{const p=schedule(r);return p.mode==="parts"&&p.part===p.count})?"last":"",
      upcoming.some(r=>schedule(r).mode==="monthly")?"monthly":"",
      names.some(p=>sum(upcoming.filter(r=>r.person===p))>(control?.payments[paymentKey(target,p)]||0))?"pending":""
    ].filter(Boolean);
    for(const kind of kinds){
      const marker=alertKey+":"+kind;
      if(localStorage.getItem(marker)===target)continue;
      void NativeReminder.event({kind:kind as "last"|"monthly"|"pending"}).then(()=>localStorage.setItem(marker,target)).catch(()=>{});
    }
  },[alerts,alertTick,hubUid,cloudLoaded,cloudLoadError,syncConflict,today,entries,archivedData,currentMonth,control]);
  const toggleAlerts=async()=>{
    if(!Capacitor.isNativePlatform()){notify("Ative os avisos pelo APK Android.");return;}
    try{
      if(!alerts&&!(await NativeReminder.permission()).granted){notify("Permita as notificações nas configurações do Android.");return}
      localStorage.setItem(alertKey,String(!alerts));bumpAlert(n=>n+1);
    }catch{notify("Não foi possível ativar os avisos.");}
  };
  const commitHub=(b:Ledger,label:string,restore=false)=>{
    const old=latestSnapshotRef.current;
    if(!old||!hubUid||!cloudLoaded||cloudLoadError||pendingSyncConflictRef.current||userIdRef.current!==hubUid)return false;
    if(!restore&&(old.entries!==entries||old.archivedData!==archivedData||old.control!==control))return false;
    try{
      if(restore&&(!isSnapshotComplete(b as unknown as Record<string,unknown>)||!hasAnyDetailedEntries(b as unknown as Record<string,unknown>)))throw Error("Cópia incompleta.");
      const next:AppSnapshot=reconcileDerivedSummaries({...old,...b,control:journal(b.control,label)});
      checkChange(old,next);
      writeVerified(localStorage,"finance-edit-checkpoint:"+hubUid,old);
      writeVerified(localStorage,"finance-state-draft:"+hubUid,next);
      localStorage.setItem(localDraftSavedAtKey(hubUid),String(Date.now()));
      latestSnapshotRef.current=next;localDirtyRef.current=true;setPendingLocal(true);
      if(restore){applyPayloadToState(next as unknown as Record<string,unknown>);setTab("PAINEL");notify("Cópia restaurada. Confira a sincronização.");}
      else {setEntries(next.entries);setArchivedData(next.archivedData);setArchivedMonths(next.archivedMonths);setSummaries(next.summaries);setControl(next.control)}
      return true;
    }catch(e){notify(e instanceof Error?e.message:"Não foi possível guardar a alteração.");return false}
  };

  if (legacyRecoveryPayload) return <div className="month-modal-backdrop" role="presentation"><div className="month-modal" role="dialog" aria-modal="true" aria-labelledby="legacy-recovery-title"><span className="modal-kicker">RECUPERAÇÃO DE DADOS</span><h2 id="legacy-recovery-title">Encontramos dados antigos neste aparelho</h2><p>Esses dados ainda não estão vinculados a uma conta. Eles continuam intactos; confirme que pertencem a <strong>{accountLabel}</strong> antes de importar.</p>{legacyRecoveryError && <p role="alert">{legacyRecoveryError}</p>}<div className="month-modal-actions"><button type="button" className="modal-cancel" onClick={() => { void leaveLegacyRecovery(); }}>Sair e trocar de conta</button><button type="button" className="modal-confirm" onClick={recoverLegacyData}>Recuperar nesta conta</button></div></div></div>;
  const connectionStatus=syncStatus({online:networkOnline,conflict:!!syncConflict,backupPending,busy:isSyncing||autoSyncing,pending:pendingLocal||localDirtyRef.current,failed:syncFailed,verifiedAt:syncReceipt&&syncReceipt.uid===userIdRef.current?syncReceipt.at:null,now:syncClock});
  if (!cloudLoaded) return <div className="auth-loading">Carregando seus dados salvos...</div>;
  if (cloudLoadError) return <div className="auth-loading"><div style={{padding:24,maxWidth:400,textAlign:"center"}}><p>{cloudLoadError}</p><button type="button" className="premium-passkey-button" onClick={()=>window.location.reload()}>Voltar ao acesso</button></div></div>;
  return (
      <div className={`sheet-app aurora-app ${tab === "PAINEL" ? "premium-home" : ""} ${boldText ? "strong-mode" : ""}`}>
      <header className="sheet-topbar"><button type="button" className="premium-menu-trigger" aria-label="Abrir menu" aria-expanded={menuOpen} onClick={()=>setMenuOpen(v=>!v)}><Menu size={21}/></button><button className="sheet-brand account-button" type="button" onClick={() => {if(Capacitor.isNativePlatform()){setSettingsTab("Aparência");setShowSettings(true);}else setShowIconPicker(true);}} aria-label="Alterar aparência do aplicativo" title="Alterar aparência"><span className="sheet-logo palette-logo"><img src="/icons/premium-mobile.jpg?v=26" alt="Finanças Premium" /></span><span><strong>{selectedPerson || "Wesly"}</strong><small>{currentMonth}{!Capacitor.isNativePlatform()&&<span style={{marginLeft:5,fontSize:9,fontWeight:700,letterSpacing:".06em",border:"1px solid currentColor",borderRadius:4,padding:"1px 3px"}}>WEB</span>}</small></span></button><div className="top-actions"><AuroraThemeButton /><button className="top-icon" type="button" onClick={(event) => { event.preventDefault(); setShowSettings(true); }} aria-label="Configurações"><Settings2 size={18} /></button></div></header>
      <div className="sync-strip" style={{margin:"4px 12px",padding:"8px 10px",border:"1px solid var(--aurora-border)",borderRadius:16,background:"var(--aurora-surface)",color:"var(--aurora-ink)",display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
        <span role="status" aria-live="polite" style={{display:"flex",alignItems:"center",gap:7,flex:"1 1 140px",minWidth:0,fontSize:12,fontWeight:600}}><span aria-hidden="true" style={{width:10,height:10,flexShrink:0,borderRadius:"50%",background:({green:"#22c55e",amber:"#eab308",red:"#ef4444",gray:"#9ca3af"})[connectionStatus.tone]}}/>{connectionStatus.label}</span>
        <button type="button" disabled={!networkOnline||isSyncing||autoSyncing||!!syncConflict} onClick={()=>void syncNow()} style={{display:"flex",alignItems:"center",justifyContent:"center",gap:5,background:"transparent",color:"var(--aurora-ink)",border:"1px solid var(--theme-primary)",borderRadius:20,padding:"7px 10px",fontSize:12,fontWeight:600,opacity:!networkOnline||isSyncing||autoSyncing||syncConflict?.remoteUpdatedAt?0.6:1}}><RefreshCw size={17}/><span className="sr-only">Sincronizar</span></button>
      </div>
      {invoicePrefPending&&<div role="status" style={{margin:"0 12px",fontSize:12,color:"var(--aurora-ink)"}}>Preferência da fatura · aguardando confirmação da conta</div>}
      {menuOpen && <div className="premium-menu-overlay" onClick={()=>setMenuOpen(false)}><aside className="premium-menu" aria-label="Menu de navegação" onClick={e=>e.stopPropagation()}><div className="premium-menu-heading"><strong>FINANÇAS</strong><button type="button" aria-label="Fechar menu" onClick={()=>setMenuOpen(false)}><X size={20}/></button></div><nav>{[["PAINEL",HomeIcon],["REGISTRO",ClipboardList],["HISTÓRICO",History],["CATEGORIAS",BarChart3],["LISTA",ClipboardList],["GRÁFICOS",BarChart3],["CENTRAL DA FATURA",ClipboardList]].map(([name,Icon])=><button key={name as string} className={tab===name?"selected":""} type="button" onClick={()=>{setTab(name as string);setMenuOpen(false)}}><Icon size={19}/><span>{String(name).toLocaleLowerCase("pt-BR").replace(/^./, c => c.toLocaleUpperCase("pt-BR"))}</span></button>)}<button type="button" onClick={()=>{setMenuOpen(false);setShowSettings(true)}}><Settings2 size={19}/>Configurações</button></nav><div className="premium-menu-tools"><button type="button" className={`sync-now-button ${isSyncing ? "is-syncing" : ""}`} onClick={() => { void syncNow(); }} disabled={isSyncing} aria-label="Sincronizar agora" title={isSyncing ? "Sincronizando..." : "Sincronizar agora"}><RefreshCw size={15} /> <span>{isSyncing ? "Salvando" : "Sincronizar"}</span></button><button type="button" className={`bold-toggle ${boldText ? "active" : ""}`} onClick={toggleBoldText} aria-label="Alternar texto em negrito" title="Alternar negrito"><Bold size={15} /><span>Negrito</span></button><button className="undo-button" type="button" onClick={(event) => { event.preventDefault(); undoLastAction(); }} disabled={!canUndo} aria-label="Desfazer última ação" title="Desfazer última ação (Ctrl+Z)"><Undo2 size={16} /><span>Desfazer</span></button><button className="top-icon sign-out-button" type="button" onClick={() => { void handleSignOut(); }} aria-label="Sair da conta" title="Sair"><LogOut size={18} /><span>Sair</span></button></div></aside></div>}
      {showIconPicker && <div className="icon-picker-backdrop" role="presentation" onClick={() => setShowIconPicker(false)}><div className="icon-picker-modal" role="dialog" aria-modal="true" aria-labelledby="icon-picker-title" onClick={(event) => event.stopPropagation()}><div className="icon-picker-heading"><strong id="icon-picker-title">Escolher ícone</strong><button type="button" onClick={() => setShowIconPicker(false)} aria-label="Fechar escolha de ícone"><X size={16} /></button></div><div className="icon-picker-options">{appIconOptions.map((option) => <button type="button" className={appIcon === option.id ? "selected" : ""} key={option.id} onClick={() => chooseAppIcon(option.id)}><img src={`/icons/${option.id}.svg`} alt="" /><span>{option.label}</span></button>)}</div><small>Salvo automaticamente nesta conta.</small></div></div>}
      <main className="sheet-main">
        {backupWarn&&<p role="alert">Sem espaço para o backup diário. Confira o armazenamento.</p>}
        {tab==="CENTRAL DA FATURA"&&hubUid&&cloudLoaded&&<FinanceHub key={hubUid+invoiceMonth+currentMonth} uid={hubUid} book={{entries,archivedData,archivedMonths,currentMonth,people,control}} month={invoiceMonth} person={selectedPerson} salary={showSalary?selectedSalary:0} copies={copiesFor(hubUid)} sync={connectionStatus.label} balance={{expenses:dashboardExpenses,salary:showSalary?selectedSalary:undefined,discount:selectedExpenses,leftover:showSalary?leftover:undefined,person:selectedPerson,period:currentMonth}} commit={commitHub} back={()=>setTab("PAINEL")} alerts={alerts} toggle={()=>void toggleAlerts()}/>} 
        {message && <div className="sheet-message" role="status">{message}</div>}
        {availableUpdate && <button type="button" className="premium-passkey-button" onClick={()=>{setSettingsTab("Atualização");setShowSettings(true);}}><Download size={17}/> Atualização disponível: {availableUpdate}</button>}
        {integrityIssues.length > 0 && <div className="sheet-message" role="alert">Inconsistência financeira detectada ({integrityIssues.length}). Nenhum registro foi corrigido automaticamente. {integrityIssues[0].month}: {integrityIssues[0].kind}.</div>}
      {tab === "PAINEL" && <Dashboard invoiceMonth={useInvoiceMonth?invoiceMonth:undefined} invoiceOptions={invoiceMonthOptions(new Date(),currentMonth,invoiceMonth)} onInvoiceMonthChange={setPanelInvoiceMonth} insights={selectedEntries} people={people} settings={settingsForPerson} month={currentMonth} salary={selectedSalary} showSalary={showSalary} onToggleSalary={() => setShowSalary((current) => !current)} expenses={selectedExpenses} dashboardExpenses={dashboardExpenses} leftover={leftover} card={selectedCard} generalInvoiceTotal={generalInvoiceTotal} showMascot={showMascot} selectedPerson={selectedPerson} onPersonChange={selectPerson} onRegister={() => setTab("REGISTRO")} onHistory={() => setTab("HISTÓRICO")} onCharts={()=>setTab("GRÁFICOS")} onCurrentMonth={goToCurrentMonth} onEditSalary={openSalaryEditor} onShareInvoice={()=>setShowInvoiceShare(true)} />}
      {tab==="PAINEL"&&<button className="premium-chart-link fh-link" type="button" onClick={()=>setTab("CENTRAL DA FATURA")}><ClipboardList size={18}/>Central da fatura</button>}
        {tab==="PAINEL"&&showInvoiceShare&&<InvoiceSharePanel people={people} selectedPerson={selectedPerson} month={invoiceMonth} active={projected.active} archive={projected.archive} currentMonth={currentMonth} blocked={!cloudLoaded||!!cloudLoadError||!!syncConflict||integrityIssues.some(issue=>issue.month===invoiceMonth)} onClose={()=>setShowInvoiceShare(false)}/>}
        {tab === "GRÁFICOS" && <section className="premium-chart-page"><div className="section-title"><h1>Visão financeira</h1></div><AuroraInsights view={financialInsights(policy)} person={selectedPerson} purchaseLabel={purchaseLabel}/></section>}
        {tab === "REGISTRO" && <Register panelMonth={invoiceMonth} month={currentMonth} invoiceModeEnabled={useInvoiceMonth} onInvoiceModeChange={enabled=>{const uid=userIdRef.current;if(!uid)return;try{localStorage.setItem(invoicePendingKey(uid),String(enabled));localStorage.setItem(invoicePreferenceKey(uid),String(enabled));setUseInvoiceMonth(enabled);setInvoicePrefPending(true);setInvoicePrefRequest(n=>n+1);setForm(f=>({...f,invoiceMonth:undefined}));}catch{notify("Não foi possível salvar a preferência.");}}} form={form} setForm={setForm} onSubmit={register} people={people} origins={origins} expenses={visibleExpenses} />}
        {tab === "HISTÓRICO" && <HistoryView invoiceModeEnabled={useInvoiceMonth} entries={filteredEntries} allEntries={selectedEntries} invoiceMonth={invoiceMonth} generalInvoiceEntries={generalInvoiceEntries} search={search} setSearch={setSearch} month={currentMonth} archivedMonths={archivedMonths} archivedData={projected.archive} summaries={summaries} person={selectedPerson} onEdit={editEntry} onDelete={deleteEntry} onMonthChange={switchMonth} />}
        {tab === "CATEGORIAS" && <CategoriesView people={people} origins={origins} expenses={expenses} hiddenExpenses={hiddenExpensesByMonth[currentMonth] || []} onRename={updateCategory} onAdd={addCategory} onRemove={removeCategory} />}
      {tab === "LISTA" && <ExpenseListView month={currentMonth} salary={isSalaryPerson ? summary.salary : 0} entries={selectedEntries} invoiceCycles={visibleWeslyInvoiceCycles} currentInvoiceMonth={invoiceMonth} selectedPerson={selectedPerson} expenses={visibleExpenses} paidExpenses={paidExpenses} onTogglePaid={togglePaidExpense} onToggleInvoicePaid={toggleInvoicePaid} />}
      </main>

      {tab === "PAINEL" && isSalaryPerson && <FinanceMascot leftover={leftover} activityKey={selectedExpenses} visible={showMascot && mascotActive} />}
      {showSalaryEditor && <div className="salary-editor-backdrop" role="presentation" onClick={() => setShowSalaryEditor(false)}><div className="salary-editor-modal" role="dialog" aria-modal="true" aria-labelledby="salary-editor-title" onClick={(event) => event.stopPropagation()}><span className="modal-kicker">EDITAR SALÁRIO</span><h2 id="salary-editor-title">Salário de {currentMonth}</h2><p>Altere o valor deste mês. O salário ficará salvo no histórico mensal do Supabase.</p><label className="field-label">VALOR DO SALÁRIO<input className="sheet-input" inputMode="decimal" autoFocus value={salaryDraft} onChange={(event) => setSalaryDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") saveSalary(); }} /></label><div className="month-modal-actions"><button type="button" className="modal-cancel" onClick={() => setShowSalaryEditor(false)}>Cancelar</button><button type="button" className="modal-confirm" onClick={saveSalary}>Salvar salário</button></div></div></div>}
      {showSettings && <div className="settings-backdrop" role="presentation" onClick={() => setShowSettings(false)}><div className={`settings-modal${settingsTab==="Lembretes"?" settings-reminders-modal":""}`} role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={(event) => event.stopPropagation()}><div className="settings-heading"><div><h2 id="settings-title">Configurações</h2></div><button type="button" className="settings-close" onClick={() => setShowSettings(false)} aria-label="Fechar configurações"><X size={18} /></button></div><div className="premium-segments settings-segments">{["Aparência","Indicadores","Lembretes","Backup","Segurança",...(Capacitor.isNativePlatform()?["Atualização"]:[])].map(n=><button key={n} type="button" aria-pressed={settingsTab===n} onClick={()=>setSettingsTab(n)}>{n}</button>)}</div>{settingsTab==="Indicadores" && <><p>Usuário logado possui salário e sobra. Os demais perfis mostram apenas despesas e cartão.</p><div className="settings-list">{configurableIndicators.map(([key, label]) => <label className={`settings-row settings-row-${key}`} key={key}><span>{label}</span><input type="checkbox" checked={settingsForPerson[key]} onChange={(event) => updateIndicator(key, event.target.checked)} /><span className="toggle-track" aria-hidden="true"><span /></span></label>)}</div></>}{settingsTab==="Lembretes" && <div className="reminder-section" key="reminder-settings">{Capacitor.isNativePlatform()?<><section className="reminder-group" aria-labelledby="reminder-permission-title"><h3 className="reminder-group-title" id="reminder-permission-title">Notificações e permissões</h3><div className="reminder-actions"><button type="button" className="palette-reset" onClick={async()=>{try{const p=await NativeReminder.permission();if(!p.granted){notify("Permissão de notificação negada.");return;}await NativeReminder.test();notify("Notificação de teste enviada.");}catch{notify("Confira as permissões do Android.");}}}>Testar notificação</button><button type="button" className="palette-reset" onClick={()=>void NativeReminder.settings()}>Permissões do Android</button><button type="button" className="palette-reset" onClick={()=>void NativeReminder.exactSettings().catch(()=>notify("Confira Alarmes e lembretes no Android."))}>Autorizar horários exatos</button><button type="button" className="palette-reset" onClick={()=>void NativeReminder.batterySettings().catch(()=>notify("Abra as informações do aplicativo."))}>Configurar bateria</button><button type="button" className="palette-reset" onClick={()=>void NativeReminder.reliability().then(setNotificationReliability).catch(()=>notify("Não foi possível consultar permissões."))}>Conferir permissões</button></div>{notificationReliability&&<div className="reminder-status" role="status"><div><span>Notificações</span><strong data-ok={notificationReliability.granted}>{notificationReliability.granted?"Permitidas":"Bloqueadas"}</strong></div><div><span>Horários exatos</span><strong data-ok={notificationReliability.exact}>{notificationReliability.exact?"Permitidos":"Pendentes"}</strong></div><div><span>Bateria</span><strong data-ok={notificationReliability.unrestricted}>{notificationReliability.unrestricted?"Sem restrições":"Conferir restrições"}</strong></div></div>}</section><section className="reminder-group" aria-labelledby="reminder-card-title"><h3 className="reminder-group-title" id="reminder-card-title">Lembretes do cartão</h3><p>Informe o dia do mês. Use 0 para desligar o aviso.</p><div className="reminder-card-fields"><label className="field-label reminder-field"><span>FECHAMENTO</span><input className="sheet-input" type="number" min="0" max="31" value={cardClosing} onChange={e=>setCardClosing(Number(e.target.value))}/></label><label className="field-label reminder-field"><span>VENCIMENTO</span><input className="sheet-input" type="number" min="0" max="31" value={cardDue} onChange={e=>setCardDue(Number(e.target.value))}/></label></div><button type="button" className="palette-reset reminder-save-button" onClick={async()=>{try{const p=await NativeReminder.permission();if(!p.granted){notify("Permissão negada.");return;}await NativeReminder.card({closing:cardClosing,due:cardDue});localStorage.setItem("finance-notify-closing",String(cardClosing));localStorage.setItem("finance-notify-due",String(cardDue));notify("Avisos da fatura configurados.");}catch{notify("Confira os dias da fatura.");}}}>Salvar avisos da fatura</button><small className="backup-note">O fechamento usado no cálculo da fatura permanece no dia 6. Lembrete local, mesmo sem internet. O Android pode atrasar a entrega para economizar bateria.</small></section></>:<small className="backup-note">Permita notificações no navegador. O atalho PWA precisa ser aberto pelo menos uma vez.</small>}</div>}{settingsTab==="Aparência" && <div className="premium-appearance"><div className="premium-segments">{[["auto","Automático"],["light","Claro"],["dark","Escuro"]].map(([v,n])=><button type="button" key={v} aria-pressed={mode===v} onClick={()=>setMode(v as "auto"|"light"|"dark")}>{n}</button>)}</div><div className="premium-gradient-preview" style={{background:`linear-gradient(${gradientAngle}deg,${chosenColor},${endColor})`}}><span className="palette-logo palette-logo-preview"><img src="/icons/premium-mobile.jpg?v=26" alt="Logo original"/></span><strong>Prévia do tema</strong></div><div className="premium-segments"><button type="button" aria-pressed={!customGradient} onClick={()=>setCustomGradient(false)}>Temas</button><button type="button" aria-pressed={customGradient} onClick={()=>setCustomGradient(true)}>Personalizar</button></div>{!customGradient ? <div className="emerald-presets">{gradientPresets.map(([name,a,b])=><button type="button" key={name} aria-pressed={chosenColor===a&&endColor===b} onClick={()=>choosePalette({...smartPalette(a),end:b,angle:135})}><i style={{background:`linear-gradient(135deg,${a},${b})`}}/>{name}</button>)}</div>:<><div className="premium-color-pair">{[["Inicial",chosenColor],["Final",endColor]].map(([label,color],i)=><label key={label} className="premium-color-control"><span>Cor {label}</span><input type="color" value={color} onChange={e=>{const v=e.target.value;choosePalette(i===0?{...smartPalette(v),end:endColor,angle:gradientAngle}:{...smartPalette(chosenColor),end:v,angle:gradientAngle})}}/></label>)}</div><div className="premium-segments">{[[90,"Horizontal"],[135,"Diagonal"],[180,"Vertical"]].map(([v,n])=><button type="button" key={v} aria-pressed={gradientAngle===v} onClick={()=>choosePalette({...smartPalette(chosenColor),end:endColor,angle:Number(v)})}>{n}</button>)}</div></>}<button type="button" className="palette-reset" onClick={()=>choosePalette({...smartPalette("#08756f"),end:"#08756f",angle:135})}>Restaurar azul-petróleo</button><label className="premium-mascot-option"><span>Exibir Mascote</span><input type="checkbox" checked={showMascot} onChange={e=>setShowMascot(e.target.checked)} /></label></div>}{settingsTab==="Segurança" && <PasskeySettings/>}{settingsTab==="Atualização" && Capacitor.isNativePlatform() && <AppUpdateSettings/>}{settingsTab==="Backup" && <><button type="button" className="palette-reset month-management-button" onClick={() => { setShowSettings(false); requestNewMonth(); }}>Começar novo mês</button><button type="button" className="palette-reset backup-export-button" onClick={downloadJsonBackup}><Download size={15} /> Baixar backup JSON</button><small className="backup-note">Um backup local também é salvo automaticamente ao fechar ou colocar o app em segundo plano.</small></>}<button type="button" className="settings-done" onClick={closeSettings}>Concluir</button></div></div>}
      {showNewMonthConfirm && <div className="month-modal-backdrop" role="presentation"><div className="month-modal" role="dialog" aria-modal="true" aria-labelledby="new-month-title"><span className="modal-kicker">ARQUIVAR MÊS</span><h2 id="new-month-title">Começar um novo mês?</h2><p>Os lançamentos de <strong>{currentMonth}</strong> serão salvos no histórico e a tela ficará pronta para {nextMonth(currentMonth)}.</p><div className="month-modal-actions"><button type="button" className="modal-cancel" onClick={() => setShowNewMonthConfirm(false)}>Cancelar</button><button type="button" className="modal-confirm" onClick={() => { setShowNewMonthConfirm(false); startNewMonth(); }}>Começar novo mês</button></div></div></div>}
      {syncConflict && <div className="month-modal-backdrop" role="presentation"><div className="month-modal" role="alertdialog" aria-modal="true" aria-labelledby="sync-conflict-title"><span className="modal-kicker">SINCRONIZAÇÃO</span><h2 id="sync-conflict-title">Há duas versões diferentes</h2>{syncConflict.remotePayload&&<p>{comparison(syncConflict.localPayload as unknown as Book,syncConflict.remotePayload as unknown as Book)}</p>}<p>A cópia local (rascunho ou backup automático) foi preservada. Escolha qual versão manter. Restaurar a cópia local substituirá os dados online; os backups anteriores continuam no aparelho.</p><div className="month-modal-actions"><button type="button" className="modal-cancel" onClick={() => resolveSyncConflict("remote")} disabled={!syncConflict.remotePayload}>{syncConflict.remotePayload ? "Manter versão online" : "Versão online indisponível"}</button><button type="button" className="modal-confirm" onClick={() => resolveSyncConflict("local")}>Restaurar deste aparelho</button></div></div></div>}
    </div>
  );
}

function Dashboard({ invoiceMonth,invoiceOptions,onInvoiceMonthChange,insights, people, settings, month, salary, showSalary, onToggleSalary, expenses, dashboardExpenses, leftover, card, generalInvoiceTotal, showMascot, selectedPerson, onPersonChange, onRegister, onHistory, onCharts, onCurrentMonth, onEditSalary,onShareInvoice }: { invoiceMonth?:string;invoiceOptions:string[];onInvoiceMonthChange:(month:string)=>void;insights: Entry[]; people: string[]; settings: IndicatorSettings; month: string; salary: number; showSalary: boolean; onToggleSalary: () => void; expenses: number; dashboardExpenses: number; leftover: number; card: number; generalInvoiceTotal: number; showMascot: boolean; selectedPerson: string; onPersonChange: (name: string) => void; onRegister: () => void; onHistory: () => void; onCharts:()=>void; onCurrentMonth: () => void; onEditSalary: () => void;onShareInvoice:()=>void }) {
  const [showBalance, setShowBalance] = useState(true);
  const face = expenses === 0 ? "😐" : leftover > 0 ? "🙂" : "😟";
  const faceLabel = expenses === 0 ? "Ainda Sem Lançamentos" : leftover > 0 ? "Saldo Positivo" : leftover < 0 ? "Saldo Negativo" : "Saldo Zerado";
  return (
    <section className="panel-view">
      <button type="button" className="month-chip" onClick={onCurrentMonth} aria-label="Abrir mês atual">MÊS ATUAL <strong>{month}</strong></button>
      {invoiceMonth&&settings.card&&<Field label="MÊS DA FATURA EXIBIDA"><Select value={invoiceMonth} options={invoiceOptions} placeholder="Selecionar fatura" onChange={onInvoiceMonthChange}/></Field>}
      <div className={`welcome-strip ${!settings.salary ? "without-salary" : ""} ${leftover < 0 ? "negative-balance" : ""}`}>
        <div className="welcome-copy"><span>Bem-Vindo,</span><EmeraldSelect className="person-switcher" value={selectedPerson} onChange={onPersonChange} options={people} placeholder={people.length ? "Selecionar" : "Sem pessoas"} label="Selecionar nome" /></div>
        {settings.leftover && <div className={`aurora-hero ${leftover < 0 ? "aurora-negative" : ""}`}><div className="aurora-hero-copy"><span className="aurora-eyebrow">SALDO DISPONÍVEL</span><strong>{showBalance ? <AuroraMoney key={`${month}:${selectedPerson}:saldo`} value={leftover} /> : "R$ •••••"}</strong><small>{faceLabel}</small><button type="button" className="aurora-balance-toggle" onClick={() => setShowBalance(v => !v)} aria-label={showBalance ? "Ocultar saldo" : "Mostrar saldo"}>{showBalance ? <Eye size={16}/> : <EyeOff size={16}/>}</button></div>{showBalance && showSalary && settings.salary && <AuroraBalanceRing salary={salary} leftover={leftover} />}</div>}
        {settings.salary && <Metric key={`${month}:${selectedPerson}:Salário`} label="Salário" value={salary} visible={showSalary} onToggleVisibility={onToggleSalary} editable onClick={onEditSalary} />}
        {settings.expenses && <Metric key={`${month}:${selectedPerson}:Despesas`} label="Despesas" value={dashboardExpenses} tone="danger" />}
        {settings.card && <Metric key={`${month}:${selectedPerson}:Gastos com cartão`} label={invoiceMonth?"Fatura individual":"Gastos com cartão"} value={card} tone="danger" />}
        {settings.card && (invoiceMonth||normalizedLabel(selectedPerson) === "WESLY") && <Metric key={`${month}:${selectedPerson}:Valor total da fatura`} label="Valor total da fatura" value={generalInvoiceTotal} tone="danger" />}
      </div>
      <div className="dashboard-actions"><button type="button" onClick={(event) => { event.preventDefault(); onRegister(); }} className={`green-action ${leftover < 0 ? "danger-action" : ""}`}><CirclePlus size={19} /> Registrar despesa</button><button type="button" onClick={(event) => { event.preventDefault(); onHistory(); }} className="light-action"><History size={18} /> Ver histórico</button></div>
      {people.length>0&&<button type="button" className="premium-chart-link" onClick={onShareInvoice}><MessageCircle size={18}/> Enviar fatura pelo WhatsApp</button>}
      {settings.expenses && <button type="button" className="premium-chart-link" onClick={onCharts}><BarChart3 size={17}/> Gráficos e últimos lançamentos</button>}
      {!settings.leftover && <div className="balance-face" aria-label={`Status financeiro: ${faceLabel}`}><span aria-hidden="true">{face}</span><small>{faceLabel}</small></div>}
    </section>
  );
}

const FinanceShare=registerPlugin<{shareImage(options:{base64:string}):Promise<void>}>("FinanceShare");
function InvoiceSharePanel({people,selectedPerson,month,active,archive,currentMonth,blocked,onClose}:{people:string[];selectedPerson:string;month:string;active:Entry[];archive:Record<string,Entry[]>;currentMonth:string;blocked:boolean;onClose:()=>void}){
  const [person,setPerson]=useState(people.includes(selectedPerson)?selectedPerson:people[0]||"");
  const [copyStatus,setCopyStatus]=useState("");
  const [confirmed,setConfirmed]=useState("");
  const [poster,setPoster]=useState<{message:string;blob:Blob;url:string}|null>(null);
  const [posterError,setPosterError]=useState("");
  const [sharing,setSharing]=useState(false);
  let invoice:ReturnType<typeof individualInvoiceMessage<Entry>>|null=null;
  try{if(people.includes(person))invoice=individualInvoiceMessage(active,archive,currentMonth,month,person);}catch{}
  const message=invoice?.message||"";
  const ready=!blocked&&!!invoice&&invoice.rows.length>0&&confirmed===message;
  useEffect(()=>{
   let cancelled=false;let url="";
   setPoster(null);setPosterError("");
   if(!blocked&&invoice?.rows.length)void renderInvoicePoster(person,month,invoice.rows).then(blob=>{
    if(cancelled)return;url=URL.createObjectURL(blob);setPoster({message,blob,url});
   }).catch(e=>{if(!cancelled)setPosterError(e instanceof Error?e.message:"Não foi possível gerar o cartaz.");});
   return()=>{cancelled=true;if(url)URL.revokeObjectURL(url);};
  },[message,blocked]);
  const currentPoster=poster?.message===message?poster:null;
  const saveImage=()=>{if(!ready||!currentPoster)return;const a=document.createElement("a");a.href=currentPoster.url;a.download="fatura-individual.png";document.body.appendChild(a);a.click();a.remove();};
  const shareImage=async()=>{
   if(!ready||!currentPoster||sharing)return;setSharing(true);setCopyStatus("");
   try{
    if(Capacitor.isNativePlatform()){
     const base64=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]||"");reader.onerror=reject;reader.readAsDataURL(currentPoster.blob);});
     await FinanceShare.shareImage({base64});
    }else{
     const file=new File([currentPoster.blob],"fatura-individual.png",{type:"image/png"});
     if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:"Fatura individual"});
     else{saveImage();setCopyStatus("Imagem preparada. Anexe-a à conversa no WhatsApp.");}
    }
   }catch(e){if(!(e instanceof Error&&e.name==="AbortError"))setCopyStatus("Não foi possível compartilhar a imagem. Use a opção de mensagem de texto.");}
   finally{setSharing(false);}
  };
  const copy=async()=>{try{await navigator.clipboard.writeText(message);setCopyStatus("Mensagem copiada.");}catch{setCopyStatus("Não foi possível copiar. Selecione o texto da prévia.");}};
  return <div className="icon-picker-backdrop" role="presentation" onClick={onClose}><section className="icon-picker-modal" role="dialog" aria-modal="true" aria-label="Compartilhar fatura individual" onClick={e=>e.stopPropagation()} style={{maxHeight:"85dvh",overflowY:"auto",width:"min(92vw,480px)"}}>
   <div className="icon-picker-heading"><strong>Enviar fatura individual</strong><button type="button" aria-label="Fechar" onClick={onClose}><X size={18}/></button></div>
   <label className="field-label">PESSOA<EmeraldSelect options={people} value={person} onChange={value=>{setPerson(value);setConfirmed("");setCopyStatus("");}} label="Pessoa da fatura"/></label>
   <p>Fatura de {month} · apenas os lançamentos desta pessoa. O valor é o total registrado, não uma confirmação de saldo em aberto.</p>
   {blocked?<p role="alert">Confira a sincronização e os avisos de auditoria antes de compartilhar.</p>:!invoice?<p role="alert">Não foi possível preparar a fatura.</p>:invoice.rows.length===0?<p>Não há itens nesta fatura.</p>:<>
   {currentPoster?<img src={currentPoster.url} alt="Cartaz da fatura individual selecionada" style={{width:"100%",height:"auto",borderRadius:12}}/>:<p role="status">{posterError||"Preparando cartaz individual..."}</p>}
   <details><summary>Ver mensagem de texto</summary><textarea aria-label="Prévia da mensagem" readOnly value={message} rows={10} style={{width:"100%",boxSizing:"border-box",resize:"vertical",background:"transparent",color:"inherit",border:"1px solid currentColor",borderRadius:8,padding:10,font:"inherit"}}/></details>
   <label className="field-label" style={{display:"flex",flexDirection:"row",alignItems:"center",gap:8}}><input type="checkbox" checked={confirmed===message} onChange={e=>setConfirmed(e.target.checked?message:"")}/> Conferi a pessoa, os itens e o valor.</label>
   <button type="button" className="premium-chart-link" disabled={!ready||!currentPoster||sharing} onClick={()=>void shareImage()}><MessageCircle size={17}/> Compartilhar cartaz · WhatsApp</button>
   {!Capacitor.isNativePlatform()&&<button type="button" className="premium-chart-link" disabled={!ready||!currentPoster} onClick={saveImage}><Download size={17}/> Salvar imagem</button>}
   <button type="button" className="premium-chart-link" disabled={!ready} onClick={()=>{if(ready)window.open(whatsappInvoiceUrl(message),"_blank","noopener,noreferrer");}}><MessageCircle size={17}/> Enviar como texto</button>
   <button type="button" className="premium-chart-link" disabled={!ready} onClick={()=>{if(ready)void copy();}}>Copiar mensagem</button>
   <small>Escolha o contato correto no WhatsApp e confirme o envio. Nenhuma mensagem é enviada automaticamente.</small>
   {copyStatus&&<p role="status">{copyStatus}</p>}</>}
  </section></div>;
}

function Metric({ label, value, visible = true, onToggleVisibility, editable, onClick, tone }: { label: string; value: number; visible?: boolean; onToggleVisibility?: () => void; editable?: boolean; onClick?: () => void; tone?: "danger" | "positive" }) {
  const metricClassName = tone ? `metric metric-tone-${tone}` : "metric";
  const content = <><span>{label.toLocaleUpperCase("pt-BR")}{editable && <small className="metric-edit-hint"> editar</small>}{onToggleVisibility && <button type="button" className="salary-visibility-button" onClick={(event) => { event.stopPropagation(); onToggleVisibility(); }} aria-label={visible ? "Ocultar salário" : "Mostrar salário"} title={visible ? "Ocultar salário" : "Mostrar salário"}>{visible ? <Eye size={15} /> : <EyeOff size={15} />}</button>}</span><strong>{visible ? <AuroraMoney value={value} /> : "R$ •••••"}</strong></>;
  return editable ? <div className={`${metricClassName} metric-editable`} onClick={onClick} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") onClick?.(); }} role="button" tabIndex={0} aria-label={`Editar ${label}`}>{content}</div> : <div className={metricClassName}>{content}</div>;
}

function PalettePicker({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const { h, s, l } = hexToHsl(value);
  const pickGradientColor = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.type === "pointermove" && event.buttons === 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const saturation = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const lightness = Math.min(1, Math.max(0, 1 - (event.clientY - rect.top) / rect.height));
    onChange(hslToHex(h, saturation, lightness));
  };
  return <div className="palette-picker"><div className="palette-picker-label"><span>{label}</span><code>{value.toUpperCase()}</code></div><div className="palette-gradient-square" style={{ backgroundColor: `hsl(${h} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)` }} onPointerDown={pickGradientColor} onPointerMove={pickGradientColor} role="slider" aria-label={`${label}: saturação e luminosidade`} aria-valuetext={value}><span className="palette-picker-marker" style={{ left: `${s * 100}%`, top: `${(1 - l) * 100}%` }} /></div><input className="palette-hue-slider" type="range" min="0" max="360" value={h} onChange={(event) => onChange(hslToHex(Number(event.target.value), s || 1, l))} aria-label={`${label}: matiz`} /><label className="palette-color-input"><span>Escolher cor</span><input type="color" value={value} onChange={(event) => onChange(event.target.value)} aria-label={label} /></label></div>;
}
function Register({ panelMonth, month, form, setForm, onSubmit, people, origins, expenses,invoiceModeEnabled,onInvoiceModeChange }: { panelMonth:string; invoiceModeEnabled:boolean;onInvoiceModeChange:(enabled:boolean)=>void;month: string; people: string[]; origins: string[]; expenses: string[]; form: ExpenseForm; setForm: React.Dispatch<React.SetStateAction<ExpenseForm>>; onSubmit: (event: FormEvent,shownMonth:string) => void }) {
  const choose = (field: "person" | "origin" | "expense", value: string) => setForm(current=>{
    const next={...current,[field]:value};
    if(field!=="person" && current[field]!==value) next.invoiceMonth=undefined;
    if(invoiceModeEnabled && isCardOrigin(next.origin) && isInvoiceExpense(next.expense) && !next.invoiceMonth)
      next.invoiceMonth=formDestination(true,next,month,panelMonth,new Date());
    return next;
  });
  const hasWeslyFatura = isWeslyFaturaEntry(form.person, form.origin, form.expense);
  const dateValid = validPurchaseDate(form.purchaseDate);
  const separateInvoice=invoiceModeEnabled&&isCardOrigin(form.origin)&&isInvoiceExpense(form.expense);
  const now=new Date();
  const destination=formDestination(invoiceModeEnabled,form,month,panelMonth,now);
  return (
    <section className="register-view">
      <div className="section-title"><h1>Adicionar despesa</h1></div>
      <form className="register-card" onSubmit={event=>onSubmit(event,destination)}>
        <label className="field-label fh-value">{isCardOrigin(form.origin) && isInvoiceExpense(form.expense) && schedule(form).mode==="parts" ? "Valor da parcela" : "Valor da despesa"}<input className="sheet-input" inputMode="decimal" placeholder="R$ 0,00" value={form.value} onChange={(event) => setForm((current) => ({ ...current, value: event.target.value }))} /></label>
        <div className="expense-section">
          <h2>Dados da compra</h2>
          <Field label="Pessoa"><Select value={form.person} placeholder="Selecionar" label="Pessoa" options={people} onChange={(value) => choose("person", value)} /></Field>
          <Field label="Origem"><Select value={form.origin} placeholder="Selecionar" label="Origem" options={origins} onChange={(value) => choose("origin", value)} /></Field>
          <Field label="Despesa"><Select value={form.expense} placeholder="Selecionar" label="Despesa" options={expenses} onChange={(value) => choose("expense", value)} /></Field>
          <PurchaseFields section="details" row={form} onChange={patch => setForm(current => ({ ...current, ...patch }))} />
        </div>
        <div className="expense-section billing-section">
          <h2>Pagamento</h2>
          <label className="billing-toggle">Usar mês da fatura nesta conta<input type="checkbox" checked={invoiceModeEnabled} onChange={e=>onInvoiceModeChange(e.target.checked)}/></label>
        {separateInvoice && <Field label="Mês da fatura"><Select value={destination} placeholder="Selecionar mês" label="Mês da fatura" options={invoiceMonthOptions(now,month,destination)} onChange={value=>setForm(f=>({...f,invoiceMonth:value}))}/></Field>}
        {!separateInvoice && hasWeslyFatura && <Field label="Data da compra"><input className="sheet-input" type="date" required value={form.purchaseDate} onChange={(event) => setForm((current) => ({ ...current, purchaseDate: event.target.value }))} /></Field>}
        {!separateInvoice && hasWeslyFatura && <p className="card-cycle-note">{dateValid ? <>Esta compra entra na fatura de <strong>{month}</strong> (sem transferência automática).</> : "Informe uma data de compra válida."}</p>}
          <PurchaseFields section="payment" row={form} onChange={patch => setForm(current => ({ ...current, ...patch }))} />
        </div>
        <button className="register-button" type="submit">Registrar despesa</button>
      </form>
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="field-label">{label}{children}</label>; }
function Select({ value, placeholder, label, options, onChange }: { value: string; placeholder: string; label?: string; options: string[]; onChange: (value: string) => void }) { return <div className="select-wrap"><EmeraldSelect className="sheet-input" value={value} onChange={onChange} options={options} placeholder={placeholder} label={label ?? placeholder} /><ChevronDown size={15} /></div>; }
function QuickChoices({ options, value, onChoose }: { options: string[]; value: string; onChoose: (value: string) => void }) { return options.length > 0 ? <div className="quick-choices" aria-label="Itens usados recentemente">{options.slice(0, 8).map((option) => <button type="button" className={option === value ? "selected" : ""} key={option} onClick={() => onChoose(option)}>{option}</button>)}</div> : <small className="quick-choices-empty">Adicione itens em Categorias</small>; }

function HistoryView({ invoiceModeEnabled,entries, allEntries, invoiceMonth, generalInvoiceEntries, search, setSearch, month, archivedMonths, archivedData, summaries, person, onEdit, onDelete, onMonthChange }: { invoiceModeEnabled:boolean;entries: Entry[]; allEntries: Entry[]; invoiceMonth: string; generalInvoiceEntries: InvoiceEntry[]; search: string; setSearch: (value: string) => void; month: string; archivedMonths: string[]; archivedData: Record<string, Entry[]>; summaries: Record<string, MonthlySummary>; person: string; onEdit: (month: string, entry: Entry, requestedMonth?: string) => boolean; onDelete: (month: string, id: number) => void; onMonthChange: (month: string) => void }) {
  const [historyTab,setHistoryTab]=useState("Lançamentos");const [historyPage,setHistoryPage]=useState(0);
  const [exportMonth, setExportMonth] = useState(month);
  const [exportMessage, setExportMessage] = useState("");
  const [invoicePersonFilter, setInvoicePersonFilter] = useState("");
  const [editing, setEditing] = useState<{ month: string; entry: Entry } | null>(null);
  const [draft, setDraft] = useState<Entry | null>(null);
  const [valueDraft, setValueDraft] = useState("");
  const [editError, setEditError] = useState("");
  const [editMonth,setEditMonth]=useState("");
  const [amountPadOpen, setAmountPadOpen] = useState(false);
  const nativeEntryEditor = Capacitor.isNativePlatform();
  const editBackdropRef = useRef<HTMLDivElement>(null);
  const editFieldsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Android already handles native window insets. Do not apply a second viewport resize.
    if (nativeEntryEditor || !editing || !editBackdropRef.current || !editFieldsRef.current) return;
    return bindEditViewport(editBackdropRef.current, editFieldsRef.current);
  }, [editing, nativeEntryEditor]);
  const startEdit = (archiveMonth: string, entry: HistoryRowEntry) => {
    if(entry.value<0){window.alert("Este estorno é um crédito. Não é possível editá-lo como despesa.");return;}
    const editableEntry = { ...entry };
    delete editableEntry.sourceMonth;
    setAmountPadOpen(false);
    setEditing({ month: archiveMonth, entry: editableEntry });
    setEditMonth(archiveMonth);
    setDraft(editableEntry);
    setValueDraft(entry.value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    setEditError("");
  };
  const closeEdit = () => { setAmountPadOpen(false); setEditing(null); setDraft(null); setValueDraft(""); setEditError(""); };
  const openAmountPad = () => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); setAmountPadOpen(true); };
  const saveEdit = () => {
    const value = parseAmount(valueDraft);
    if (editing && draft && draft.person.trim() && draft.origin.trim() && draft.expense.trim() && Number.isFinite(value) && value > 0) {
      const problem=scheduleError(draft);
      if(problem){setEditError(problem);return;}
      const updated = { ...draft, value, person: draft.person.trim(), origin: draft.origin.trim(), expense: draft.expense.trim() };
      delete updated.purchaseType;
      delete updated.purchaseName;
      delete updated.partNumber;
      delete updated.partCount;
      delete updated.repeatMode;
      Object.assign(updated, purchaseInfo(draft));
      if (isWeslyFaturaEntry(updated.person, updated.origin, updated.expense) && updated.purchaseDate && !validPurchaseDate(updated.purchaseDate)) {
        setEditError("Informe uma data de compra válida.");
        return;
      }
      const invalid=originValidation(updated.origin,updated.expense);if(invalid){setEditError(invalid);onEdit(editing.month,updated,editMonth);return;}
      if (!updated.purchaseDate) delete updated.purchaseDate;
      if(!isValidMonth(editMonth)){setEditError("Escolha um mês válido.");return;}
      if (onEdit(editing.month, updated, editMonth)) closeEdit();
      else setEditError("Alteração não salva. Confira a sincronização e tente novamente.");
    }
  };
  const rows = (items: HistoryRowEntry[], rowMonth: string, readOnly = false, onPersonClick?: (name: string) => void) => items.map((entry, index) => {
    const sourceMonth = entry.sourceMonth || rowMonth;
    const personCell = onPersonClick ? <button type="button" className="invoice-person-filter-button" aria-pressed={normalizedLabel(invoicePersonFilter) === normalizedLabel(entry.person)} aria-label={`Filtrar fatura por ${entry.person}`} onClick={() => onPersonClick(entry.person)}>{entry.person}</button> : entry.person;
    return <div className="table-row history-row" key={`${rowMonth}-${entry.id}-${index}`}><span>{personCell}</span><span>{entry.origin}</span><span className="history-expense-cell">{isCardRow(entry)&&entry.purchaseName?<><span className="fh-title">{schedule(entry).base}</span><small className="fh-detail">{[entry.purchaseType,schedule(entry).mode==="parts"?"Parcela "+schedule(entry).part+"/"+schedule(entry).count:schedule(entry).mode==="monthly"?"Assinatura mensal":"Compra única"].filter(Boolean).join(" · ")}</small></>:entry.expense}{invoiceModeEnabled && isCardOrigin(entry.origin)&&isInvoiceExpense(entry.expense) ? <small>Fatura: {sourceMonth}</small> : entry.purchaseDate ? <small>Compra em {formatPurchaseDate(entry.purchaseDate)}</small> : isWeslyFaturaEntry(entry.person,entry.origin,entry.expense) ? <small>Sem data · mês registrado: {sourceMonth}</small> : null}</span><strong>{brl.format(entry.value)}</strong><div className="row-actions">{!readOnly && <><button type="button" onClick={() => startEdit(sourceMonth, entry)} aria-label="Editar lançamento"><Pencil size={14} /></button><button type="button" onClick={() => onDelete(sourceMonth, entry.id)} aria-label="Apagar lançamento"><Trash2 size={14} /></button></>}</div></div>;
  });
  const isWeslySelected = normalizedLabel(person) === "WESLY";
  const query = search.trim().toLocaleLowerCase("pt-BR");
  const visibleGeneralInvoiceEntries = isWeslySelected ? generalInvoiceEntries.filter((entry) => {
    const matchesPerson = !invoicePersonFilter || normalizedLabel(entry.person) === normalizedLabel(invoicePersonFilter);
    const matchesQuery = !query || `${entry.person} ${entry.origin} ${entry.expense} ${purchaseLabel(entry)}`.toLocaleLowerCase("pt-BR").includes(query);
    return matchesPerson && matchesQuery;
  }) : [];
  const visibleMonthEntries = isWeslySelected
    ? entries.filter((entry) => !isWeslyFaturaEntry(entry.person, entry.origin, entry.expense))
    : entries;
  // Older states can have the month recorded in only one of these
  // structures. Show the union so a saved month is never hidden by a
  // partial archive, while preserving the current month first.
  const monthOptions = Array.from(new Set([
    month,
    invoiceMonth,
    ...archivedMonths,
    ...Object.keys(archivedData),
    ...Object.keys(summaries),
  ].filter(Boolean)));
  useEffect(() => {
    if (!monthOptions.includes(exportMonth)) setExportMonth(month);
  }, [month, exportMonth, monthOptions.join("|")]);
  useEffect(() => {
    setInvoicePersonFilter("");
  }, [person, invoiceMonth, month]);
  const activeHistoryCount=historyTab==="Faturas"?visibleGeneralInvoiceEntries.length:visibleMonthEntries.length;const hp=Math.min(historyPage,Math.max(0,Math.ceil(activeHistoryCount/4)-1));
  const exportEntries = netEntries(recordedEntriesForMonth(allEntries, archivedData, month, exportMonth)).filter((entry) => entry.person === person);
  const exportSpreadsheet = () => {
    const csvRows = [["MÊS", exportMonth], [], ["PESSOA", "ORIGEM", "DESPESA", "TIPO DE COMPRA", "NOME DA COMPRA", "DATA DA COMPRA", "VALOR"], ...exportEntries.map((entry) => [csvName(entry.person), csvName(entry.origin), csvName(entry.expense), csvName(purchaseInfo(entry).purchaseType || ""), csvName(purchaseInfo(entry).purchaseName || ""), entry.purchaseDate ? formatPurchaseDate(entry.purchaseDate) : "", entry.value.toFixed(2).replace(".", ",")]), [], ["TOTAL", "", "", "", "", "", exportEntries .reduce((sum, entry) => sumMoney([sum, entry.value]), 0).toFixed(2).replace(".", ",")]];
    const csv = "\ufeff" + csvRows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `historico-${exportMonth.toLocaleLowerCase().replaceAll(" ", "-")}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setExportMessage(`${exportMonth} exportado com ${exportEntries.length} lançamento(s).`);
    window.setTimeout(() => setExportMessage(""), 2800);
  };
  return (
    <section className="history-view">
      <div className="section-title"><span>HISTÓRICO</span><h1>Lançamentos registrados</h1><p>Registros de {month} para {person}. Todos os lançamentos pertencem ao mês em que foram registrados.</p></div>
      <div className="history-month-picker"><label className="field-label">VISUALIZAR MÊS<EmeraldSelect className="export-month-select" value={month} onChange={onMonthChange} options={monthOptions} label="Abrir outro mês" /></label></div>
      <div className="premium-segments">{["Lançamentos",...(isWeslySelected?["Faturas"]:[]),"Exportar"].map(n=><button type="button" key={n} aria-pressed={historyTab===n} onClick={()=>{setHistoryTab(n);setHistoryPage(0)}}>{n}</button>)}</div>
      {isWeslySelected && historyTab==="Faturas" && (
        <div className="card-invoice-panel">
          <div className="card-invoice-heading"><div><span>VALOR TOTAL DA FATURA</span><strong>TODOS OS PERFIS · {invoiceMonth}</strong></div><small>Total geral: {brl.format(generalInvoiceEntries .reduce((sum, entry) => sumMoney([sum, entry.value]), 0))}</small></div>
          <div className="invoice-person-filter-status" role="status"><span>{invoicePersonFilter ? <>Filtrando por <strong>{invoicePersonFilter}</strong>; o total acima continua incluindo todos os perfis.</> : "Este total soma as faturas de todos os perfis exclusivamente no mês exibido."}</span>{invoicePersonFilter && <button type="button" onClick={() => setInvoicePersonFilter("")}>Mostrar todos</button>}</div>
          <div className="history-table">
            <div className="table-head"><span>PESSOA</span><span>ORIGEM</span><span>DESPESA</span><span>VALOR</span><span>AÇÃO</span></div>
            {rows(visibleGeneralInvoiceEntries.slice(hp*4,hp*4+4), invoiceMonth, false, (name) => setInvoicePersonFilter((current) => normalizedLabel(current) === normalizedLabel(name) ? "" : name))}
            {visibleGeneralInvoiceEntries.length === 0 && <div className="no-results">Nenhuma FATURA encontrada para os perfis neste período.</div>}
          </div>
        </div>
      )}
      {historyTab==="Exportar" && <div className="export-panel"><div><span>EXPORTAR PLANILHA</span><strong>Escolha o mês desejado</strong></div><div className="export-controls"><EmeraldSelect className="export-month-select" value={exportMonth} onChange={setExportMonth} options={monthOptions} label="Mês para exportar" /><button type="button" className="export-button" onClick={exportSpreadsheet}><Download size={16} /> Exportar</button></div></div>}
      {exportMessage && <div className="export-message" role="status">{exportMessage}</div>}
      <div className="history-toolbar"><div className="sheet-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Pesquisar pessoa, origem, despesa ou compra" />{search && <button type="button" onClick={(event) => { event.preventDefault(); setSearch(""); }} aria-label="Limpar pesquisa"><X size={15} /></button>}</div></div>
      {historyTab==="Lançamentos" && <div className="history-table"><div className="table-head"><span>PESSOA</span><span>ORIGEM</span><span>DESPESA</span><span>VALOR</span><span>AÇÃO</span></div>{rows(visibleMonthEntries.slice(hp*4,hp*4+4), month)}{visibleMonthEntries.length === 0 && <div className="no-results">Nenhum registro registrado em {month}.</div>}</div>}{historyTab!=="Exportar" && <PremiumPager page={hp} count={activeHistoryCount} size={4} onChange={setHistoryPage}/>}
      {editing && draft && <div ref={editBackdropRef} className="edit-entry-backdrop" role="presentation" onClick={amountPadOpen ? () => setAmountPadOpen(false) : closeEdit}>
        <div className="edit-entry-modal" role="dialog" aria-modal="true" aria-labelledby="edit-entry-title" onClick={(event) => event.stopPropagation()}>
          <header className="edit-entry-header"><span className="modal-kicker">{amountPadOpen ? "EDITAR VALOR" : "EDITAR LANÇAMENTO"}</span><h2 id="edit-entry-title">{editing.month}</h2></header>
          {nativeEntryEditor && amountPadOpen ? <EntryAmountPad initialValue={parseAmount(valueDraft)} onCancel={() => setAmountPadOpen(false)} onConfirm={(value) => { setValueDraft(value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })); setEditError(""); setAmountPadOpen(false); }} /> : <>
          <div ref={editFieldsRef} className="edit-entry-fields">
            {nativeEntryEditor && <div className="edit-entry-value-wrap"><span className="field-label">VALOR</span><button type="button" className="edit-entry-value-button" onClick={openAmountPad} aria-label={`Editar valor: R$ ${valueDraft}`}><strong>R$ {valueDraft}</strong><Pencil size={18} aria-hidden="true" /></button></div>}
            <label className="field-label">MÊS DO LANÇAMENTO<select disabled={draft.id<0} value={editMonth} onChange={e=>setEditMonth(e.target.value)}>{Array.from(new Set([editing.month,previousMonth(editing.month),nextMonth(editing.month),...monthOptions])).map(m=><option key={m} value={m}>{m}</option>)}</select><small>Confira o mês correto antes de salvar. Nenhum valor será apagado.</small></label>
            <input value={draft.person} onChange={(event) => { setDraft({ ...draft, person: event.target.value }); setEditError(""); }} aria-label="Pessoa" />
            <input value={draft.origin} onChange={(event) => { setDraft({ ...draft, origin: event.target.value }); setEditError(""); }} aria-label="Origem" />
            <input value={draft.expense} onChange={(event) => { setDraft({ ...draft, expense: event.target.value }); setEditError(""); }} aria-label="Despesa" />
            <PurchaseFields row={draft} onChange={patch => setDraft({ ...draft, ...patch })} />
            {draft.id<0 && <small>As alterações valem para esta fatura e as próximas. Os meses anteriores ficam iguais.</small>}
            {!(invoiceModeEnabled&&isCardOrigin(draft.origin)&&isInvoiceExpense(draft.expense))&&(draft.purchaseDate || isWeslyFaturaEntry(draft.person, draft.origin, draft.expense)) && <><input type="date" value={draft.purchaseDate || ""} onChange={(event) => { setDraft({ ...draft, purchaseDate: event.target.value }); setEditError(""); }} aria-label="Data da compra" />{isWeslyFaturaEntry(draft.person, draft.origin, draft.expense) && validPurchaseDate(draft.purchaseDate || "") && <small className="card-cycle-note">Esta compra permanece no mês escolhido: {editMonth}.</small>}</>}
            {editError && <p role="alert">{editError}</p>}
            {!nativeEntryEditor && <label className="field-label">VALOR<input inputMode="decimal" value={valueDraft} onChange={(event) => setValueDraft(event.target.value)} onBlur={() => { const parsed = parseAmount(valueDraft); if (Number.isFinite(parsed)) setValueDraft(parsed.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })); }} aria-label="Valor" /></label>}
          </div>
          <div className="month-modal-actions edit-entry-actions"><button type="button" className="modal-cancel" onClick={closeEdit}>Cancelar</button><button type="button" className="modal-confirm" onClick={saveEdit}>Salvar</button></div>
          </>}
        </div>
      </div>}
    </section>
  );
}

function CategoriesView({ people, origins, expenses, hiddenExpenses, onRename, onAdd, onRemove }: { people: string[]; origins: string[]; expenses: string[]; hiddenExpenses: string[]; onRename: (kind: "people" | "origins" | "expenses", index: number, name: string) => void; onAdd: (kind: "people" | "origins" | "expenses", name: string) => void; onRemove: (kind: "people" | "origins" | "expenses", index: number) => void }) {
const [kind,setKind]=useState<"people"|"origins"|"expenses">("people");
return <section className="categories-view"><div className="section-title"><h1>Categorias</h1></div><div className="premium-segments">{[["people","Pessoas"],["origins","Origens"],["expenses","Despesas"]].map(([k,n])=><button key={k} type="button" aria-pressed={kind===k} onClick={()=>setKind(k as typeof kind)}>{n}</button>)}</div><Category key={kind} title={kind==="people"?"PESSOAS":kind==="origins"?"ORIGENS":"DESPESAS"} kind={kind} items={kind==="people"?people:kind==="origins"?origins:expenses} hiddenItems={kind==="expenses"?hiddenExpenses:[]} onRename={onRename} onAdd={onAdd} onRemove={onRemove}/></section>;
}

function ExpenseListView({ month, salary, entries, invoiceCycles, currentInvoiceMonth, selectedPerson, expenses, paidExpenses, onTogglePaid, onToggleInvoicePaid }: { month: string; salary: number; entries: Entry[]; invoiceCycles: InvoiceCycleGroup[]; currentInvoiceMonth: string; selectedPerson: string; expenses: string[]; paidExpenses: Record<string, boolean>; onTogglePaid: (expense: string) => void; onToggleInvoicePaid: (invoiceMonth: string) => void }) {
  const [paidTab,setPaidTab]=useState(false);const [listPage,setListPage]=useState(0);
  const displayedExpenses = displayedExpenseCategories(expenses).filter((expense) => !isInvoiceExpense(expense));
  const paidTotal = calculatePaidExpenseTotal(month, expenses, entries, invoiceCycles, selectedPerson, paidExpenses, currentInvoiceMonth);
  const remainingSalary = sumMoney([salary, -paidTotal]);
  const filteredExpenses=displayedExpenses.filter(e=>isPaidExpense(paidExpenses,month,e)===paidTab);const filteredInvoices=invoiceCycles.filter(i=>(getInvoicePaidStatus(paidExpenses,i.month)===true)===paidTab);const count=filteredExpenses.length+filteredInvoices.length;const lp=Math.min(listPage,Math.max(0,Math.ceil(count/5)-1));
  return (
    <section className="categories-view">
      <div className="section-title"><h1>Controle de despesas</h1></div>
      <div className="list-salary-summary">
        <span>SALÁRIO PARA ORGANIZAÇÃO</span>
        <strong>{brl.format(remainingSalary)}</strong>
      </div>
      <div className="premium-segments">{[false,true].map(v=><button type="button" key={String(v)} aria-pressed={paidTab===v} onClick={()=>{setPaidTab(v);setListPage(0)}}>{v?"Pagas":"Pendentes"}</button>)}</div><div className="paid-expenses-list">
        {filteredExpenses.slice(lp*5,lp*5+5).map((expense) => {
          const paid = isPaidExpense(paidExpenses, month, expense);
          const expenseTotal = getExpenseValueForCategory(expense, entries, [], selectedPerson);
          return (
            <label className={`paid-expense-row ${paid ? "is-paid" : ""}`} key={expense}>
              <input type="checkbox" checked={paid} onChange={() => onTogglePaid(expense)} aria-label={`${paid ? "Desmarcar" : "Marcar"} ${expense} como já pago em ${month}`} />
              <span className="paid-expense-action">{paid ? "Pago" : "Pendente"}</span>
              <span className="paid-expense-name">{expense}</span>
              <strong>{brl.format(expenseTotal)}</strong>
            </label>
          );
        })}
        {filteredInvoices.slice(Math.max(0,lp*5-filteredExpenses.length),Math.max(0,lp*5+5-filteredExpenses.length)).map((invoice) => {
          const paid = getInvoicePaidStatus(paidExpenses, invoice.month) === true;
          const invoiceTotal = invoice.entries .reduce((sum, entry) => sumMoney([sum, entry.value]), 0);
          return (
            <label className={`paid-expense-row ${paid ? "is-paid" : ""}`} key={`invoice-${invoice.month}`}>
              <input type="checkbox" checked={paid} onChange={() => onToggleInvoicePaid(invoice.month)} aria-label={`${paid ? "Desmarcar" : "Marcar"} fatura de ${invoice.month} como já paga`} />
              <span className="paid-expense-action">{paid ? "Pago" : "Pendente"}</span>
              <span className="paid-expense-name">FATURA · {invoice.month}</span>
              <strong>{brl.format(invoiceTotal)}</strong>
            </label>
          );
        })}
      </div><PremiumPager page={lp} count={count} size={5} onChange={setListPage}/>
    </section>
  );
}
function PremiumPager({page,count,size,onChange}:{page:number;count:number;size:number;onChange:(p:number)=>void}){const pages=Math.max(1,Math.ceil(count/size));return pages>1?<div className="premium-pager"><button type="button" disabled={page===0} onClick={()=>onChange(page-1)}>‹ Anterior</button><span>{page+1} / {pages}</span><button type="button" disabled={page>=pages-1} onClick={()=>onChange(page+1)}>Próximo ›</button></div>:null;}
function Category({ title, kind, items, hiddenItems = [], onRename, onAdd, onRemove }: { title: string; kind: "people" | "origins" | "expenses"; items: string[]; hiddenItems?: string[]; onRename: (kind: "people" | "origins" | "expenses", index: number, name: string) => void; onAdd: (kind: "people" | "origins" | "expenses", name: string) => void; onRemove: (kind: "people" | "origins" | "expenses", index: number) => void }) {
  const [newName, setNewName] = useState("");
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [page,setPage]=useState(0);const visible=items.map((item,index)=>({item,index})).filter(({item})=>!hiddenItems.includes(item));const p=Math.min(page,Math.max(0,Math.ceil(visible.length/5)-1));
  const finishRename = (index: number) => {
    const draft = drafts[index];
    if (draft === undefined) return;
    const name = draft.trim();
    if (name && name !== items[index]) onRename(kind, index, name);
    setDrafts((current) => { const next = { ...current }; delete next[index]; return next; });
  };
  return <div className="category-card"><h2>{title}</h2>{visible.slice(p*5,p*5+5).map(({item,index}) => <div className="category-edit-row" key={`${kind}-${index}`}><input value={drafts[index] ?? item} onChange={(event) => setDrafts((current) => ({ ...current, [index]: event.target.value }))} onBlur={() => finishRename(index)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }} aria-label={`Editar ${title.toLocaleLowerCase()} ${index + 1}`} /><button type="button" onClick={() => onRemove(kind, index)} aria-label={`Excluir ${item}`}>×</button></div>)}<PremiumPager page={p} count={visible.length} size={5} onChange={setPage}/><form className="category-add" onSubmit={(event) => { event.preventDefault(); onAdd(kind, newName); setNewName(""); }}><input value={newName} onChange={(event) => setNewName((event.target as HTMLInputElement).value)} placeholder="Adicionar novo" /><button type="submit">Adicionar</button></form></div>;
}
