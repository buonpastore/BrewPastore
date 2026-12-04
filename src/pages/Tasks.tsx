import { notify } from "../push";
import { UserAvatar } from "../components/UserAvatar";
import { useEffect, useState } from "react";
import { ClipboardList, ChevronDown, ChevronRight, Paperclip, Send, Trash2, CircleDot, Loader, CheckCircle2, X } from "lucide-react";
import { supabase, uploadFile, openFile, errMsg, date, type Row } from "../lib";
import { useAuth } from "../auth";

/* Task: le cose da fare. Ognuno può crearle e assegnarle; chiunque cambia lo stato e aggiunge note, file o foto.
   Stati: inserita → in corso → terminata (le terminate vanno nello storico). */

const STATES: { key: string; label: string; icon: typeof CircleDot; cls: string }[] = [
  { key: "inserita", label: "Inserita", icon: CircleDot, cls: "ts-new" },
  { key: "in_corso", label: "In corso", icon: Loader, cls: "ts-doing" },
  { key: "terminata", label: "Terminata", icon: CheckCircle2, cls: "ts-done" },
];
const stateOf = (k: string) => STATES.find((s) => s.key === k) ?? STATES[0];
/** Persone a cui è assegnata (più persone; per le task vecchie il solo «assignee»). */
export const whoOf = (t: Row): string[] => (Array.isArray(t.assignees) && t.assignees.length ? t.assignees : t.assignee ? [t.assignee] : []);
/** Chi deve confermare: le persone a cui la task è stata data da un altro (chi se la assegna da solo non conferma). */
export const toConfirm = (t: Row): string[] => whoOf(t).filter((id) => id !== t.created_by);
export const answerOf = (t: Row, id: string): "si" | "no" | null =>
  (Array.isArray(t.confirmed) && t.confirmed.includes(id) ? "si" : Array.isArray(t.declined) && t.declined.includes(id) ? "no" : null);
/** Persone che non hanno ancora risposto. */
export const pendingOf = (t: Row): string[] => (t.status === "terminata" ? [] : toConfirm(t).filter((id) => !answerOf(t, id)));
/** Stato da mostrare: «In attesa di conferma» finché qualcuno deve rispondere; quando tutti hanno confermato, «In corso». */
export function shownState(t: Row): { label: string; cls: string } {
  if (t.status === "terminata") return { label: "Terminata", cls: "ts-done" };
  if (pendingOf(t).length) return { label: "In attesa di conferma", cls: "ts-wait" };
  if (toConfirm(t).length && toConfirm(t).some((id) => answerOf(t, id) === "si")) return { label: "In corso", cls: "ts-doing" };
  const s = STATES.find((x) => x.key === t.status) ?? STATES[0];
  return { label: s.label, cls: s.cls };
}

