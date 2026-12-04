// Notifiche sul telefono (Web Push): attivazione e invio tramite la funzione Supabase «notify».
import { supabase } from "./lib";

export const NEED_0033 = "Per le notifiche esegui su Supabase il file 0033_notifiche.sql e pubblica la funzione «notify».";

export const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
/** Aperta dalla schermata Home (su iPhone le notifiche funzionano solo così). */
export const isStandalone = () => window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

export async function registerSW(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  try { return await navigator.serviceWorker.register("./sw.js", { scope: "./" }); } catch { return null; }
}

const b64ToBytes = (b64: string) => {
  const s = (b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(s);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("notify", { body });
  if (error) throw new Error(NEED_0033);
  if (data?.error) throw new Error(/push_|relation|schema/i.test(String(data.error)) ? NEED_0033 : String(data.error));
  return data;
}

/** Stato delle notifiche su questo telefono: attive, da attivare, bloccate o non disponibili. */
export async function pushState(): Promise<"attive" | "spente" | "bloccate" | "no"> {
  if (!pushSupported()) return "no";
  if (Notification.permission === "denied") return "bloccate";
  const reg = await navigator.serviceWorker.getRegistration("./");
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "attive" : "spente";
}

export async function enablePush(): Promise<void> {
  if (!pushSupported()) throw new Error(isIOS() && !isStandalone()
    ? "Su iPhone prima aggiungi Pastorizia alla schermata Home (Condividi → Aggiungi alla schermata Home) e aprila da lì."
    : "Questo browser non supporta le notifiche.");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Notifiche non consentite: puoi riattivarle dalle impostazioni del telefono.");
  const reg = (await registerSW()) ?? (await navigator.serviceWorker.ready);
  const { publicKey } = await call({ action: "key" });
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
  await call({ action: "subscribe", subscription: sub.toJSON() });
}

export async function disablePush(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration("./");
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  try { await call({ action: "unsubscribe", endpoint: sub.endpoint }); } catch { /* niente */ }
  await sub.unsubscribe();
}

/**
 * Manda una notifica agli altri (mai a chi la manda). Senza «to» va a tutti.
 * Non blocca mai: se la funzione non c'è ancora o qualcosa va storto, l'azione dell'app resta fatta.
 */
export function notify(n: { title: string; body?: string; url?: string; to?: (string | null | undefined)[]; dedupe?: string }): void {
  const to = n.to?.filter((x): x is string => Boolean(x));
  if (n.to && !to?.length) return;
  void supabase.functions.invoke("notify", { body: { action: "send", title: n.title, body: n.body ?? "", url: n.url ?? "", to, dedupe: n.dedupe } }).catch(() => undefined);
}

/** Nuovi eventi birra trovati dall'aggiornamento giornaliero: una sola notifica a tutti per giorno (la manda il primo che apre l'app). */
export function notifyNewEvents(file: { storico?: { data: string; aggiunti?: string[] }[] } | null | undefined): void {
  const last = file?.storico?.[0];
  if (!last?.aggiunti?.length) return;
  const twoDaysAgo = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
  if (last.data < twoDaysAgo) return;
  const n = last.aggiunti.length;
  notify({ title: n === 1 ? "🗓️ Nuovo evento birra" : `🗓️ ${n} nuovi eventi birra`, body: last.aggiunti.slice(0, 3).join(" · "), url: "/eventi", dedupe: `eventi:${last.data}` });
}
