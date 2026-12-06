"use client";
import { useState } from "react";
import { panCalc } from "@/components/CalculadoraPan";
import { BasculaEnLista } from "@/components/BasculaEnLista";
import { kgFromG } from "@/lib/scaleRecipe";

// Receta de bodega de un pan: es la fórmula de la Calculadora de Masas (la de este equipo), con la biga
// que se prepara el día anterior. Mismo cálculo y mismo pesaje que la calculadora, dentro de la receta.
const C = { navy: "#0E2240", orange: "#D9731A", orange7: "#B85E10", cream: "#F6F3EE", row: "#FAF8F4", line: "#E7E1D7", ink2: "#3C3A36", muted: "#8A847A", muted2: "#A39D92", green: "#1F9D6B" };
const kg = kgFromG;
const fmt = (v, d = 0) => (isFinite(v) ? v : 0).toLocaleString("es-CO", { minimumFractionDigits: d, maximumFractionDigits: d });

// Cálculo del pan (null si este equipo no tiene ese pan en la calculadora)
export function usePan(panId) {
  const [recs] = useState(() => (panId && typeof window !== "undefined" ? panCalc.loadRecipes() : []));
  const raw = panId ? recs.find(r => r.id === panId) : null;
  const rec = raw ? panCalc.resolveRecipe(raw, recs) : null;
  const [units, setUnits] = useState(() => String(raw?.units || 100));
  const ok = !!(rec && Array.isArray(rec.ings) && rec.ings.length);
  const R = ok ? panCalc.compute(rec, "units", units, 0) : null;
  const biga = ok && rec.biga && R ? panCalc.computeBiga(rec, R) : null;
  const G = R ? (biga ? biga.grams : R.grams) : [];
  const items = ok && R ? panCalc.buildPesaje(rec, G, biga) : [];
  const instr = ok && R ? panCalc.buildInstrText(rec, R, biga) : "";
  return { ok, rec, raw, R, biga, items, instr, units, setUnits };
}

export function PanEnReceta({ pan, panId, title, onOpenCalc, mobile }) {
  const [pesar, setPesar] = useState(false);
  const { rec, raw, R, biga, items, units, setUnits } = pan;
  const kpi = (label, value) => (
    <div style={{ borderRadius: 12, background: "#fff", padding: "8px 10px", display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
      <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: ".1em", color: C.muted, textTransform: "uppercase" }}>{label}</span>
      <span style={{ fontSize: 15, fontWeight: 800, color: C.navy, whiteSpace: "nowrap" }}>{value}</span>
    </div>
  );
  const wTxt = fmt(R.w, R.r > 0 ? 0 : 1);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Lote */}
      <div style={{ borderRadius: 16, background: "#FFFAF5", border: "1.5px solid #F1D9C2", padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
        <span style={{ fontSize: 12.5, color: C.ink2, lineHeight: 1.45 }}><strong style={{ color: C.navy }}>Fórmula de la Calculadora de Masas</strong> ({rec.name}{raw?.baseId ? "" : ""}). Lo que cambies en la calculadora se ve aquí.</span>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: C.navy, whiteSpace: "nowrap" }}>¿Cuántas unidades?</span>
          <input inputMode="numeric" value={units} onChange={e => setUnits(e.target.value.replace(/[^0-9]/g, ""))} onFocus={e => e.target.select()}
            style={{ flex: 1, minWidth: 0, height: 48, borderRadius: 12, border: `2px solid ${C.orange}`, background: "#fff", padding: "0 14px", fontSize: 20, fontWeight: 800, color: C.navy, textAlign: "right" }} />
          <span style={{ fontSize: 13, fontWeight: 800, color: C.navy }}>UNIDAD</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 6 }}>
          {kpi("A bolear", `${wTxt} g`)}
          {kpi("Masa total", `${kg(R.total)} KILO`)}
          {kpi("Harina total", `${kg(R.flour)} KILO`)}
        </div>
        <span style={{ fontSize: 11.5, color: C.muted }}>{fmt(Number(rec.wfinal) || 0)} g horneado + {fmt(Number(rec.merma) || 0, 1)} % de merma = {wTxt} g en crudo.</span>
      </div>

      {/* Biga del día anterior */}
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

      {/* Día de producción */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <span style={{ fontSize: 14, fontWeight: 800, color: C.navy }}>Para la mojadora · en orden de pesaje</span>
        <button onClick={() => setPesar(v => !v)} style={{ height: 36, padding: "0 12px", borderRadius: 10, border: `1.5px solid ${C.green}`, background: pesar ? C.green : "#fff", color: pesar ? "#fff" : C.green, fontWeight: 800, fontSize: 12.5, cursor: "pointer" }}>{pesar ? "Dejar de pesar" : "Pesar"}</button>
      </div>
      {pesar ? (
        <BasculaEnLista title={`${title} · ${fmt(R.units)} u`}
          rows={items.map(it => ({ code: "", name: it.name, note: it.note || "", main: `${kg(Math.max(5, Math.round(it.grams / 5) * 5))} KILO`, sub: "", grams: it.grams, manual: "" }))} />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {items.map((it, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, minHeight: mobile ? 40 : 44, padding: "6px 10px", borderRadius: 12, background: i % 2 ? "#fff" : C.row }}>
              <span style={{ width: 22, fontSize: 11.5, fontWeight: 800, color: C.muted2, flex: "none" }}>{i + 1}.</span>
              <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 1 }}>
                <span style={{ fontSize: mobile ? 13 : 14, color: C.ink2 }}><strong style={{ color: C.navy, fontWeight: 800 }}>{kg(it.grams)} KILO</strong> · {it.name}</span>
                {it.note && <span style={{ fontSize: 11, fontWeight: 600, color: C.orange7 }}>{it.note}</span>}
              </span>
            </div>
          ))}
        </div>
      )}
      {onOpenCalc && <button onClick={() => onOpenCalc(panId)} style={{ height: 42, borderRadius: 12, border: `1.5px solid ${C.orange}`, background: "#fff", color: C.orange, fontWeight: 800, fontSize: 13, cursor: "pointer" }}>Órdenes, tandas y fórmula: abrir la Calculadora de Masas</button>}
    </div>
  );
}
