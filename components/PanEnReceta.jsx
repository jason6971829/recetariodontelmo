"use client";
import { useState, useEffect } from "react";
import { loadSharedFormulas, panDeReceta } from "@/lib/panFormulas";
import { panCalc } from "@/components/CalculadoraPan";
import { kgFromG } from "@/lib/scaleRecipe";

// Receta de bodega de un pan: se ve y se usa como cualquier receta de bodega (Calcular, Pesar, pedido, orden),
// pero las cantidades salen de la Calculadora de Masas de este equipo: porcentaje panadero y biga del día anterior.
const C = { navy: "#0E2240", orange: "#D9731A", orange7: "#B85E10", orange1: "#FBEBDD", row: "#FAF8F4", ink2: "#3C3A36", muted: "#8A847A" };
const kg = kgFromG;
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
// Código de insumo de cada ingrediente de la fórmula (por el inicio del nombre)
const CODES = [["harina", "6568"], ["gluten", "11092026-2"], ["fecula", "11092026-1"], ["dimodan", "11092026"], ["propionato", "11092026-4"], ["leche", "0040"], ["azucar", "008"], ["levadura", "0041"], ["glicerina", "11092026-3"], ["glucosa", "10112026"], ["margarina", "01475"], ["sal", "103"]];
const codeOf = (name) => { const n = norm(name); const m = CODES.find(([p]) => n.startsWith(p)); return m ? m[1] : ""; };

// Fórmulas de la calculadora guardadas en este equipo
// Arranca con lo guardado en el equipo y enseguida toma la versión oficial (la misma en todos los equipos)
export function usePanRecs(enabled) {
  const [recs, setRecs] = useState(() => (enabled && typeof window !== "undefined" ? panCalc.loadRecipes() : []));
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    loadSharedFormulas().then(sh => { if (alive && sh && sh !== "none") setRecs(sh.list); });
    return () => { alive = false; };
  }, [enabled]);
  return recs;
}
export { panDeReceta };
// Cálculo para N unidades (ok = este equipo tiene ese pan en la calculadora)
// conBiga: con o sin biga del día anterior (lo elige quien abre la receta; por defecto, con biga)
export function calcPan(recs, panId, units, conBiga = true) {
  const raw = panId ? recs.find(r => r.id === panId) : null;
  const rec = raw ? panCalc.resolveRecipe(raw, recs) : null;
  if (!rec || !Array.isArray(rec.ings) || !rec.ings.length) return { ok: false, instr: "" };
  const R = panCalc.compute(rec, "units", Math.max(1, Math.round(units) || 1), 0);
  const biga = conBiga ? panCalc.computeBiga(rec, R) : null;
  const G = biga ? biga.grams : R.grams;
  const items = panCalc.buildPesaje(rec, G, biga).map(it => ({ ...it, code: codeOf(it.name) }));
  return { ok: true, rec, R, biga, items, instr: panCalc.buildInstrText(rec, R, biga) };
}
// Filas para el pesaje con báscula (todo exacto, en el orden de la calculadora)
export const panFilas = (pan) => pan.items.map(it => ({ code: it.code, name: it.name, note: it.note || "", main: `${kg(Math.max(5, Math.round(it.grams / 5) * 5))} KILO`, sub: "", grams: it.grams, manual: "" }));

