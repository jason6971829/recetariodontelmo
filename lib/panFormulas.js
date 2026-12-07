// Fórmulas de pan compartidas entre todos los equipos.
// Antes vivían solo en el navegador de cada equipo; ahora la versión oficial es un JSON del Recetario
// (produccion/formulas.json). El admin edita en la Calculadora de Masas y:
//   1. la fórmula se guarda para todos los equipos, y
//   2. la receta de bodega de cada pan (lo que lee GabyControl) se actualiza sola.
import { supabase } from "@/lib/supabase";
import { getRecipes, upsertRecipe, insertRecipe } from "@/lib/storage";

const PATH = "produccion/formulas.json";
const BUCKET = "recipe-images";
const BODEGA = "RECETAS BODEGA";

// → { list, at, by } | "none" (todavía no existe) | null (sin conexión / error)
export async function loadSharedFormulas() {
  try {
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(PATH);
    const res = await fetch(`${data.publicUrl}?t=${Date.now()}`, { cache: "no-store" });
    if (res.status === 400 || res.status === 404) return "none";
    if (!res.ok) return null;
    const j = await res.json();
    return j && Array.isArray(j.list) && j.list.length ? j : "none";
  } catch (err) { console.error("loadSharedFormulas", err); return null; }
}
// Guarda la versión oficial. Devuelve la marca de tiempo guardada, o null si falló.
export async function saveSharedFormulas(list, by = "") {
  try {
    const at = new Date().toISOString();
    const blob = new Blob([JSON.stringify({ list, at, by })], { type: "application/json" });
    const { error } = await supabase.storage.from(BUCKET).upload(PATH, blob, { upsert: true, cacheControl: "0", contentType: "application/json" });
    if (error) { console.error("saveSharedFormulas", error); return null; }
    return at;
  } catch (err) { console.error("saveSharedFormulas", err); return null; }
}

const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
const NORM_UP = (s) => norm(s).toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
const num = (v) => { const x = parseFloat(v); return isFinite(x) ? x : 0; };

// Lo que define una fórmula (sin detalles de pantalla): sirve para saber si dos equipos tienen lo mismo
export function formulaSig(list) {
  return JSON.stringify((list || []).map(r => ({ id: r.id, name: r.name, pan: r.pan || "", baseId: r.baseId || "", wfinal: num(r.wfinal), merma: num(r.merma), round: num(r.round), units: num(r.units), biga: r.biga !== false && !!r.biga, instr: r.instr || "", ings: (r.ings || []).map(i => [i.name, num(i.pct)]) })).sort((a, b) => String(a.id).localeCompare(String(b.id))));
}

// Insumo del catálogo para cada ingrediente de la fórmula (por el inicio del nombre). El líquido no es insumo.
const INSUMOS = [
  ["harina", "6568", "Harina Panificacion"], ["gluten", "11092026-2", "Gluten De Trigo"], ["fecula", "11092026-1", "Fecula De Papa"],
  ["dimodan", "11092026", "Dimodan Hp Sg"], ["propionato", "11092026-4", "Propionato De Calcio"], ["leche", "0040", "Leche En Polvo"],
  ["azucar", "008", "Azucar"], ["levadura", "0041", "Levadura Fresca Levapan"], ["glicerina", "11092026-3", "Glicerina"],
  ["glucosa", "10112026", "Glucosa Liquida"], ["margarina", "01475", "Mantequilla Astra"], ["grasa", "07122026", "Grasa de Chicharrón"], ["sal", "103", "Sal"],
];
const NO_INSUMO = ["liquido", "agua", "hielo"];
const CODIGOS_FORMULA = new Set(INSUMOS.map(x => x[1]));
export const codigoDeIngrediente = (name) => { const n = norm(name); const m = INSUMOS.find(([p]) => n.startsWith(p)); return m ? m[1] : ""; };

// Panes que ya tenían receta de bodega antes de este enlace (por id de la calculadora)
const POR_ID = { "pan-burger": "S PAN HAMBURGUESA", "pan-burger-mini": "S PAN HAMBURGUESA MINI", "pan-sandwich": "S PAN SANDWICH", "pan-perro": "S PAN PERRO" };

const resolve = (rec, list) => { const base = rec.baseId ? list.find(r => r.id === rec.baseId) : null; return base ? { ...rec, ings: base.ings || [] } : { ...rec, ings: rec.ings || [] }; };
const kgTxt = (g) => (g / 1000).toFixed(3).replace(/0+$/, "").replace(/\.$/, "").replace(".", ",") || "0";

