import { DedupeButton } from "../components/DedupeButton";
import { Beer, Copy, Pencil, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { supabase, errMsg, date, sg, MATERIAL_CATEGORIES, UNITS, loadMaterials, normStatus, statusLabel, type Row, lastBatchOf, batchNow } from "../lib";
import { useAuth } from "../auth";
import { RecordForm } from "../components/RecordForm";
import { RowsEditor } from "../components/RowsEditor";
import { DocumentsPanel } from "../components/DocumentsPanel";
import { Tabs } from "../components/Layout";
import type { FieldDef } from "../components/fields";
import { ImportRecipe } from "./ImportRecipe";
import { FilePicker } from "../components/FilePicker";
import { STYLE_OPTIONS } from "../styles-list";
import { FamousBeers } from "../components/FamousBeers";
import { ShareBeer } from "../components/ShareBeer";
import { DeleteDialog } from "../components/DeleteDialog";
import { BrewDay } from "./BrewDay";
import { RecipeOverview } from "./RecipeOverview";
import { createBatchFromRecipe } from "../newBatch";
import { RecipeWater } from "./Water";
import { buildProcedure } from "../procedure";
import { CleanNamesButton } from "../components/CleanNames";
import { IngredientsView } from "../components/IngredientsView";
import { deleteRecipe, deletionSummary } from "../deleteHelpers";

export const RECIPE_SECTIONS: { title?: string; fields: FieldDef[] }[] = [
  { title: "Generale", fields: [
    { key: "name", label: "Nome", required: true },
    { key: "style", label: "Stile", type: "select", options: STYLE_OPTIONS, allowCustom: true },
    { key: "batch_size_l", label: "Volume batch (L)", type: "number" },
    { key: "description", label: "Descrizione", type: "textarea" },
  ]},
  { title: "Obiettivi", fields: [
    { key: "target_og", label: "OG", type: "number", step: "0.001", render: (v) => sg(v as number) },
    { key: "target_fg", label: "FG", type: "number", step: "0.001", render: (v) => sg(v as number) },
    { key: "target_pre_sparge_gravity", label: "Gravity pre-sparge", type: "number", step: "0.001", render: (v) => sg(v as number) },
    { key: "target_pre_boil_gravity", label: "Gravity pre-boil", type: "number", step: "0.001", render: (v) => sg(v as number) },
    { key: "target_ibu", label: "IBU", type: "number" },
    { key: "target_ebc", label: "Colore (EBC)", type: "number" },
  ]},
  { title: "Processo", fields: [
    { key: "mash_temp_c", label: "Temp. mash (°C)", type: "number" },
    { key: "mash_time_min", label: "Durata mash (min)", type: "number" },
    { key: "boil_time_min", label: "Bollitura (min)", type: "number" },
    { key: "procedure", label: "Procedimento", type: "textarea" },
    { key: "notes", label: "Note", type: "textarea" },
    { key: "archived", label: "Archiviata", type: "checkbox" },
  ]},
];

export function RecipeDetail() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { isAdmin } = useAuth();
  const [recipe, setRecipe] = useState<Row | null>(null);
  const [batches, setBatches] = useState<Row[]>([]);
  const [materials, setMaterials] = useState<Row[]>([]);
  const [tab, setTab] = useState("scheda");
  const [importing, setImporting] = useState(false);
  const [pasted, setPasted] = useState<File[] | undefined>();
  const [completing, setCompleting] = useState(false);
  const [completeFiles, setCompleteFiles] = useState<File[] | undefined>();
  const [deleting, setDeleting] = useState(false);
  const [editIng, setEditIng] = useState(false);
  const [editScheda, setEditScheda] = useState(sp.get("edit") === "1");
  const [viewKey, setViewKey] = useState(0);
  const [reloadIng, setReloadIng] = useState(0);

  useEffect(() => {
    supabase.from("recipes").select("*").eq("id", id!).single().then(({ data }) => setRecipe(data));
    supabase.from("batches").select("id, code, status, brew_date, fermentation_start, bottling_date, first_tasting_date, created_at, original_gravity, final_gravity, abv")
      .eq("recipe_id", id!).then(({ data }) => setBatches(sortByProcess(data ?? [])));
    loadMaterials().then(setMaterials);
  }, [id]);

  const newBatch = async () => {
    try { const bid = await createBatchFromRecipe(recipe!); nav(`/batch/${bid}?nuovo=1`); }
    catch (e) { alert(errMsg(e)); }
  };

  const duplicate = async () => {
    const name = prompt("Nome della copia", recipe!.name + " (v2)");
    if (!name) return;
    const { id: _id, created_at, updated_at, ...rest } = recipe!;
    void _id; void created_at; void updated_at;
    const { data: r, error } = await supabase.from("recipes").insert({ ...rest, name }).select().single();
    if (error) return alert(errMsg(error));
    const { data: ings } = await supabase.from("recipe_ingredients").select("*").eq("recipe_id", id!);
    if (ings?.length) await supabase.from("recipe_ingredients").insert(ings.map(({ id: _x, ...i }) => ({ ...i, recipe_id: r.id })));
    nav(`/ricette/${r.id}`);
  };

  if (!recipe) return <p>Caricamento…</p>;

  const matOptions = materials.map((m) => ({ value: m.id, label: m.name }));
  const ingFields: FieldDef[] = [
    { key: "name", label: "Ingrediente", required: true },
    { key: "category", label: "Categoria", type: "select", options: MATERIAL_CATEGORIES, required: true },
    { key: "quantity", label: "Q.tà", type: "number", required: true },
    { key: "unit", label: "Unità", type: "select", options: UNITS, required: true },
    { key: "step", label: "Quando / step" },
    { key: "material_id", label: "Materia prima (per costi)", type: "select", options: matOptions },
    { key: "sort_order", label: "Ordine", type: "number" },
  ];

  return (
    <div>
      <div className="page-head recipe-head">
        {/* in alto: «← Ricette» a sinistra e le iconcine a destra, sulla stessa riga */}
        <div className="rh-top">
          <Link to="/ricette" className="muted small">← Ricette</Link>
          <div className="head-icons">
            <ShareBeer recipe={recipe} />
            {isAdmin && (
              <>
                <button type="button" title="Modifica la scheda" aria-label="Modifica" onClick={() => { setTab("scheda"); setEditScheda(true); }}><Pencil size={18} /></button>
                <button type="button" title="Duplica la ricetta" aria-label="Duplica" onClick={duplicate}><Copy size={18} /></button>
                <button type="button" className="danger" title="Elimina la ricetta" aria-label="Elimina" onClick={() => setDeleting(true)}><Trash2 size={18} /></button>
              </>
            )}
          </div>
        </div>
        <div className="rh-title">
          <h1>{recipe.name}</h1>
          {lastBatchOf(batches) && <span className={"badge st-" + normStatus(lastBatchOf(batches)!.status)} title="Stato dell'ultimo batch">{batchNow(lastBatchOf(batches)!.status)}</span>}
        </div>
        <div className="muted style-line">{recipe.style}<FamousBeers style={recipe.style} /></div>
      </div>

      {deleting && (
        <DeleteDialog title="Elimina ricetta" name={recipe.name}
          loadSummary={() => deletionSummary(recipe.id, batches.map((b) => b.id))}
          onConfirm={async () => { await deleteRecipe(recipe.id); nav("/ricette"); }}
          onClose={() => setDeleting(false)} />
      )}

      <Tabs grid active={tab} onChange={setTab} tabs={[
        ["scheda", "Scheda"], ["ingredienti", "Ingredienti"], ["acqua", "Acqua"], ["cottura", "Cottura"], ["batch", `Batch (${batches.length})`],
        ["documenti", "Documenti"],
      ]} />

      <div className="panel">
        {tab === "scheda" && (editScheda && isAdmin ? (
          <RecordForm table="recipes" row={recipe} sections={RECIPE_SECTIONS} canEdit={isAdmin} startEditing
            onSaved={(r) => { if (r.name !== recipe.name) renameBatches(r.id, r.name); setRecipe(r); setEditScheda(false); }} onCancel={() => setEditScheda(false)} />
        ) : (
          <>
            <RecipeOverview recipe={recipe} />
            {isAdmin && (
              <div style={{ marginTop: 16 }}>
                <button className="btn full-w" onClick={async () => {
              const { data: ings } = await supabase.from("recipe_ingredients").select("*").eq("recipe_id", recipe.id).order("sort_order");
              const text = buildProcedure({
                mashTemp: recipe.mash_temp_c, mashTime: recipe.mash_time_min, boil: recipe.boil_time_min,
                mashWater: recipe.mash_water_l, spargeWater: recipe.sparge_water_l,
                ingredients: (ings ?? []).map((i) => ({ name: i.name, category: i.category, quantity: Number(i.quantity), unit: i.unit, step: i.step })),
              });
              if (recipe.procedure && !confirm("Sostituire il procedimento attuale con il riassunto generato dagli ingredienti e dai parametri?")) return;
              const { data, error } = await supabase.from("recipes").update({ procedure: text }).eq("id", recipe.id).select().single();
              if (error) return alert(errMsg(error));
              setRecipe(data);
            }}>📝 Genera riassunto</button>
              </div>
            )}
          </>
        ))}
        {tab === "ingredienti" && (
          <>
            <IngredientsView table="recipe_ingredients" parentKey="recipe_id" parentId={recipe.id} volume={recipe.batch_size_l} reloadKey={`${reloadIng}-${viewKey}`} />
            {isAdmin && (
              <div className="ing-tools three">
                <button className={"mini-btn" + (editIng ? " on" : "")} onClick={() => setEditIng(!editIng)}>✏️ <span>{editIng ? "Chiudi" : "Modifica"}</span></button>
                <CleanNamesButton table="recipe_ingredients" parentKey="recipe_id" parentId={recipe.id} onDone={() => setReloadIng((x) => x + 1)} />
                <DedupeButton table="recipe_ingredients" parentKey="recipe_id" parentId={recipe.id} onDone={() => setReloadIng((x) => x + 1)} />
              </div>
            )}
            {isAdmin && editIng && (
              <RowsEditor table="recipe_ingredients" parentKey="recipe_id" parentId={recipe.id} fields={ingFields}
                canEdit={isAdmin} orderBy={{ column: "sort_order" }} defaults={{ category: "malto", unit: "kg" }} categoryOf={(r) => r.category}
                reloadKey={reloadIng} onChange={() => setViewKey((x) => x + 1)} />
            )}
            {isAdmin && !importing && (
              <div className="ing-import">
                <h3>Importa ingredienti</h3>
                <FilePicker compact allowText textPlaceholder="Incolla qui il testo della ricetta (es. copiato da una chat con l'AI)" onFiles={(f) => { setPasted(f); setImporting(true); }} accept="image/*,application/pdf,.txt,.md"
                  title="📋 Incolla qui" hint="screenshot, file o testo" />
              </div>
            )}
            {importing && <ImportRecipe recipeId={recipe.id} initialFiles={pasted} onClose={() => { setImporting(false); setPasted(undefined); }}
              onDone={() => { setReloadIng((x) => x + 1); loadMaterials().then(setMaterials); supabase.from("recipes").select("*").eq("id", recipe.id).single().then(({ data }) => data && setRecipe(data)); }} />}
          </>
        )}
        {tab === "batch" && (
          <>
          {isAdmin && <button className="btn primary full-w" style={{ marginBottom: 12 }} onClick={newBatch}><Beer size={18} /> Nuovo batch da questa ricetta</button>}
          <div className="table-wrap">
            <table className="batch-list compact">
              <thead><tr><th>Batch</th><th>Stato</th><th>Dati</th></tr></thead>
              <tbody>
                {batches.map((b) => (
                  <tr key={b.id}>
                    <td className="bl-name"><Link to={`/batch/${b.id}`}><strong>{b.code}</strong></Link><div className="muted small">{date(stepDate(b))}</div></td>
                    <td><span className={"badge st-" + b.status}>{statusLabel(b.status)}</span></td>
                    <td className="small">
                      <div className="nowrap">OG {sg(b.original_gravity)}</div><div className="nowrap">FG {sg(b.final_gravity)}</div>
                      {b.abv != null && <div className="muted nowrap">{b.abv}% alc.</div>}
                    </td>
                  </tr>
                ))}
                {!batches.length && <tr><td colSpan={3} className="muted">Nessun batch ancora.</td></tr>}
              </tbody>
            </table>
          </div>
          </>
        )}
        {tab === "acqua" && <RecipeWater recipe={recipe} canEdit={isAdmin} onSaved={setRecipe} />}
        {tab === "cottura" && <RecipeBrewDay recipe={recipe} />}
        {tab === "documenti" && (
          <>
            {isAdmin && !completing && (
              <div className="ing-import" style={{ marginTop: 0, marginBottom: 16 }}>
                <h3>Completa i dati da un altro documento</h3>
                <p className="muted small">Manca qualcosa? Carica un altro testo, file o screenshot: riempio solo i dati che mancano e aggiungo gli ingredienti nuovi.</p>
                <FilePicker compact allowText accept="image/*,application/pdf,.txt,.md" title="📋 Incolla qui" hint="screenshot, file o testo"
                  textPlaceholder="Incolla qui il testo" onFiles={(f) => { setCompleteFiles(f); setCompleting(true); }} />
              </div>
            )}
            {completing && <ImportRecipe recipeId={recipe.id} complete initialFiles={completeFiles}
              onClose={() => { setCompleting(false); setCompleteFiles(undefined); }}
              onDone={() => { setReloadIng((x) => x + 1); setViewKey((x) => x + 1); supabase.from("recipes").select("*").eq("id", recipe.id).single().then(({ data }) => data && setRecipe(data)); }} />}
            <DocumentsPanel key={`docs-${reloadIng}`} recipeId={recipe.id} />
          </>
        )}
      </div>
    </div>
  );
}