export function PanLista({ pan, mobile, conBiga = true, onBiga }) {
  const { R, biga, items, rec } = pan;
  const fmt = (v, d = 0) => (isFinite(v) ? v : 0).toLocaleString("es-CO", { minimumFractionDigits: d, maximumFractionDigits: d });
  const kpi = (label, value) => (
    <div style={{ borderRadius: 12, background: "#fff", padding: "8px 10px", display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
      <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: ".1em", color: C.muted, textTransform: "uppercase" }}>{label}</span>
      <span style={{ fontSize: 15, fontWeight: 800, color: C.navy, whiteSpace: "nowrap" }}>{value}</span>
    </div>
  );
  const tag = (txt, on) => <span style={{ fontSize: 10.5, fontWeight: 800, borderRadius: 6, padding: "3px 7px", flex: "none", color: on ? C.orange : C.muted, background: on ? "transparent" : "#F0ECE5" }}>{txt}</span>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.45 }}>
        Fórmula de la Calculadora de Masas · {fmt(R.units)} unidades de {fmt(R.w, R.r > 0 ? 0 : 1)} g en crudo ({fmt(Number(rec.wfinal) || 0)} g horneado) · masa {kg(R.total)} KILO · harina total {kg(R.flour)} KILO
      </span>
      {onBiga && (
        <button type="button" role="switch" aria-checked={conBiga} onClick={() => onBiga(!conBiga)}
          style={{ display: "flex", alignItems: "center", gap: 10, border: 0, background: "none", padding: 0, cursor: "pointer", alignSelf: "flex-start" }}>
          <span style={{ width: 46, height: 26, borderRadius: 999, background: conBiga ? C.orange : "#D6D0C6", position: "relative", flex: "none", transition: "background .2s" }}>
            <span style={{ position: "absolute", top: 3, left: conBiga ? 23 : 3, width: 20, height: 20, borderRadius: "50%", background: "#fff", transition: "left .2s", boxShadow: "0 1px 3px rgba(0,0,0,.25)" }} />
          </span>
          <span style={{ fontSize: 14, fontWeight: 800, color: C.navy }}>{conBiga ? "Con biga del día anterior" : "Sin biga (masa directa)"}</span>
        </button>
      )}
      {biga && (
        <div style={{ border: "1.5px solid #D5DEEA", borderRadius: 16, padding: 12, background: "#F4F7FB" }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: ".14em", color: C.navy, marginBottom: 8 }}>BIGA · SE PREPARA EL DÍA ANTERIOR, EN LA TARDE</div>
          <div style={{ display: "grid", gridTemplateColumns: mobile ? "repeat(2, minmax(0,1fr))" : "repeat(4, minmax(0,1fr))", gap: 6 }}>
            {kpi("Harina (30% + 4%)", `${kg(biga.prep.harina)} KILO`)}
            {kpi("Agua (50%)", `${kg(biga.prep.agua)} KILO`)}
            {kpi("Levadura (1%)", `${kg(biga.prep.levadura)} KILO`)}
            {kpi("Biga a preparar", `${kg(biga.prep.total)} KILO`)}
          </div>
          <div style={{ fontSize: 12, fontWeight: 700, color: C.navy, marginTop: 8, lineHeight: 1.45 }}>
            Lleva +4 % por la merma de fermentación y de la tina. Al día siguiente entran a la mojadora {kg(biga.total)} KILO de biga madura; lo de abajo ya descuenta la harina, el líquido y la levadura que trae la biga.
          </div>
          {biga.warn.map(w => <div key={w} style={{ fontSize: 12, color: "#c0392b", fontWeight: 600, marginTop: 4 }}>⚠️ {w}</div>)}
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {items.map((it, i) => {
          const prin = norm(it.name).startsWith("harina");
          return (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, minHeight: mobile ? 40 : 46, padding: "6px 10px", borderRadius: 12, background: prin ? "#FFF6EE" : i % 2 ? "#fff" : C.row, border: `1.5px solid ${prin ? C.orange : "transparent"}` }}>
              {it.code && <span style={{ fontFamily: "ui-monospace,Menlo,monospace", fontSize: 10.5, fontWeight: 700, color: C.orange7, background: C.orange1, padding: "3px 7px", borderRadius: 6, flex: "none" }}>{it.code}</span>}
              <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 1 }}>
                <span style={{ fontSize: mobile ? 13 : 14, color: C.ink2, lineHeight: 1.3 }}><strong style={{ color: C.navy, fontWeight: 800 }}>{kg(it.grams)} KILO</strong> · {it.name}</span>
                {it.note && <span style={{ fontSize: 11, fontWeight: 600, color: C.orange7 }}>{it.note}</span>}
              </span>
              {prin ? tag("★ principal", true) : tag("exacto", false)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
