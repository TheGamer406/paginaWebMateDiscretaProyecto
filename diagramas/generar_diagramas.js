#!/usr/bin/env node
/*
 * Genera los cuatro diagramas de flujo del optimizador como SVG editables.
 *
 *   node diagramas/generar_diagramas.js      -> diagramas/fig*.svg
 *   node diagramas/renderizar_png.js         -> site/assets/fig*.png (requiere Playwright)
 *
 * Cada figura se describe con nodos (forma, centro, tamaño, líneas de texto) y
 * flechas ortogonales (puerto de salida, puntos intermedios, puerto de llegada).
 * Los pasos corresponden 1:1 a funciones reales de optimizador_booleano.py.
 *
 * Símbolos (ISO 5807 / ANSI):
 *   inicio/fin  -> óvalo (terminal)       proceso     -> rectángulo
 *   decisión    -> rombo                  entrada/salida -> paralelogramo
 *   subproceso  -> rectángulo con barras laterales (proceso predefinido, se detalla en otra figura)
 */
const fs = require("fs");
const path = require("path");

const FUENTE = "DejaVu Sans, Arial, Helvetica, sans-serif";
const TAM = 17;            // tamaño de letra de los nodos
const INTERLINEA = 21;
const COLORES = {
  terminal: { borde: "#333333", relleno: "#eeeeee" },
  proceso: { borde: "#1f4e9c", relleno: "#eaf0fa" },
  subproceso: { borde: "#1f4e9c", relleno: "#dbe6f7" },
  decision: { borde: "#b7791f", relleno: "#fdf3df" },
  es: { borde: "#0e7490", relleno: "#e3f3f6" },
  error: { borde: "#c53030", relleno: "#fbe9e9" },
};
const SESGO = 16; // inclinación del paralelogramo

function esc(t) {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function puerto(n, lado) {
  const { cx, cy, w, h, forma } = n;
  const dx = forma === "es" ? w / 2 - SESGO / 2 : w / 2;
  return {
    t: [cx, cy - h / 2],
    b: [cx, cy + h / 2],
    l: [cx - dx, cy],
    r: [cx + dx, cy],
  }[lado];
}

function dibujarNodo(n) {
  const { cx, cy, w, h, forma } = n;
  const c = n.error ? COLORES.error : COLORES[forma];
  const x = cx - w / 2, y = cy - h / 2;
  const est = `fill="${c.relleno}" stroke="${c.borde}" stroke-width="2.2"`;
  let s = "";
  if (forma === "terminal") {
    s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" ${est}/>`;
  } else if (forma === "proceso") {
    s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" ${est}/>`;
  } else if (forma === "subproceso") {
    s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" ${est}/>`;
    s += `<line x1="${x + 11}" y1="${y}" x2="${x + 11}" y2="${y + h}" stroke="${c.borde}" stroke-width="2"/>`;
    s += `<line x1="${x + w - 11}" y1="${y}" x2="${x + w - 11}" y2="${y + h}" stroke="${c.borde}" stroke-width="2"/>`;
  } else if (forma === "decision") {
    s += `<polygon points="${cx},${y} ${x + w},${cy} ${cx},${y + h} ${x},${cy}" ${est}/>`;
  } else if (forma === "es") {
    s += `<polygon points="${x + SESGO},${y} ${x + w},${y} ${x + w - SESGO},${y + h} ${x},${y + h}" ${est}/>`;
  }
  const lineas = n.texto;
  const y0 = cy - ((lineas.length - 1) * INTERLINEA) / 2;
  lineas.forEach((l, i) => {
    const negrita = forma === "terminal" || (n.negrita && i === 0);
    s += `<text x="${cx}" y="${y0 + i * INTERLINEA}" text-anchor="middle" dominant-baseline="central" ` +
      `font-size="${TAM}"${negrita ? ' font-weight="bold"' : ""}>${esc(l)}</text>`;
  });
  return s;
}

function dibujarFlecha(nodos, f) {
  const a = nodos[f.de], b = nodos[f.a];
  const p0 = puerto(a, f.sale), p1 = puerto(b, f.entra);
  const pts = f.sinPunta ? [p0, ...f.via] : [p0, ...(f.via || []), p1];
  const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0]},${p[1]}`).join(" ");
  let s = `<path d="${d}" fill="none" stroke="#222" stroke-width="2"${f.sinPunta ? "" : ' marker-end="url(#punta)"'}/>`;
  if (f.etiqueta) {
    // la etiqueta va junto al punto de salida, a un lado del primer tramo
    const [x, y] = p0;
    const off = { b: [12, 16, "start"], r: [8, -9, "start"], l: [-8, -9, "end"], t: [12, -14, "start"] }[f.sale];
    s += `<text x="${x + off[0]}" y="${y + off[1]}" text-anchor="${off[2]}" font-size="${TAM - 1}" font-weight="bold" fill="#222">${f.etiqueta}</text>`;
  }
  return s;
}

function figura({ ancho, alto, nodos, flechas, notas = [] }) {
  let cuerpo = "";
  for (const f of flechas) cuerpo += dibujarFlecha(nodos, f) + "\n";
  for (const id in nodos) cuerpo += dibujarNodo(nodos[id]) + "\n";
  for (const n of notas) cuerpo += n + "\n";
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}" font-family="${FUENTE}" fill="#1a1a1a">
<defs><marker id="punta" viewBox="0 0 10 10" refX="9.5" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="M0,0 L10,5 L0,10 z" fill="#222"/></marker></defs>
<rect width="100%" height="100%" fill="#ffffff"/>
${cuerpo}</svg>
`;
}