function RecipeBrewDay({ recipe }: { recipe: Row }) {
  const [ings, setIngs] = useState<Row[]>([]);
  useEffect(() => {
    supabase.from("recipe_ingredients").select("*").eq("recipe_id", recipe.id).order("sort_order").then(({ data }) => setIngs(data ?? []));
  }, [recipe.id]);
  return (
    <BrewDay ingredients={ings} mashTemp={recipe.mash_temp_c} mashTime={recipe.mash_time_min} boilTime={recipe.boil_time_min}
      mashWater={recipe.mash_water_l} spargeWater={recipe.sparge_water_l} volume={recipe.batch_size_l} procedure={recipe.procedure} />
  );
}

/** Ordine del processo: cotta → fermentazione → maturazione → imbottigliamento → bevuta. */
const STAGE = ["pianificato", "cotta", "fermentazione", "imbottigliato", "degustato", "esaurito"];
const stepDate = (b: Row) => (["degustato", "esaurito"].includes(normStatus(b.status)) ? b.first_tasting_date : b.status === "imbottigliato" ? b.bottling_date
  : b.status === "fermentazione" || b.status === "maturazione" ? b.fermentation_start : b.brew_date) ?? b.brew_date ?? null;
function sortByProcess(rows: Row[]): Row[] {
  const rank = (b: Row) => { const i = STAGE.indexOf(normStatus(b.status)); return i < 0 ? 0 : i; };
  return [...rows].sort((a, b) => rank(a) - rank(b) || String(stepDate(a) ?? a.created_at ?? "").localeCompare(String(stepDate(b) ?? b.created_at ?? "")));
}

/** Rinominando una ricetta, i suoi batch chiamati «Nome #N» prendono il nome nuovo (il numero resta). */
async function renameBatches(recipeId: string, name: string) {
  const { data } = await supabase.from("batches").select("id, code").eq("recipe_id", recipeId);
  for (const b of data ?? []) {
    const m = String(b.code ?? "").match(/#\s*(\d+)\s*$/);
    const code = m ? `${name} #${m[1]}` : null;
    if (code && code !== b.code) await supabase.from("batches").update({ code }).eq("id", b.id);
  }
}