// Ingredientes de la receta de bodega para la tanda estándar del pan (fórmula total, sin descontar biga)
export function ingredientesDeBodega(rec) {
  const SUM = rec.ings.reduce((a, x) => a + num(x.pct), 0) || 1;
  const raw = num(rec.wfinal) * (1 + num(rec.merma) / 100);
  const r = num(rec.round);
  const w = r > 0 ? Math.ceil(Math.round(raw * 1e6) / 1e6 / r) * r : raw;
  const units = Math.max(1, Math.round(num(rec.units)));
  const flour = w > 0 ? (units * w * 100) / SUM : 0;
  const out = [];
  rec.ings.forEach(x => {
    const n = norm(x.name);
    if (NO_INSUMO.some(p => n.startsWith(p))) return;
    const g = Math.round((flour * num(x.pct)) / 100);
    if (!(g > 0)) return;
    const m = INSUMOS.find(([p]) => n.startsWith(p));
    out.push(m ? { code: m[1], text: `${kgTxt(g)} KILO - ${m[2]}` } : { code: "", text: `${kgTxt(g)} KILO - ${String(x.name).replace(/\|/g, "*").trim()}` });
  });
  return { ings: out, units, w };
}

// Pan de la calculadora que corresponde a una receta de bodega (o null)
export function panDeReceta(list, recipe) {
  if (!recipe || String(recipe.category || "").trim().toUpperCase() !== BODEGA) return null;
  const visibles = (list || []).filter(r => !(list || []).some(x => x.baseId === r.id));
  const byId = visibles.find(r => r.recipeId != null && String(r.recipeId) === String(recipe.id));
  if (byId) return byId.id;
  const name = NORM_UP(recipe.name);
  const viejo = visibles.find(r => POR_ID[r.id] === name && r.recipeId == null);
  return viejo ? viejo.id : null;
}

// Actualiza (o crea) la receta de bodega de cada pan con su fórmula. Devuelve { list (con recipeId), changed }.
export async function syncPanesBodega(list) {
  const all = await getRecipes();
  if (!all) return { list, changed: 0, error: true };
  const bodega = all.filter(r => String(r.category || "").trim().toUpperCase() === BODEGA);
  const visibles = list.filter(r => !list.some(x => x.baseId === r.id));
  let changed = 0; const ids = {};
  for (const raw of visibles) {
    const rec = resolve(raw, list);
    if (!rec.ings.length || !(num(rec.units) > 0)) continue;
    const { ings, units } = ingredientesDeBodega(rec);
    if (!ings.length) continue;
    const nombre = `S. ${String((raw.pan && raw.pan.trim()) || raw.name).toUpperCase().trim()}`;
    let target = raw.recipeId != null ? bodega.find(r => String(r.id) === String(raw.recipeId)) : null;
    if (!target && POR_ID[raw.id]) target = bodega.find(r => NORM_UP(r.name) === POR_ID[raw.id]);
    if (!target) target = bodega.find(r => NORM_UP(r.name) === NORM_UP(nombre));
    const portions = `${units} UNIDAD`;
    if (!target) {
      // un pan recién creado o duplicado no genera receta hasta que tenga su nombre definitivo
      if (/^nueva receta/i.test(String(raw.name).trim()) || /\(copia\)\s*$/i.test(String(raw.name).trim())) continue;
      const nueva = await insertRecipe({ name: nombre, category: BODEGA, subcategory: "Panes", portions, ingredients: ings, published: true,
        prepTime: "", cookTime: "", preparation: "", recommendations: "", image: null, video: "", salesPitch: "", barcode: "",
        description: "Pan de la Calculadora de Masas: la fórmula se edita allá y esta receta se actualiza sola." });
      if (nueva?.id != null) { ids[raw.id] = nueva.id; changed++; }
      continue;
    }
    ids[raw.id] = target.id;
    // se conservan las líneas que no son de la fórmula (bolsas, stickers…)
    const extras = (target.ingredients || []).filter(i => {
      const code = String((i && typeof i === "object" ? i.code : (String(i).match(/\|\s*(\S+)\s*$/) || [])[1]) || "").trim();
      return code && !CODIGOS_FORMULA.has(code);
    });
    const nuevos = [...ings, ...extras];
    const same = JSON.stringify((target.ingredients || []).map(i => (typeof i === "object" ? [String(i.code || ""), String(i.text || "")] : [String(i)]))) === JSON.stringify(nuevos.map(i => [String(i.code || ""), String(i.text || "")])) && String(target.portions || "") === portions;
    // los 4 panes de siempre conservan su nombre (GabyControl los reconoce por él); un pan nuevo sigue el nombre de la calculadora
    const renombrar = !POR_ID[raw.id] && raw.recipeId != null && NORM_UP(target.name) !== NORM_UP(nombre);
    if (same && !renombrar) continue;
    await upsertRecipe({ ...target, ingredients: nuevos, portions, ...(renombrar ? { name: nombre } : {}) });
    changed++;
  }
  const out = list.map(r => (ids[r.id] != null && String(r.recipeId) !== String(ids[r.id]) ? { ...r, recipeId: ids[r.id] } : r));
  return { list: out, changed, linked: out !== list && out.some((r, i) => r !== list[i]) };
}