// Atajo para declarar nodos
const N = (forma, cx, cy, w, h, ...texto) => ({ forma, cx, cy, w, h, texto });

// ---------------------------------------------------------------------------
// Figura 1. Flujo principal: main() -> optimizar() -> imprimir_reporte()
// ---------------------------------------------------------------------------
function fig1() {
  const X = 400, D = 680, I = 125; // columnas: principal, derecha, izquierda
  const n = {
    ini: N("terminal", X, 38, 150, 46, "Inicio"),
    leer: N("es", X, 112, 300, 54, "Leer la consulta (texto)"),
    sint: N("proceso", X, 196, 340, 64, "Tokenizar y analizar la sintaxis", "(precedencia ¬ > ∧ > ∨)"),
    dSint: N("decision", X, 302, 230, 100, "¿Sintaxis", "válida?"),
    errS: N("es", D, 302, 230, 64, "Mostrar error", "de sintaxis"),
    finS: N("terminal", D, 392, 110, 44, "Fin"),
    ast: N("proceso", X, 408, 340, 64, "Construir el árbol lógico (AST);", "contar variables n y literales L₀"),
    leyes: N("subproceso", X, 500, 340, 64, "Aplicar leyes de Boole hasta", "punto fijo (Figura 2)"),
    dN: N("decision", X, 606, 200, 100, "¿n ≤ 10?"),
    aviso: N("proceso", D, 606, 230, 82, "Aviso: sin QM ni", "tabla de verdad;", "final = algebraica"),
    qm: N("subproceso", X, 712, 340, 64, "Forma normal disyuntiva mínima", "con Quine–McCluskey (Figura 3)"),
    dL: N("decision", X, 826, 270, 116, "¿L de QM <", "L algebraica?"),
    selAlg: N("proceso", I, 826, 200, 64, "final = forma", "algebraica"),
    selQM: N("proceso", X, 938, 300, 52, "final = FND mínima factorizada"),
    verif: N("subproceso", X, 1034, 340, 64, "Verificar equivalencia con", "tabla de verdad (Figura 4)"),
    dEq: N("decision", X, 1142, 230, 100, "¿Equivalentes?"),
    errE: N("es", I, 1142, 200, 64, "Informar", "error interno"),
    finE: N("terminal", I, 1232, 110, 44, "Fin"),
    medir: N("proceso", X, 1252, 340, 84, "Medir en N = 1000 ofertas:", "peor caso C = N × L y", "comparaciones reales"),
    salida: N("es", X, 1364, 340, 64, "Mostrar consulta optimizada,", "traza, tabla y ahorro"),
    fin: N("terminal", X, 1446, 150, 46, "Fin"),
  };
  n.errS.error = true; n.errE.error = true;
  const f = [
    { de: "ini", sale: "b", a: "leer", entra: "t" },
    { de: "leer", sale: "b", a: "sint", entra: "t" },
    { de: "sint", sale: "b", a: "dSint", entra: "t" },
    { de: "dSint", sale: "r", a: "errS", entra: "l", etiqueta: "No" },
    { de: "errS", sale: "b", a: "finS", entra: "t" },
    { de: "dSint", sale: "b", a: "ast", entra: "t", etiqueta: "Sí" },
    { de: "ast", sale: "b", a: "leyes", entra: "t" },
    { de: "leyes", sale: "b", a: "dN", entra: "t" },
    { de: "dN", sale: "r", a: "aviso", entra: "l", etiqueta: "No" },
    { de: "aviso", sale: "b", a: "medir", entra: "r", via: [[D, 1252]] },
    { de: "dN", sale: "b", a: "qm", entra: "t", etiqueta: "Sí" },
    { de: "qm", sale: "b", a: "dL", entra: "t" },
    { de: "dL", sale: "b", a: "selQM", entra: "t", etiqueta: "Sí" },
    { de: "dL", sale: "l", a: "selAlg", entra: "r", etiqueta: "No" },
    { de: "selAlg", sale: "b", a: "verif", entra: "t", via: [[I, 984], [X, 984]] },
    { de: "selQM", sale: "b", a: "verif", entra: "t" },
    { de: "verif", sale: "b", a: "dEq", entra: "t" },
    { de: "dEq", sale: "l", a: "errE", entra: "r", etiqueta: "No" },
    { de: "errE", sale: "b", a: "finE", entra: "t" },
    { de: "dEq", sale: "b", a: "medir", entra: "t", etiqueta: "Sí" },
    { de: "medir", sale: "b", a: "salida", entra: "t" },
    { de: "salida", sale: "b", a: "fin", entra: "t" },
  ];
  return figura({ ancho: 820, alto: 1484, nodos: n, flechas: f });
}

