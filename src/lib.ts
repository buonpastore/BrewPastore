import { createClient } from "@supabase/supabase-js";
import type { ClipboardEvent as ReactClipboardEvent } from "react";

// URL e chiave "publishable" sono pubblici per design: la sicurezza è nelle policy del database (RLS).
// In sviluppo locale si possono sovrascrivere con VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in .env.local.
const PROD_URL = "https://yfinekpfymzpfhrlfpkz.supabase.co";
const PROD_KEY = "sb_publishable_7sKoSMI-AYzOWKgDx6nz4w_ko447jxG";
const env = import.meta.env;
const rawUrl = (env.DEV && (env.VITE_SUPABASE_URL as string | undefined)?.trim()) || PROD_URL;
const url = rawUrl.replace(/\/(rest|auth)\/v1\/?$/, "").replace(/\/+$/, "");
const key = (env.DEV && (env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()) || PROD_KEY;
export const configured = Boolean(url && key);
export const supabase = createClient(url ?? "http://localhost", key ?? "missing");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;

export interface Profile {
  id: string;
  display_name: string;
  role: "admin" | "viewer";
  avatar_path?: string | null;
}

export const STATUS_LABELS: Record<string, string> = {
  pianificato: "Da cuocere",
  cotta: "Cotta",
  fermentazione: "Fermentata",
  imbottigliato: "Imbottigliata",
  degustato: "Degustata",
  esaurito: "Esaurita",
};
/** Stati che si scelgono nel batch (il ciclo finisce quando la birra è esaurita). */
export const STATUS_STEPS = ["cotta", "fermentazione", "imbottigliato", "degustato", "esaurito"];
/** Nomi vecchi (prima di 0020): «maturazione» = fermentata, «finito» = degustata. */
export const normStatus = (s?: string | null) => (s === "maturazione" ? "fermentazione" : s === "finito" ? "degustato" : s ?? "");
/** Cosa sta succedendo adesso: finito un passaggio, è in corso il successivo (cotta → in fermentazione, ecc.). */
export const STATUS_NOW: Record<string, string> = {
  pianificato: "Da cuocere",
  cotta: "In fermentazione",
  fermentazione: "In imbottigliamento",
  imbottigliato: "In degustazione",
  degustato: "Degustata",
  esaurito: "Esaurita",
};
/** Etichetta mostrata nelle liste: lo stato in corso. */
export const statusLabel = (s?: string | null) => STATUS_NOW[normStatus(s)] ?? s ?? "";
/** Il passaggio fatto (Cotta, Fermentata, …): per i pulsanti e il diario. */
export const stepLabel = (s?: string | null) => STATUS_LABELS[normStatus(s)] ?? s ?? "";
/** I cinque colori dell'app, in ordine: giallo, ciano, magenta, viola, verde luppolo (poi si ricomincia). */
export const ACCENTS = ["var(--gold)", "var(--teal)", "var(--magenta)", "var(--violet)", "var(--hop)"];
export const accentAt = (i: number) => ACCENTS[((i % ACCENTS.length) + ACCENTS.length) % ACCENTS.length];
/** Colore fisso di ogni birra: la posizione della ricetta in ordine alfabetico (come in Produzione → Ricette). */
export async function loadRecipeColors(): Promise<Record<string, string>> {
  const { data } = await supabase.from("recipes").select("id").order("name");
  return Object.fromEntries((data ?? []).map((r, i) => [r.id, accentAt(i)]));
}

/** Ciclo chiuso: birra esaurita. */
export const isEnded = (s?: string | null) => s === "esaurito";

export const MATERIAL_CATEGORIES = [
  "malto", "luppolo", "lievito", "sali_acqua", "additivo",
  "bottiglie", "tappi", "etichette", "detergenti", "altro",
];
export const UNITS = ["kg", "g", "l", "ml", "pz"];

export const TABLE_LABELS: Record<string, string> = {
  recipes: "Ricetta",
  recipe_ingredients: "Ingrediente ricetta",
  batches: "Batch",
  water_adjustments: "Correzione acqua",
  batch_ingredients: "Ingrediente batch",
  batch_events: "Diario batch",
  batch_costs: "Costo batch",
  materials: "Materia prima",
  purchases: "Acquisto",
  purchase_items: "Riga acquisto",
  documents: "Documento",
  expenses: "Spesa",
  expense_shares: "Quota spesa",
  settlements: "Rimborso",
  tastings: "Degustazione",
  equipment_projects: "Progetto impianto",
  equipment_quotes: "Preventivo",
  equipment_quote_items: "Riga preventivo",
};

const eurFmt = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
export const eur = (n: number | null | undefined) => (n == null || isNaN(Number(n)) ? "—" : eurFmt.format(Number(n)));
export const num = (n: number | null | undefined, d = 2) =>
  n == null ? "—" : Number(n).toLocaleString("it-IT", { maximumFractionDigits: d });
export const sg = (n: number | null | undefined) => (n == null ? "—" : Number(n).toFixed(3));
export const date = (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString("it-IT") : "—");
export const dateTime = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" }) : "—";

export function errMsg(e: unknown): string {
  if (!e) return "Errore sconosciuto";
  if (typeof e === "string") return e;
  if (typeof e === "object" && "message" in e) {
    const m = String((e as { message: unknown }).message);
    if (/batches_status_check/.test(m)) return "Per i nuovi stati del batch esegui prima 0020_stati_batch.sql su Supabase";
    if (/depleted_date/.test(m)) return "Per la data in cui la birra è esaurita esegui 0027_data_esaurita.sql nello SQL Editor di Supabase";
    return m;
  }
  return String(e);
}

/** Carica un file nel bucket "documents" e restituisce il path. */
export async function uploadFile(folder: string, file: File): Promise<string> {
  const safe = file.name.normalize("NFKD").replace(/[^\w.-]+/g, "_");
  const path = `${folder}/${Date.now()}_${safe}`;
  const { error } = await supabase.storage.from("documents").upload(path, file, { contentType: file.type || undefined });
  if (error) throw error;
  return path;
}

/** Apre un file dentro l'app (visore a tutto schermo), non in una pagina nuova del browser. */
export async function openFile(path: string) {
  const { data, error } = await supabase.storage.from("documents").createSignedUrl(path, 600);
  if (error) throw error;
  window.dispatchEvent(new CustomEvent("pastorizia:view-file", { detail: { url: data.signedUrl, name: path.split("/").pop() ?? "" } }));
}

export interface ParsedItem {
  code?: string | null;
  description: string;
  material_name: string;
  category: string;
  quantity: number;
  unit: string;
  total_price: number;
}
export interface ParsedDocument {
  supplier: string | null;
  date: string | null;
  invoice_number: string | null;
  currency: string;
  shipping_cost: number;
  total_amount: number | null;
  notes: string | null;
  items: ParsedItem[];
}

export interface ParsedRecipe {
  name: string | null;
  style: string | null;
  description?: string | null;
  batch_size_l: number | null;
  boil_time_min: number | null;
  mash_temp_c: number | null;
  mash_time_min: number | null;
  target_og: number | null;
  target_fg: number | null;
  target_ibu: number | null;
  target_ebc: number | null;
  target_pre_sparge_gravity?: number | null;
  target_pre_boil_gravity?: number | null;
  efficiency_pct: number | null;
  mash_water_l?: number | null;
  sparge_water_l?: number | null;
  procedure: string | null;
  notes: string | null;
  ingredients: { name: string; category: string; quantity: number; unit: string; step: string | null }[];
}

/** Chiede alla Edge Function di leggere il documento con l'AI. */
export async function parseDocument(storagePath: string | string[]): Promise<ParsedDocument> {
  return invokeParser(storagePath, "purchase") as Promise<ParsedDocument>;
}
export async function parseRecipe(storagePath: string | string[]): Promise<ParsedRecipe> {
  return invokeParser(storagePath, "recipe") as Promise<ParsedRecipe>;
}

export interface ParsedQuote {
  supplier: string | null;
  date: string | null;
  valid_until: string | null;
  prices_include_vat: boolean;
  shipping_cost: number;
  notes: string | null;
  items: { code: string | null; description: string; category: string | null; quantity: number; unit_price: number; discount_pct: number; vat_pct: number }[];
}
export async function parseQuote(storagePath: string | string[]): Promise<ParsedQuote> {
  return invokeParser(storagePath, "quote") as Promise<ParsedQuote>;
}

async function invokeParser(storagePath: string | string[], mode: string): Promise<unknown> {
  const paths = Array.isArray(storagePath) ? storagePath : [storagePath];
  const { data, error } = await supabase.functions.invoke("parse-document", { body: { storage_paths: paths, mode } });
  if (error) {
    const NOT_ACTIVE = "La lettura con l'AI non è ancora attiva: va installata la funzione «parse-document» su Supabase (vedi README, passo 2).";
    if ((error as { name?: string }).name === "FunctionsFetchError") throw new Error(NOT_ACTIVE);
    // prova a leggere il messaggio d'errore restituito dalla funzione
    const ctx = (error as { context?: Response }).context;
    if (ctx?.status === 404) throw new Error(NOT_ACTIVE);
    if (ctx && typeof ctx.json === "function") {
      const body = await ctx.json().catch(() => null);
      if (body?.error) throw new Error(body.error);
    }
    throw error;
  }
  return data.result;
}

/** Zucchero di priming suggerito (stima). T in °C, volume in litri. */
export const PRIMING_FACTORS: Record<string, number> = {
  // grammi per litro per 1 volume di CO2
  saccarosio: 3.94,
  destrosio: 4.3,
  miele: 4.8,
  dme: 5.6,
};
export function residualCo2(tempC: number) {
  const f = tempC * 9 / 5 + 32;
  return 3.0378 - 0.050062 * f + 0.00026555 * f * f;
}
export function primingGrams(volumeL: number, targetVol: number, tempC: number, sugar: string) {
  const factor = PRIMING_FACTORS[sugar] ?? PRIMING_FACTORS.saccarosio;
  const needed = Math.max(0, targetVol - residualCo2(tempC));
  return needed * factor * volumeL;
}

export function baseUnitFor(unit: string): "kg" | "l" | "pz" {
  const u = unit.toLowerCase();
  if (["l", "ml", "cl"].includes(u)) return "l";
  if (u === "pz") return "pz";
  return "kg";
}

/** Trova una materia prima per nome (case-insensitive) o la crea. Restituisce l'id. */
export async function findOrCreateMaterial(name: string, category: string, unit: string): Promise<string> {
  const clean = name.trim();
  const { data: found } = await supabase.from("materials").select("id").ilike("name", clean).limit(1);
  if (found?.length) return found[0].id;
  // stesso prodotto scritto in modo diverso (es. «Fuggles» ↔ «Luppolo Fuggles», «Gusci di riso» ↔ «Lolla di riso»)
  const { data: costs } = await supabase.from("material_costs").select("*");
  const { matchPurchased } = await import("./costs");
  const hit = matchPurchased(clean, category, unit, costs ?? []);
  if (hit) return hit.material_id;
  const cat = MATERIAL_CATEGORIES.includes(category) ? category : "altro";
  const { data, error } = await supabase.from("materials")
    .insert({ name: clean, category: cat, base_unit: baseUnitFor(unit) }).select("id").single();
  if (error) throw error;
  return data.id;
}

export async function loadMaterials(): Promise<Row[]> {
  const { data } = await supabase.from("materials").select("id, name, category, base_unit").order("name");
  return data ?? [];
}

/** Estrae le immagini incollate (Ctrl+V) come File. */
export function filesFromPaste(e: ClipboardEvent | ReactClipboardEvent): File[] {
  const items = Array.from(e.clipboardData?.items ?? []);
  return items
    .filter((i) => i.kind === "file")
    .map((i, n) => {
      const f = i.getAsFile();
      if (!f) return null;
      const ext = (f.type.split("/")[1] || "png").replace("jpeg", "jpg");
      return new File([f], f.name && f.name !== "image.png" ? f.name : `screenshot_${Date.now()}_${n}.${ext}`, { type: f.type });
    })
    .filter((f): f is File => f !== null);
}

// ---------- immagini della mascotte ----------
const base = import.meta.env.BASE_URL;
export const FACE_IMG = `${base}mascotte-faccia.webp`;
export const SHEEP_IMG = `${base}pecora.webp`;
// sfondo predefinito: la pecora dell'etichetta (sostituibile da Impostazioni)
// URL assoluto: dentro una variabile CSS un percorso relativo verrebbe risolto rispetto al foglio di stile
if (typeof document !== "undefined") document.documentElement.style.setProperty("--sheep", `url("${new URL(SHEEP_IMG, document.baseURI).href}")`);

// ---------- immagine della pecora caricata dall'admin (facoltativa) ----------
export const MASCOT_PATH = "branding/mascotte.png";

/** Imposta la variabile CSS --sheep con un URL firmato dell'immagine caricata dall'admin. */
export async function loadMascot() {
  const { data, error } = await supabase.storage.from("documents").createSignedUrl(MASCOT_PATH, 60 * 60 * 24 * 7);
  if (!error && data?.signedUrl && /^https?:\/\//.test(data.signedUrl) && !data.signedUrl.includes("undefined")) {
    document.documentElement.style.setProperty("--sheep", `url("${data.signedUrl}")`);
  }
}

/** Ritaglia (opzionale) e ridimensiona l'immagine in PNG. crop = frazioni [x, y, w, h]. */
export async function prepareMascot(file: File, crop?: [number, number, number, number]): Promise<Blob> {
  const img = await createImageBitmap(file);
  const [cx, cy, cw, ch] = crop ?? [0, 0, 1, 1];
  const sx = img.width * cx, sy = img.height * cy, sw = img.width * cw, sh = img.height * ch;
  const scale = Math.min(1, 900 / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(sw * scale); canvas.height = Math.round(sh * scale);
  canvas.getContext("2d")!.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Conversione non riuscita"))), "image/png"));
}

// ---------- come mostrare prezzi e quantità per categoria ----------
// malti €/kg · luppoli €/g · lieviti €/unità (bustina) · resto nell'unità base
export function priceUnit(category: string, baseUnit: string): { factor: number; label: string } {
  if (category === "luppolo" && baseUnit === "kg") return { factor: 1 / 1000, label: "g" };
  // lieviti sempre a bustina (1 bustina = 11,5 g), anche se comprati a grammi
  if (category === "lievito" && baseUnit === "pz") return { factor: 1, label: "pz" };
  if (category === "lievito" && baseUnit === "kg") return { factor: 0.0115, label: "pz" };   // 1 pz = bustina da 11,5 g
  return { factor: 1, label: baseUnit };
}
/** Lievito sempre in bustine: 1 bustina = 11,5 g (le quantità in g/kg vengono convertite, quelle in pezzi restano). */
export const YEAST_BAG_G = 11.5;
export function yeastBags(qty: number, unit: string): number {
  const u = String(unit ?? "").toLowerCase();
  const g = u === "kg" ? qty * 1000 : u === "mg" ? qty / 1000 : u === "g" ? qty : null;
  return g == null ? qty : Math.max(1, Math.round(g / YEAST_BAG_G));
}
export const bagsLabel = (n: number) => `${num(n, Number.isInteger(n) ? 0 : 1)} ${n === 1 ? "bustina" : "bustine"}`;

export function fmtUnitPrice(cost: number | null | undefined, category: string, baseUnit: string) {
  if (cost == null) return "—";
  const { factor, label } = priceUnit(category, baseUnit);
  const v = Number(cost) * factor;
  // prezzi molto piccoli (es. luppolo al grammo) con 3 decimali
  const s = v < 1 ? new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(v) : eur(v);
  return `${s}/${category === "lievito" && label === "pz" ? "bustina" : label}`;
}
export function fmtBaseQty(qtyBase: number | null | undefined, category: string, baseUnit: string) {
  if (qtyBase == null) return "—";
  const { factor, label } = priceUnit(category, baseUnit);
  const q = factor === 1 ? Number(qtyBase) : Number(qtyBase) / factor;
  if (category === "lievito" && label === "pz") return bagsLabel(Math.round(q * 10) / 10);
  return `${num(q, 3)} ${label}`;
}
/** quantità nell'unità base (kg, l, pz) */
export function toBase(qty: number, unit: string) {
  const u = unit.toLowerCase();
  return u === "g" || u === "ml" ? qty / 1000 : u === "cl" ? qty / 100 : u === "mg" ? qty / 1e6 : qty;
}

/** L'ultimo batch di una ricetta (cotta più recente; se non ancora cotto, il più recente creato). */
export function lastBatchOf(batches: Row[] | null | undefined): Row | null {
  const list = [...(batches ?? [])];
  if (!list.length) return null;
  const key = (b: Row) => String(b.brew_date ?? "") + "|" + String(b.created_at ?? "");
  return list.sort((a, b) => key(b).localeCompare(key(a)))[0];
}
/** Stato dell'ultimo batch come si dice a voce: «In fermentazione» invece di «Fermentata». */
export const batchNow = (status?: string | null) => statusLabel(status ?? "");

/** Passaggi in ordine con la loro data: se c'è la data di un passaggio, il batch è almeno a quel passaggio. */
const STEP_DATES: [string, string][] = [["cotta", "brew_date"], ["fermentazione", "fermentation_start"], ["imbottigliato", "bottling_date"], ["degustato", "first_tasting_date"], ["esaurito", "depleted_date"]];
const stepIdx = (s?: string | null) => STEP_DATES.findIndex(([k]) => k === normStatus(s));
/** Stato coerente con le date (es. data di degustazione messa ma stato rimasto «imbottigliato» → «degustato»). */
export function effectiveStatus(b: Row): string {
  let i = stepIdx(b.status);
  STEP_DATES.forEach(([, f], j) => { if (b[f] && j > i) i = j; });
  return i < 0 ? b.status : STEP_DATES[i][0];
}
/** Corregge lo stato dei batch rimasto indietro rispetto alle date (anche nel database, senza aspettare). */
export function syncStatuses<T extends Row>(rows: T[]): T[] {
  return rows.map((b) => {
    const s = effectiveStatus(b);
    if (!b.id || s === normStatus(b.status) || !s) return b;
    void supabase.from("batches").update({ status: s }).eq("id", b.id).then(() => undefined);
    return { ...b, status: s };
  });
}