export function Tasks() {
  const { session, profiles, nameOf } = useAuth();
  const me = session!.user.id;
  const [tasks, setTasks] = useState<Row[] | null>(null);
  const [notesCount, setNotesCount] = useState<Record<string, number>>({});
  const [err, setErr] = useState("");
  const [onlyMine, setOnlyMine] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const refresh = () => setReload((x) => x + 1);

  useEffect(() => {
    supabase.from("tasks").select("*").order("created_at", { ascending: false }).then(({ data, error }) => {
      if (error) { setErr(/tasks|relation|schema cache/i.test(error.message) ? "Manca un aggiornamento del database: esegui su Supabase il file 0013_task.sql." : errMsg(error)); setTasks([]); return; }
      setTasks(data ?? []);
    });
    supabase.from("task_notes").select("task_id").then(({ data }) => {
      const c: Record<string, number> = {};
      for (const n of data ?? []) c[n.task_id] = (c[n.task_id] ?? 0) + 1;
      setNotesCount(c);
    });
  }, [reload]);

  const list = (tasks ?? []).filter((t) => !onlyMine || whoOf(t).includes(me));   // «Le mie» = solo quelle assegnate a me
  // le terminate non si vedono nell'elenco: stanno in fondo sotto «Task terminate»
  const old = (t: Row) => t.status === "terminata";
  const rank = (t: Row) => (t.status === "in_corso" ? 0 : t.status === "inserita" ? 1 : 2);
  // le importanti in cima (tranne quelle già terminate)
  const imp = (t: Row) => (t.important && t.status !== "terminata" ? 0 : 1);
  const active = list.filter((t) => !old(t)).sort((a, b) => imp(a) - imp(b) || rank(a) - rank(b));
  const done = list.filter(old).sort((a, b) => String(b.done_at ?? b.updated_at).localeCompare(String(a.done_at ?? a.updated_at)));
  const open = (tasks ?? []).find((t) => t.id === openId) ?? null;

  const Item = ({ t }: { t: Row }) => {
    const st = stateOf(t.status), Icon = st.icon;
    return (
      <button className={"tk-item " + st.cls + (t.important && t.status !== "terminata" ? " tk-imp" : "")} onClick={() => setOpenId(t.id)}>
        <Icon size={20} className="tk-ico" />
        <span className="tk-body">
          <strong>{t.important && <span className="tk-imp-flag" title="Importante" aria-label="Importante">!</span>}{t.title}</strong>
          <span className="muted small">
            {whoOf(t).length ? <>per <b>{whoOf(t).map((id) => (id === me ? "te" : nameOf(id))).join(", ")}</b></> : "da assegnare"}
            {t.due_date && <> · entro il {date(t.due_date)}</>}
            {notesCount[t.id] ? <> · {notesCount[t.id]} note</> : null}
          </span>
          {pendingOf(t).includes(me) ? <span className="tk-ask">👋 Confermi che la fai?</span>
            : pendingOf(t).length ? <span className="tk-wait">⏳ da confermare: {pendingOf(t).map(nameOf).join(", ")}</span>
            : toConfirm(t).some((id) => answerOf(t, id) === "no") ? <span className="tk-no">✋ {toConfirm(t).filter((id) => answerOf(t, id) === "no").map(nameOf).join(", ")} non può</span> : null}
        </span>
        <span className={"tk-badge " + shownState(t).cls}>{shownState(t).label}</span>
      </button>
    );
  };

  return (
    <div>
      <div className="page-head"><h1>Task</h1></div>
      <button className="btn primary btn-wide" onClick={() => setEditing({ title: "", description: "", assignees: [me], status: "inserita", due_date: null })}>
        <ClipboardList size={20} /> Nuova task
      </button>
      {err && <p className="error">{err}</p>}
      <div className="view-switch">
        <button className={"mini-btn" + (!onlyMine ? " on" : "")} onClick={() => setOnlyMine(false)}><span>Tutte</span></button>
        <button className={"mini-btn" + (onlyMine ? " on" : "")} onClick={() => setOnlyMine(true)}><span>Le mie</span></button>
      </div>

      {tasks === null ? <p className="muted">Caricamento…</p> : (
        <>
          {active.length ? <div className="tk-list">{active.map((t) => <Item key={t.id} t={t} />)}</div>
            : <p className="muted">Nessuna cosa da fare 🍻</p>}
          {done.length > 0 && (
            <>
              <button className="xp-hist-btn" onClick={() => setShowHistory(!showHistory)}>
                {showHistory ? <ChevronDown size={18} /> : <ChevronRight size={18} />} Task terminate ({done.length})
              </button>
              {showHistory && <div className="tk-list">{done.map((t) => <Item key={t.id} t={t} />)}</div>}
            </>
          )}
        </>
      )}

      {editing && <TaskForm initial={editing} profiles={profiles as Row[]} onClose={() => setEditing(null)} onSaved={refresh} />}
      {open && <TaskDetail task={open} me={me} onClose={() => setOpenId(null)} onChanged={refresh} onEdit={() => { setEditing(open); setOpenId(null); }} />}
    </div>
  );
}