// ---------------------------------------------------------------------------
// Figura 2. Simplificación algebraica: simplificar() + _una_vez() + _REGLAS
// ---------------------------------------------------------------------------
function fig2() {
  const X = 330, D = 640;
  const n = {
    ini: N("terminal", X, 38, 150, 46, "Inicio"),
    ent: N("es", X, 112, 330, 54, "Recibir el árbol lógico φ"),
    raiz: N("proceso", X, 198, 360, 64, "Recorrer el árbol desde la raíz,", "hijos antes que el padre"),
    nodo: N("proceso", X, 292, 360, 64, "Tomar el siguiente nodo y probar", "las leyes 1 a 10 en orden"),
    dLey: N("decision", X, 410, 260, 116, "¿Alguna ley", "aplica?"),
    dQueda: N("decision", X, 548, 260, 104, "¿Quedan", "nodos?"),
    fijo: N("es", X, 656, 360, 64, "Punto fijo: devolver la fórmula", "simplificada y la traza"),
    fin: N("terminal", X, 742, 150, 46, "Fin"),
    reemp: N("proceso", D, 410, 300, 84, "Reemplazar el nodo por", "su forma equivalente;", "anotar ley, antes ⇒ después"),
    dTope: N("decision", D, 548, 250, 104, "¿Se llegó a", "1000 pasos?"),
    errT: N("es", D, 656, 230, 64, "Error: sin", "convergencia"),
    finT: N("terminal", D, 742, 110, 44, "Fin"),
  };
  n.errT.error = true;
  const f = [
    { de: "ini", sale: "b", a: "ent", entra: "t" },
    { de: "ent", sale: "b", a: "raiz", entra: "t" },
    { de: "raiz", sale: "b", a: "nodo", entra: "t" },
    { de: "nodo", sale: "b", a: "dLey", entra: "t" },
    { de: "dLey", sale: "r", a: "reemp", entra: "l", etiqueta: "Sí" },
    { de: "dLey", sale: "b", a: "dQueda", entra: "t", etiqueta: "No" },
    { de: "dQueda", sale: "l", a: "nodo", entra: "l", etiqueta: "Sí", via: [[110, 548], [110, 292]] },
    { de: "dQueda", sale: "b", a: "fijo", entra: "t", etiqueta: "No" },
    { de: "fijo", sale: "b", a: "fin", entra: "t" },
    { de: "reemp", sale: "b", a: "dTope", entra: "t" },
    { de: "dTope", sale: "b", a: "errT", entra: "t", etiqueta: "Sí" },
    { de: "errT", sale: "b", a: "finT", entra: "t" },
    { de: "dTope", sale: "r", a: "raiz", entra: "r", etiqueta: "No", via: [[830, 548], [830, 198]] },
  ];
  // Recuadro con las leyes, en el orden real de _REGLAS
  const leyes = ["1. Doble negación", "2. Negación de constante", "3. De Morgan", "4. Asociativa",
    "5. Dominación", "6. Identidad", "7. Idempotencia", "8. Complemento", "9. Absorción",
    "10. Distributiva (factor común)"];
  const bx = 870, by = 150, bw = 330, lh = 27;
  let nota = `<rect x="${bx}" y="${by}" width="${bw}" height="${52 + leyes.length * lh}" rx="6" fill="#ffffff" stroke="#888" stroke-width="1.5" stroke-dasharray="6 4"/>`;
  nota += `<text x="${bx + 16}" y="${by + 30}" font-size="${TAM}" font-weight="bold">Orden de prueba de las leyes</text>`;
  leyes.forEach((l, i) => {
    nota += `<text x="${bx + 20}" y="${by + 62 + i * lh}" font-size="${TAM - 1}">${esc(l)}</text>`;
  });
  return figura({ ancho: 1220, alto: 780, nodos: n, flechas: f, notas: [nota] });
}

