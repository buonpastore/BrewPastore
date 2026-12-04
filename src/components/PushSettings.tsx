import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { pushState, enablePush, disablePush, pushSupported, isIOS, isStandalone } from "../push";

/** Impostazioni: attiva o spegne le notifiche su questo telefono. */
export function PushSettings() {
  const [state, setState] = useState<"attive" | "spente" | "bloccate" | "no" | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => { pushState().then(setState).catch(() => setState("no")); }, []);
  const iosHome = isIOS() && !isStandalone();

  const on = async () => {
    setBusy(true); setMsg("");
    try { await enablePush(); setState("attive"); setMsg("✓ Notifiche attive su questo telefono"); }
    catch (e) { setMsg((e as Error).message); setState(await pushState().catch(() => "no" as const)); }
    setBusy(false);
  };
  const off = async () => {
    setBusy(true); setMsg("");
    try { await disablePush(); setState("spente"); } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  };

  return (
    <div className="push-box">
      <h3><Bell size={18} /> Notifiche</h3>
      <p className="muted small">Ti avvisano quando: ti assegnano o confermano una task, un socio ti chiede bottiglie, arriva un messaggio in chat, un batch avanza di fase, ci sono nuovi eventi birra, nuove spese, vendite o degustazioni.</p>
      {iosHome || (!pushSupported() && isIOS()) ? (
        <p className="push-hint">📱 Su iPhone le notifiche funzionano solo dall'app sulla schermata Home: in Safari tocca <b>Condividi</b> → <b>Aggiungi alla schermata Home</b>, poi apri Pastorizia da lì e torna qui.</p>
      ) : state === "no" ? (
        <p className="push-hint">Questo browser non supporta le notifiche.</p>
      ) : state === "bloccate" ? (
        <p className="push-hint">Le notifiche sono bloccate: riattivale dalle impostazioni del telefono (Notifiche → Pastorizia).</p>
      ) : state === "attive" ? (
        <button type="button" className="btn" disabled={busy} onClick={off}><BellOff size={16} /> Spegni le notifiche su questo telefono</button>
      ) : (
        <button type="button" className="btn primary" disabled={busy || state === null} onClick={on}><Bell size={16} /> {busy ? "Attivo…" : "Attiva le notifiche"}</button>
      )}
      {msg && <p className="small push-msg">{msg}</p>}
    </div>
  );
}
