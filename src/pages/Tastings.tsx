import { notify } from "../push";
import { useSearchParams } from "react-router-dom";
import { BeerPairings } from "../components/Pairings";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Star, Minus, Plus } from "lucide-react";
import { CapDot } from "../components/CapColor";
import { supabase, errMsg, date, type Row } from "../lib";
import { isProduced, loadTasted } from "../cellar";
import { useAuth } from "../auth";

export function Stars({ value, onChange, size = 20 }: { value: number; onChange?: (v: number) => void; size?: number }) {
  return (
    <span className="stars" role={onChange ? "radiogroup" : undefined} aria-label={`${value} su 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" disabled={!onChange} onClick={() => onChange?.(n)} aria-label={`${n} stelle`}
          className={n <= value ? "on" : ""}>
          <Star size={size} fill={n <= value ? "currentColor" : "none"} />
        </button>
      ))}
    </span>
  );
}

const FIELDS: [string, string, string][] = [
  ["appearance", "Aspetto", "colore, limpidezza, schiuma"],
  ["aroma", "Aroma", "luppolo, malto, frutta, difetti…"],
  ["flavor", "Gusto", "dolce/amaro, retrogusto"],
  ["mouthfeel", "Corpo e bollicine", "leggera/piena, carbonazione"],
  ["notes", "Note generali", "abbinamenti, cosa cambiare…"],
];

/** Elenco e inserimento degustazioni. Con batchId mostra solo quel batch (scheda nel batch). */
export function TastingsPanel({ batchId }: { batchId?: string }) {
  const { session, nameOf, isAdmin } = useAuth();
  const me = session!.user.id;
  const [rows, setRows] = useState<Row[]>([]);
  const [batches, setBatches] = useState<Row[]>([]);
  const [summary, setSummary] = useState<Row[]>([]);
  const [filter, setFilter] = useState(batchId ?? "");
  const [editing, setEditing] = useState<Row | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let q = supabase.from("tastings").select("*, batches(code, recipes(name))").order("created_at", { ascending: false });
    if (filter) q = q.eq("batch_id", filter);
    q.then(({ data }) => setRows(data ?? []));
    supabase.from("tasting_summary").select("*").then(({ data }) => setSummary(data ?? []));
  }, [filter, reload]);
  useEffect(() => {
    // si degustano solo le birre imbottigliate
    Promise.all([
      supabase.from("batches").select("id, code, status, bottling_date, first_tasting_date, bottles_count, cap_color, recipes(name, style)").order("brew_date", { ascending: false, nullsFirst: true }).order("created_at", { ascending: false }),
      loadTasted(),
    ]).then(([{ data }, tasted]) => setBatches((data ?? []).filter((b) => isProduced(b, tasted))));
  }, []);

  const remove = async (t: Row) => {
    if (!confirm("Eliminare questa degustazione?")) return;
    const { error } = await supabase.from("tastings").delete().eq("id", t.id);
    if (error) return alert(errMsg(error));
    setReload((x) => x + 1);
  };

  const sum = filter ? summary.find((s) => s.batch_id === filter) : null;
  const ranked = summary.filter((s) => s.tastings_count > 0).sort((a, b) => b.avg_rating - a.avg_rating);

  return (
    <div>
      {(() => {
        const ok = batchId ? batches.some((b) => b.id === batchId) : batches.length > 0;
        return ok ? (
          <button className="btn primary btn-wide" onClick={() => setEditing({ batch_id: (filter && batches.some((b) => b.id === filter) ? filter : batches[0]?.id) || "", rating: 0, serving_temp_c: 4, tasted_on: new Date().toISOString().slice(0, 10) })}>
            <Star size={20} /> Nuova degustazione
          </button>
        ) : (
          <p className="muted tasting-wait">🍾 {batchId ? "Questa birra non è ancora imbottigliata: la degustazione si potrà fare dopo l'imbottigliamento." : "Nessuna birra imbottigliata da degustare: si degustano solo le birre già in bottiglia."}</p>
        );
      })()}
      <div className="toolbar">
        {!batchId && (
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">Tutti i batch</option>
            {batches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.recipes?.name}</option>)}
          </select>
        )}
        {sum && sum.tastings_count > 0 && (
          <span className="tasting-avg"><Stars value={Math.round(sum.avg_rating)} size={18} /> <strong>{Number(sum.avg_rating).toLocaleString("it-IT")}</strong> <span className="muted">media di {sum.tastings_count}</span></span>
        )}
      </div>

      {!batchId && !filter && ranked.length > 0 && (
        <div className="panel">
          <h2>🏆 Classifica dei batch</h2>
          <ul className="plain">
            {ranked.slice(0, 5).map((s, i) => (
              <li key={s.batch_id}>
                <span className="rank">{i + 1}</span>
                <button className="link" onClick={() => setFilter(s.batch_id)}>{s.code}</button>
                <Stars value={Math.round(s.avg_rating)} size={16} />
                <strong>{Number(s.avg_rating).toLocaleString("it-IT")}</strong>
                <span className="muted small">({s.tastings_count} {s.tastings_count === 1 ? "voto" : "voti"})</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="tasting-list">
        {rows.map((t) => (
          <article key={t.id} className="tasting">
            <header>
              <div>
                <strong>{nameOf(t.user_id)}</strong>
                {!batchId && <> · <Link to={`/batch/${t.batch_id}`}>{t.batches?.code}</Link> <span className="muted small">{t.batches?.recipes?.name}</span></>}
                <div className="muted small">{date(t.tasted_on)}{t.serving_temp_c != null && ` · servita a ${t.serving_temp_c} °C`}</div>
              </div>
              <Stars value={t.rating} size={18} />
            </header>
            <dl>
              {FIELDS.filter(([k]) => t[k]).map(([k, label]) => (
                <div key={k}><dt>{label}</dt><dd className="pre">{String(t[k]).replace(/\s*\(\d{1,3}\)/g, "")}</dd></div>
              ))}
            </dl>
            {t.would_brew_again != null && <p className="small">{t.would_brew_again ? "👍 La rifarei" : "👎 Non la rifarei così"}</p>}
            {(t.user_id === me || isAdmin) && (
              <div className="row-actions">
                {t.user_id === me && <button className="btn small" onClick={() => setEditing(t)}>Modifica</button>}
                <button className="btn small danger" onClick={() => remove(t)}>Elimina</button>
              </div>
            )}
          </article>
        ))}
        {!rows.length && <p className="muted">Nessuna degustazione ancora. Apri una bottiglia e lascia il tuo voto! 🍻</p>}
      </div>

      {editing && <TastingForm initial={editing} batches={batches} lockBatch={Boolean(batchId)} onClose={() => setEditing(null)} onSaved={() => setReload((x) => x + 1)} />}
    </div>
  );
}

/** Caratteristiche a scelta rapida (3–4 opzioni, oppure «Altro» da scrivere). */
/* Voci delle schede di degustazione (aspetto, schiuma, aroma, gusto, amaro, corpo, bollicine, finale).
   Si salvano nei campi della degustazione: es. aspetto «Velata · schiuma cremosa», gusto «Secco · amaro medio · finale lungo». */
// scale: la voce si valuta con un cursore da 0 a 100 (le parole sono i punti di riferimento sulla scala)
const CHOICES: { key: string; label: string; options: string[]; field: string; prefix?: string; scale?: boolean; multi?: boolean }[] = [
  { key: "appearance", label: "Aspetto", options: ["Limpida", "Velata", "Torbida"], field: "appearance", scale: true },
  { key: "foam", label: "Schiuma", options: ["Scarsa", "Persistente", "Cremosa"], field: "appearance", prefix: "schiuma", scale: true },
  { key: "aroma", label: "Aroma", options: ["Luppolato", "Maltato", "Fruttato", "Speziato"], field: "aroma", multi: true },
  { key: "flavor", label: "Gusto", options: ["Secco", "Equilibrato", "Dolce"], field: "flavor", scale: true },
  { key: "bitter", label: "Amaro", options: ["Basso", "Medio", "Alto"], field: "flavor", prefix: "amaro", scale: true },
  { key: "body", label: "Corpo", options: ["Leggero", "Medio", "Pieno"], field: "mouthfeel", prefix: "corpo", scale: true },
  { key: "fizz", label: "Bollicine", options: ["Poche", "Giuste", "Tante"], field: "mouthfeel", prefix: "bollicine", scale: true },
  { key: "finish", label: "Finale", options: ["Corto", "Medio", "Lungo"], field: "flavor", prefix: "finale", scale: true },
];
/** Posizione (0–100) di ogni parola della scala. */
const posOf = (i: number, n: number) => (n <= 1 ? 50 : Math.round((i * 100) / (n - 1)));
/** Da un valore del cursore alla descrizione: «Medio», oppure «tra medio e alto» per i valori intermedi. */
function describe(v: number, options: string[]): string {
  const n = options.length;
  for (let i = 0; i < n; i++) if (Math.abs(v - posOf(i, n)) <= 8) return options[i];
  const i = Math.min(n - 2, Math.floor((v / 100) * (n - 1)));
  return `tra ${options[i].toLowerCase()} e ${options[i + 1].toLowerCase()}`;
}
/** Dal testo salvato al valore del cursore: «tra medio e alto (65)» → 65, «Medio» → 50; altrimenti il testo così com'è. */
function toScale(txt: string, options: string[]): number | string {
  const m = txt.match(/\((\d{1,3})\)\s*$/);
  if (m) return Math.min(100, Number(m[1]));
  const i = options.findIndex((o) => o.toLowerCase() === txt.trim().toLowerCase());
  return i >= 0 ? posOf(i, options.length) : txt;
}
const capF = (x: string) => (x ? x.charAt(0).toUpperCase() + x.slice(1) : "");
/** Dai campi salvati ai valori delle singole voci. */
function splitFields(t: Row): Row {
  const out: Row = {};
  for (const f of ["appearance", "aroma", "flavor", "mouthfeel"]) {
    for (const part of String(t[f] ?? "").split(/\s*·\s*/).filter(Boolean)) {
      const c = CHOICES.find((x) => x.field === f && x.prefix && part.toLowerCase().startsWith(x.prefix + " "));
      if (c) { const v = capF(part.slice(c.prefix!.length + 1).trim()); out[c.key] = c.scale ? toScale(v, c.options) : v; }
      else { const main = CHOICES.find((x) => x.field === f && !x.prefix); if (main && out[main.key] == null) out[main.key] = main.scale ? toScale(part, main.options) : part; else if (!main) out.body = part; }
    }
  }
  const pair = String(t.notes ?? "").match(/(?:^|\n)Abbinata a:\s*(.+)$/);
  out.pairing = pair ? pair[1].trim() : "";
  out.notes = String(t.notes ?? "").replace(/(?:^|\n)Abbinata a:\s*.+$/, "").trim();
  return out;
}
/** Dai valori delle voci ai campi da salvare. */
function joinFields(t: Row): Row {
  const out: Row = {};
  for (const f of ["appearance", "aroma", "flavor", "mouthfeel"]) {
    const parts = CHOICES.filter((c) => c.field === f && t[c.key] != null && t[c.key] !== "").map((c) => {
      const v = t[c.key];
      if (typeof v === "number") { const d = `${describe(v, c.options)} (${v})`; return c.prefix ? `${c.prefix} ${d.toLowerCase()}` : d; }
      return c.prefix && c.options.includes(v) ? `${c.prefix} ${String(v).toLowerCase()}` : v;
    });
    out[f] = parts.length ? capF(parts.join(" · ")) : null;
  }
  out.notes = [t.notes?.trim(), t.pairing?.trim() && `Abbinata a: ${t.pairing.trim()}`].filter(Boolean).join("\n") || null;
  return out;
}

/** Cursore da 0 a 100 con le parole della scala sotto; finché non lo tocchi la voce non è valutata. */
function Scale({ label, options, value, onChange }: { label: string; options: string[]; value: number | string | null; onChange: (v: number | null) => void }) {
  const num = typeof value === "number" ? value : null;
  const legacy = typeof value === "string" && value ? value : null;   // testo libero scritto prima («altro…»)
  return (
    <div className={"tc-scale" + (num == null ? " unset" : "")}>
      <div className="tc-scale-head">
        <span className="tc-title">{label}</span>
        <span className="tc-scale-val">{num != null ? describe(num, options) : legacy ?? "tocca il cursore"}</span>
        {num != null && <button type="button" className="tc-scale-x" aria-label="Togli" onClick={() => onChange(null)}>✕</button>}
      </div>
      <input type="range" min={0} max={100} step={1} value={num ?? 50}
        onChange={(e) => onChange(Number(e.target.value))} onClick={(e) => num == null && onChange(Number((e.target as HTMLInputElement).value))} />
      <div className="tc-scale-ticks" style={{ ["--n" as string]: options.length }}>
        {options.map((o, i) => <button key={o} type="button" style={{ left: `${posOf(i, options.length)}%` }} onClick={() => onChange(posOf(i, options.length))}>{o}</button>)}
      </div>
    </div>
  );
}

/** Più scelte insieme (es. aroma luppolato e fruttato), più un testo libero: si salvano come «Luppolato, fruttato». */
function MultiChoice({ label, options, value, onChange }: { label: string; options: string[]; value: string; onChange: (v: string) => void }) {
  const items = value.split(/\s*,\s*/).map((x) => x.trim()).filter(Boolean);
  const isOpt = (x: string) => options.some((o) => o.toLowerCase() === x.toLowerCase());
  const picked = options.filter((o) => items.some((x) => x.toLowerCase() === o.toLowerCase()));
  const extra = items.filter((x) => !isOpt(x)).join(", ");
  const [otherOn, setOtherOn] = useState(Boolean(extra));
  const emit = (sel: string[], ext: string) => onChange(capF([...sel, ext.trim()].filter(Boolean).map((x, i) => (i ? x.toLowerCase() : x)).join(", ")));
  const toggle = (o: string) => emit(picked.includes(o) ? picked.filter((x) => x !== o) : options.filter((x) => x === o || picked.includes(x)), extra);
  return (
    <div className="tc-choice">
      <span className="tc-title">{label} <span className="muted small">· anche più di uno</span></span>
      <div className="tc-opts grid" style={{ ["--n" as string]: options.length }}>
        {options.map((o) => <button key={o} type="button" className={"tc-opt" + (picked.includes(o) ? " on" : "")} onClick={() => toggle(o)}>{o}</button>)}
      </div>
      <button type="button" className={"tc-other-btn" + (otherOn || extra ? " on" : "")} onClick={() => { if (otherOn) emit(picked, ""); setOtherOn(!otherOn); }}>✎ altro…</button>
      {(otherOn || extra) && <input className="tc-other" autoFocus={otherOn && !extra} value={extra} placeholder="es. agrumi, resina, caramello" onChange={(e) => emit(picked, e.target.value)} />}
    </div>
  );
}

function Choice({ label, options, value, onChange }: { label: string; options: string[]; value: string; onChange: (v: string) => void }) {
  const other = value !== "" && !options.includes(value);
  const [otherOn, setOtherOn] = useState(other);
  return (
    <div className="tc-choice">
      <span className="tc-title">{label}</span>
      <div className="tc-opts grid" style={{ ["--n" as string]: options.length }}>
        {options.map((o) => <button key={o} type="button" className={"tc-opt" + (value === o ? " on" : "")} onClick={() => { setOtherOn(false); onChange(value === o ? "" : o); }}>{o}</button>)}
      </div>
      <button type="button" className={"tc-other-btn" + (otherOn || other ? " on" : "")} onClick={() => { setOtherOn(!otherOn); if (otherOn) onChange(""); }}>✎ altro…</button>
      {(otherOn || other) && <input className="tc-other" autoFocus={otherOn && !other} value={other ? value : ""} placeholder="scrivi tu" onChange={(e) => onChange(e.target.value)} />}
    </div>
  );
}

function TastingForm({ initial, batches, lockBatch, onClose, onSaved }: { initial: Row; batches: Row[]; lockBatch: boolean; onClose: () => void; onSaved: () => void }) {
  // corpo e bollicine sono salvati insieme in «mouthfeel» («Corpo medio · bollicine giuste»)

  const cap = (x?: string) => (x ? x.charAt(0).toUpperCase() + x.slice(1) : "");
  const [t, setT] = useState<Row>({ serving_temp_c: 4, ...initial, ...splitFields(initial) });
  const [error, setError] = useState("");
  const set = (k: string, v: unknown) => setT((x) => ({ ...x, [k]: v }));
  const temp = Number(t.serving_temp_c ?? 4);

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    if (!t.batch_id) return setError("Scegli la birra");
    if (!t.rating) return setError("Dai un voto da 1 a 5 stelle");
    const rec = {
      batch_id: t.batch_id, tasted_on: t.tasted_on || new Date().toISOString().slice(0, 10), rating: t.rating, serving_temp_c: temp,
      would_brew_again: t.would_brew_again ?? null,
      ...joinFields(t),
    };
    const res = t.id ? await supabase.from("tastings").update(rec).eq("id", t.id) : await supabase.from("tastings").insert(rec);
    if (res.error) return setError(/tastings|schema cache|relation/i.test(res.error.message) ? "Manca un aggiornamento del database: esegui su Supabase il file 0005_degustazioni.sql." : errMsg(res.error));
    if (!t.id) {
      const b = batches.find((x) => x.id === t.batch_id);
      notify({ title: "⭐ Nuova degustazione", body: `{chi} ha assaggiato ${b?.recipes?.name ?? b?.code ?? "una birra"}: ${"★".repeat(Number(t.rating))}`, url: "/degustazioni" });
    }
    onSaved(); onClose();
  };

  return (
    <div className="modal-backdrop">
      <form className="modal tc-form" onSubmit={save}>
        <h2>{t.id ? "Modifica degustazione" : "⭐ Nuova degustazione"}</h2>

        <span className="tc-title">Quale birra</span>
        <div className="tc-beers">
          {batches.filter((b) => !lockBatch || b.id === t.batch_id).map((b) => (
            <button key={b.id} type="button" className={"tc-beer" + (t.batch_id === b.id ? " on" : "")} onClick={() => set("batch_id", b.id)}>
              <CapDot batchId={b.id} color={b.cap_color} size={20} />
              <span className="tc-beer-txt"><strong>{b.recipes?.name ?? b.code}</strong><span className="muted small">{[b.recipes?.style, b.code].filter(Boolean).join(" · ")}</span></span>
              {t.batch_id === b.id && <span className="tc-check">✓</span>}
            </button>
          ))}
        </div>

        <div className="tc-two">
          <div className="big-field">
            <div className="bf-head"><span>Temperatura</span></div>
            <div className="bf-row">
              <button type="button" className="bf-btn" aria-label="Diminuisci" onClick={() => set("serving_temp_c", Math.max(0, temp - 1))}><Minus size={22} /></button>
              <div className="bf-input"><input inputMode="decimal" value={String(temp).replace(".", ",")} onChange={(e) => set("serving_temp_c", Number(e.target.value.replace(",", ".")) || 0)} /><span className="bf-unit">°C</span></div>
              <button type="button" className="bf-btn" aria-label="Aumenta" onClick={() => set("serving_temp_c", temp + 1)}><Plus size={22} /></button>
            </div>
          </div>
          <label className="tc-date"><span className="nb-label">Data</span><input type="date" value={t.tasted_on ?? ""} onChange={(e) => set("tasted_on", e.target.value)} /></label>
        </div>

        {CHOICES.map((c) => (c.scale
          ? <Scale key={c.key} label={c.label} options={c.options} value={t[c.key] ?? null} onChange={(v) => set(c.key, v)} />
          : c.multi ? <MultiChoice key={c.key} label={c.label} options={c.options} value={t[c.key] ?? ""} onChange={(v) => set(c.key, v)} />
          : <Choice key={c.key} label={c.label} options={c.options} value={t[c.key] ?? ""} onChange={(v) => set(c.key, v)} />))}

        <label className="block tc-pair"><span className="tc-title">🍽️ Abbinata a</span>
          <input value={t.pairing ?? ""} placeholder="es. pizza margherita, formaggi stagionati…" onChange={(e) => set("pairing", e.target.value)} /></label>
        <label className="block"><span className="tc-title">Note (facoltative)</span>
          <textarea rows={2} placeholder="impressioni, cosa cambiare…" value={t.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></label>

        <div className="tc-final">
          <span className="tc-title">Valutazione</span>
          <Stars value={t.rating ?? 0} onChange={(v) => set("rating", v)} size={36} />
          <div className="tc-opts">
            <button type="button" className={"tc-opt" + (t.would_brew_again === true ? " on" : "")} onClick={() => set("would_brew_again", t.would_brew_again === true ? null : true)}>👍 La rifarei così</button>
            <button type="button" className={"tc-opt" + (t.would_brew_again === false ? " on" : "")} onClick={() => set("would_brew_again", t.would_brew_again === false ? null : false)}>✏️ Cambierei qualcosa</button>
          </div>
        </div>
        {error && <p className="error">{error}</p>}
        <div className="qe-sheet-btns">
          <button type="button" className="btn" onClick={onClose}>Annulla</button>
          <button className="btn primary">Salva</button>
        </div>
      </form>
    </div>
  );
}

export function Tastings() {
  // due schede: le degustazioni (voti e note) e gli abbinamenti con il cibo
  const [sp, setSp] = useSearchParams();
  const vista = sp.get("vista") === "abbinamenti" ? "abbinamenti" : "degustazioni";
  return (
    <div>
      <div className="pv-views sub-switch">
        <button className={"pv-view" + (vista === "degustazioni" ? " on" : "")} onClick={() => setSp({}, { replace: true })}>⭐ Degustazioni</button>
        <button className={"pv-view" + (vista === "abbinamenti" ? " on" : "")} onClick={() => setSp({ vista: "abbinamenti" }, { replace: true })}>🍽️ Abbinamenti</button>
      </div>
      {vista === "abbinamenti" ? (
        <>
          <div className="page-head"><h1>Abbinamenti</h1></div>
          <BeerPairings />
        </>
      ) : (
        <>
          <div className="page-head"><h1>Degustazioni</h1></div>
          <p className="muted">Ognuno lascia il proprio voto e le proprie note sui batch: qui trovate tutte le degustazioni e la classifica.</p>
          <TastingsPanel />
        </>
      )}
    </div>
  );
}