// ---------------------------------------------------------------------------
// Figura 3. Quine–McCluskey: forma_minima_qm() + quine_mccluskey() + _petrick()
// ---------------------------------------------------------------------------
function fig3() {
  const X = 380, D = 720;
  const n = {
    ini: N("terminal", X, 38, 150, 46, "Inicio"),
    mint: N("proceso", X, 118, 380, 64, "Evaluar φ en las 2ⁿ filas; listar", "los minterminos en binario"),
    dCero: N("decision", X, 226, 250, 100, "¿Ningún", "mintermino?"),
    cero: N("es", D, 226, 230, 54, "FND = 0"),
    dTodos: N("decision", X, 344, 250, 100, "¿Son los 2ⁿ?"),
    uno: N("es", D, 344, 230, 54, "FND = 1"),
    grupos: N("proceso", X, 452, 380, 64, "Agrupar los implicantes", "por número de unos"),
    comb: N("proceso", X, 546, 380, 64, "Combinar grupos vecinos que", "difieren en un bit (bit → «-»)"),
    primos: N("proceso", X, 640, 380, 64, "Los que no se combinaron", "son implicantes primos"),
    dNuevos: N("decision", X, 752, 270, 104, "¿Se formaron", "implicantes nuevos?"),
    esen: N("proceso", X, 866, 380, 64, "Tabla de cobertura: tomar los", "primos esenciales"),
    dFalta: N("decision", X, 978, 270, 104, "¿Quedan", "minterminos?"),
    petrick: N("proceso", D, 978, 260, 84, "Método de Petrick", "(voraz si hay más de", "2000 productos)"),
    fnd: N("proceso", X, 1092, 380, 64, "Construir la FND mínima y", "simplificarla con las leyes"),
    sal: N("es", X, 1180, 330, 54, "Devolver la FND mínima"),
    fin: N("terminal", X, 1258, 150, 46, "Fin"),
  };
  const f = [
    { de: "ini", sale: "b", a: "mint", entra: "t" },
    { de: "mint", sale: "b", a: "dCero", entra: "t" },
    { de: "dCero", sale: "r", a: "cero", entra: "l", etiqueta: "Sí" },
    { de: "dCero", sale: "b", a: "dTodos", entra: "t", etiqueta: "No" },
    { de: "dTodos", sale: "r", a: "uno", entra: "l", etiqueta: "Sí" },
    { de: "dTodos", sale: "b", a: "grupos", entra: "t", etiqueta: "No" },
    { de: "grupos", sale: "b", a: "comb", entra: "t" },
    { de: "comb", sale: "b", a: "primos", entra: "t" },
    { de: "primos", sale: "b", a: "dNuevos", entra: "t" },
    { de: "dNuevos", sale: "l", a: "grupos", entra: "l", etiqueta: "Sí", via: [[130, 752], [130, 452]] },
    { de: "dNuevos", sale: "b", a: "esen", entra: "t", etiqueta: "No" },
    { de: "esen", sale: "b", a: "dFalta", entra: "t" },
    { de: "dFalta", sale: "r", a: "petrick", entra: "l", etiqueta: "Sí" },
    { de: "petrick", sale: "b", a: "fnd", entra: "r", via: [[D, 1092]] },
    { de: "dFalta", sale: "b", a: "fnd", entra: "t", etiqueta: "No" },
    { de: "fnd", sale: "b", a: "sal", entra: "t" },
    { de: "sal", sale: "b", a: "fin", entra: "t" },
    // FND = 0 y FND = 1 terminan junto con el resto
    { de: "cero", sale: "r", a: "fin", entra: "r", via: [[900, 226], [900, 1258]] },
    { de: "uno", sale: "r", a: "fin", entra: "r", via: [[900, 344]], sinPunta: true },
  ];
  return figura({ ancho: 960, alto: 1296, nodos: n, flechas: f });
}