function TaskForm({ initial, profiles, onClose, onSaved }: { initial: Row; profiles: Row[]; onClose: () => void; onSaved: () => void }) {
  const [t, setT] = useState<Row>({ ...initial, assignees: whoOf(initial) });
  const who: string[] = t.assignees ?? [];
  const toggle = (id: string) => setT({ ...t, assignees: who.includes(id) ? who.filter((x) => x !== id) : [...who, id] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    if (!String(t.title ?? "").trim()) return setError("Scrivi cosa c'è da fare");
    setBusy(true);
    const row: Row = { title: t.title.trim(), description: t.description || null, assignee: who[0] ?? null, assignees: who, due_date: t.due_date || null, important: Boolean(t.important), updated_at: new Date().toISOString() };
    const write = (x: Row) => (t.id ? supabase.from("tasks").update(x).eq("id", t.id) : supabase.from("tasks").insert(x));
    let { error } = await write(row);
    if (error && /important/i.test(error.message)) {   // database non ancora aggiornato (0028): salvo senza il segno
      const { important: _i, ...rest } = row; void _i;
      ({ error } = await write(rest));
      if (!error && row.important) alert("Salvata senza il segno «importante»: per usarlo esegui su Supabase il file 0028_task_importante.sql.");
    }
    if (error && /assignees/i.test(error.message)) {   // database non ancora aggiornato (0014): salvo solo la prima persona
      const { assignees: _a, ...old } = row;
      ({ error } = await write(old));
      if (!error && who.length > 1) alert("Salvata solo per la prima persona: per assegnarla a più persone esegui su Supabase il file 0014_task_piu_persone.sql.");
    }
    setBusy(false);
    if (error) return setError(/tasks|relation|schema cache/i.test(error.message) ? "Manca un aggiornamento del database: esegui su Supabase il file 0013_task.sql." : errMsg(error));
    // notifica solo a chi è stato appena assegnato
    const before = t.id ? whoOf(initial) : [];
    notify({ title: row.important ? "❗ Nuova task per te" : "📋 Nuova task per te", body: `{chi} ti ha assegnato: ${row.title}`, url: "/task", to: who.filter((x) => !before.includes(x)) });
    onSaved(); onClose();
  };
  return (
    <div className="modal-backdrop">
      <form className="modal" onSubmit={save}>
        <h2>{t.id ? "Modifica task" : "📋 Nuova task"}</h2>
        <label className="block"><span>Cosa c'è da fare</span><input autoFocus value={t.title ?? ""} onChange={(e) => setT({ ...t, title: e.target.value })} placeholder="es. Ordinare il lievito per la Weiss" /></label>
        <label className="block"><span>Dettagli (facoltativi)</span><textarea rows={3} value={t.description ?? ""} onChange={(e) => setT({ ...t, description: e.target.value })} /></label>
        <span className="nb-label">Chi la deve fare (anche più persone)</span>
        <div className="tk-who">
          {profiles.map((p) => (
            <button key={p.id} type="button" className={"pay-method" + (who.includes(p.id) ? " on" : "")} onClick={() => toggle(p.id)}>{who.includes(p.id) ? "✓ " : ""}{p.display_name}</button>
          ))}
        </div>
        <button type="button" className={"tk-imp-toggle" + (t.important ? " on" : "")} onClick={() => setT({ ...t, important: !t.important })}>
          ❗ {t.important ? "Importante" : "Segna come importante"}
        </button>
        <label className="block"><span>Entro il (facoltativo)</span><input type="date" value={t.due_date ?? ""} onChange={(e) => setT({ ...t, due_date: e.target.value || null })} /></label>
        {error && <p className="error">{error}</p>}
        <div className="qe-sheet-btns">
          <button type="button" className="btn" onClick={onClose}>Annulla</button>
          <button className="btn primary" disabled={busy}>{busy ? "Salvo…" : "Salva"}</button>
        </div>
      </form>
    </div>
  );
}

function TaskDetail({ task, me, onClose, onChanged, onEdit }: { task: Row; me: string; onClose: () => void; onChanged: () => void; onEdit: () => void }) {
  const { nameOf, isAdmin } = useAuth();
  const [notes, setNotes] = useState<Row[]>([]);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    supabase.from("task_notes").select("*").eq("task_id", task.id).order("created_at").then(({ data }) => setNotes(data ?? []));
  }, [task.id, reload]);

  const setStatus = async (status: string) => {
    const { error } = await supabase.from("tasks").update({ status, updated_at: new Date().toISOString(), done_at: status === "terminata" ? new Date().toISOString() : null }).eq("id", task.id);
    if (error) return alert(errMsg(error));
    onChanged();
  };
  const addNote = async () => {
    if (!text.trim() && !file) return;
    setBusy(true);
    try {
      const file_path = file ? await uploadFile(`tasks/${me}`, file) : null;
      const { error } = await supabase.from("task_notes").insert({ task_id: task.id, body: text.trim() || null, file_path });
      if (error) throw error;
      setText(""); setFile(null); setReload((x) => x + 1); onChanged();
    } catch (e) { alert(errMsg(e)); }
    setBusy(false);
  };
  const delNote = async (n: Row) => {
    if (!confirm("Eliminare questa nota?")) return;
    const { error } = await supabase.from("task_notes").delete().eq("id", n.id);
    if (error) return alert(errMsg(error));
    setReload((x) => x + 1); onChanged();
  };
  const delTask = async () => {
    if (!confirm(`Eliminare la task «${task.title}» con tutte le sue note?`)) return;
    const { error } = await supabase.from("tasks").delete().eq("id", task.id);
    if (error) return alert(errMsg(error));
    onChanged(); onClose();
  };
  const answer = async (yes: boolean) => {
    const { error } = await supabase.rpc("task_answer", { p_task: task.id, p_yes: yes });
    if (error) return alert(/task_answer|function|schema cache/i.test(error.message) ? "Per le conferme delle task esegui su Supabase il file 0031_task_conferme.sql." : errMsg(error));
    // appena qualcuno conferma che la fa, la task passa da «Inserita» a «In corso»
    // quando tutti quelli coinvolti hanno confermato, la task passa a «In corso»
    const stillWaiting = pendingOf(task).filter((id) => id !== me);
    if (yes && task.status === "inserita" && !stillWaiting.length) await supabase.from("tasks").update({ status: "in_corso", updated_at: new Date().toISOString() }).eq("id", task.id);
    notify({ title: yes ? "✅ Task confermata" : "✋ Task rifiutata", body: `{chi} ${yes ? "ha confermato" : "non può fare"}: ${task.title}`, url: "/task", to: [task.created_by, ...whoOf(task)] });
    onChanged(); onClose();   // risposto: si torna all'elenco delle task
  };
  const isImg = (p: string) => /\.(png|jpe?g|webp|gif|heic)$/i.test(p);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal tk-detail" onClick={(e) => e.stopPropagation()}>
        <div className="tk-detail-head">
          <h2>{task.important && <span className="tk-imp-flag" title="Importante" aria-label="Importante">!</span>}{task.title}</h2>
          <button className="icon" onClick={onClose} aria-label="Chiudi"><X size={22} /></button>
        </div>
        <p className="muted small">
          {whoOf(task).length ? <>Per <b>{whoOf(task).map(nameOf).join(", ")}</b></> : "Da assegnare"} · creata da {nameOf(task.created_by)} il {date(task.created_at)}
          {task.due_date && <> · entro il {date(task.due_date)}</>}
        </p>
        {task.description && <p className="tk-desc">{task.description}</p>}

        {toConfirm(task).length > 0 && (
          <>
            <span className="nb-label">Conferme</span>
            <div className="tk-confirm">
              {toConfirm(task).map((id) => {
                const a = answerOf(task, id);
                return <div key={id} className={"tkc-row " + (a ?? "wait")}><span>{nameOf(id)}{id === me ? " (tu)" : ""}</span><b>{a === "si" ? "✓ la fa" : a === "no" ? "✋ non può" : "⏳ deve confermare"}</b></div>;
              })}
              {toConfirm(task).includes(me) && task.status !== "terminata" && (
                <div className="tkc-btns">
                  <button className={"btn" + (answerOf(task, me) === "si" ? " primary" : "")} onClick={() => answer(true)}>👍 Confermo, la faccio</button>
                  <button className={"btn" + (answerOf(task, me) === "no" ? " danger" : "")} onClick={() => answer(false)}>✋ Non posso</button>
                </div>
              )}
            </div>
          </>
        )}

        <span className="nb-label">Stato</span>
        <div className="tk-states">
          {STATES.map((s) => { const Icon = s.icon; return (
            <button key={s.key} className={"tk-state " + s.cls + (task.status === s.key ? " on" : "")} onClick={() => setStatus(s.key)}><Icon size={18} /> {s.label}</button>
          ); })}
        </div>

        <span className="nb-label">Note</span>
        <div className="tk-notes">
          {notes.map((n) => (
            <div key={n.id} className={"tk-note" + (n.user_id === me ? " mine" : "")}>
              <div className="tk-note-head"><UserAvatar id={n.user_id} size={22} /><b>{nameOf(n.user_id)}</b><span className="muted small">{new Date(n.created_at).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
                {(n.user_id === me || isAdmin) && <button className="icon tiny" onClick={() => delNote(n)} aria-label="Elimina nota"><Trash2 size={14} /></button>}</div>
              {n.body && <p>{n.body}</p>}
              {n.file_path && (
                <button className="tk-file" onClick={() => openFile(n.file_path)}>
                  <Paperclip size={14} /> {isImg(n.file_path) ? "Foto" : "File"}: {n.file_path.split("/").pop()?.replace(/^\d{10,}[-_]?/, "")}
                </button>
              )}
            </div>
          ))}
          {!notes.length && <p className="muted small">Nessuna nota.</p>}
        </div>
        <div className="tk-add">
          <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Scrivi una nota…" />
          <div className="tk-add-row">
            <label className="mini-btn"><Paperclip size={14} /> <span>{file ? file.name.slice(0, 18) : "Foto o file"}</span>
              <input type="file" hidden accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
            <button className="btn primary" disabled={busy || (!text.trim() && !file)} onClick={addNote}><Send size={16} /> {busy ? "Invio…" : "Aggiungi"}</button>
          </div>
        </div>

        <div className="row-actions" style={{ marginTop: 14 }}>
          <button className="btn" onClick={onEdit}>✏️ Modifica</button>
          {(task.created_by === me || isAdmin) && <button className="btn danger" onClick={delTask}>🗑️ Elimina</button>}
        </div>
      </div>
    </div>
  );
}