// ---------------------------------------------------------------------------
// Figura 4. Verificación de equivalencia: verificar_equivalencia()
// ---------------------------------------------------------------------------
function fig4() {
  const X = 370, D = 720;
  const n = {
    ini: N("terminal", X, 38, 150, 46, "Inicio"),
    ent: N("es", X, 112, 380, 54, "Recibir φ (original) y ψ (optimizada)"),
    vars: N("proceso", X, 196, 380, 64, "Unir las variables de φ y ψ", "(n variables)"),
    dN: N("decision", X, 304, 220, 100, "¿n > 10?"),
    errL: N("es", D, 304, 240, 64, "Error: límite", "de variables"),
    finL: N("terminal", D, 392, 110, 44, "Fin"),
    fila: N("proceso", X, 412, 380, 64, "Tomar la siguiente asignación", "de las 2ⁿ filas"),
    eval: N("proceso", X, 506, 380, 64, "Evaluar φ y ψ con esa", "asignación; guardar la fila"),
    dDif: N("decision", X, 618, 250, 104, "¿φ ≠ ψ?"),
    contra: N("proceso", D, 618, 260, 64, "Guardar el primer", "contraejemplo"),
    dQueda: N("decision", X, 744, 250, 104, "¿Quedan", "filas?"),
    dHay: N("decision", X, 870, 270, 104, "¿Hay", "contraejemplo?"),
    si: N("es", X, 984, 330, 64, "Equivalentes: φ ≡ ψ", "(φ ↔ ψ es tautología)"),
    no: N("es", D, 870, 260, 64, "No equivalentes", "(mostrar contraejemplo)"),
    fin: N("terminal", X, 1068, 150, 46, "Fin"),
  };
  n.errL.error = true; n.no.error = true;
  const f = [
    { de: "ini", sale: "b", a: "ent", entra: "t" },
    { de: "ent", sale: "b", a: "vars", entra: "t" },
    { de: "vars", sale: "b", a: "dN", entra: "t" },
    { de: "dN", sale: "r", a: "errL", entra: "l", etiqueta: "Sí" },
    { de: "errL", sale: "b", a: "finL", entra: "t" },
    { de: "dN", sale: "b", a: "fila", entra: "t", etiqueta: "No" },
    { de: "fila", sale: "b", a: "eval", entra: "t" },
    { de: "eval", sale: "b", a: "dDif", entra: "t" },
    { de: "dDif", sale: "r", a: "contra", entra: "l", etiqueta: "Sí" },
    { de: "contra", sale: "b", a: "dQueda", entra: "r", via: [[D, 744]] },
    { de: "dDif", sale: "b", a: "dQueda", entra: "t", etiqueta: "No" },
    { de: "dQueda", sale: "l", a: "fila", entra: "l", etiqueta: "Sí", via: [[120, 744], [120, 412]] },
    { de: "dQueda", sale: "b", a: "dHay", entra: "t", etiqueta: "No" },
    { de: "dHay", sale: "b", a: "si", entra: "t", etiqueta: "No" },
    { de: "dHay", sale: "r", a: "no", entra: "l", etiqueta: "Sí" },
    { de: "si", sale: "b", a: "fin", entra: "t" },
    { de: "no", sale: "b", a: "fin", entra: "r", via: [[D, 1068]] },
  ];
  return figura({ ancho: 900, alto: 1106, nodos: n, flechas: f });
}

const salida = __dirname;
const figs = {
  fig1_principal: fig1(),
  fig2_leyes: fig2(),
  fig3_quine_mccluskey: fig3(),
  fig4_verificacion: fig4(),
};
for (const [nombre, svg] of Object.entries(figs)) {
  fs.writeFileSync(path.join(salida, `${nombre}.svg`), svg);
  console.log("escrito", nombre + ".svg");
}
