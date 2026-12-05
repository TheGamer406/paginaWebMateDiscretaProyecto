// Sección 2: reproductor paso a paso de la traza de leyes aplicadas.
import { dibujarArbol } from "./tree.js?v=20261205a";

const LEYES = {
  "Conmutativa": { notacion: "A ∧ B ≡ B ∧ A    A ∨ B ≡ B ∨ A", ejemplo: "p ∧ q ≡ q ∧ p" },
  "Asociativa": { notacion: "A ∧ (B ∧ C) ≡ (A ∧ B) ∧ C", ejemplo: "p ∧ (q ∧ r) ≡ p ∧ q ∧ r" },
  "De Morgan": { notacion: "¬(A ∧ B) ≡ ¬A ∨ ¬B    ¬(A ∨ B) ≡ ¬A ∧ ¬B", ejemplo: "¬(p ∧ q) ≡ ¬p ∨ ¬q" },
  "Doble negación": { notacion: "¬¬A ≡ A", ejemplo: "¬¬p ≡ p" },
  "Negación de constante": { notacion: "¬1 ≡ 0    ¬0 ≡ 1", ejemplo: "¬1 ≡ 0" },
  "Absorción": { notacion: "A ∨ (A ∧ B) ≡ A    A ∧ (A ∨ B) ≡ A", ejemplo: "p ∨ (p ∧ q) ≡ p" },
  "Idempotencia": { notacion: "A ∧ A ≡ A    A ∨ A ≡ A", ejemplo: "p ∧ p ≡ p" },
  "Complemento": { notacion: "A ∧ ¬A ≡ 0    A ∨ ¬A ≡ 1", ejemplo: "p ∨ ¬p ≡ 1" },
  "Identidad": { notacion: "A ∧ 1 ≡ A    A ∨ 0 ≡ A", ejemplo: "p ∧ 1 ≡ p" },
  "Dominación": { notacion: "A ∧ 0 ≡ 0    A ∨ 1 ≡ 1", ejemplo: "p ∨ 1 ≡ 1" },
  "Distributiva (factor común)": {
    notacion: "(A ∧ B) ∨ (A ∧ C) ≡ A ∧ (B ∨ C)",
    ejemplo: "(p ∧ q) ∨ (p ∧ r) ≡ p ∧ (q ∨ r)",
  },
};

let dom = {};
let traza = [];
let literalesIniciales = 0;
let pasoActual = 0; // 0 = fórmula original, i = tras el paso i
let temporizador = null;

function el(id) {
  return document.getElementById(id);
}

export function init() {
  dom = {
    reiniciar: el("paso-reiniciar"),
    anterior: el("paso-anterior"),
    reproducir: el("paso-reproducir"),
    siguiente: el("paso-siguiente"),
    contador: el("contador-paso"),
    vacia: el("traza-vacia"),
    pasoLey: el("paso-ley"),
    nombreLey: el("paso-nombre-ley"),
    antes: el("paso-antes"),
    despues: el("paso-despues"),
    expresion: el("paso-expresion"),
    arbol: el("arbol-traza"),
    leyMatematica: el("ley-matematica"),
    lActual: el("traza-l-actual"),
    lInicial: el("traza-l-inicial"),
    barra: el("barra-literales"),
  };

  dom.reiniciar.addEventListener("click", () => irA(0));
  dom.anterior.addEventListener("click", () => irA(pasoActual - 1));
  dom.siguiente.addEventListener("click", () => irA(pasoActual + 1));
  dom.reproducir.addEventListener("click", alternarReproduccion);

  let seccionVisible = false;
  const seccion = document.getElementById("seccion-leyes");
  if ("IntersectionObserver" in window && seccion) {
    new IntersectionObserver(([entrada]) => {
      seccionVisible = entrada.isIntersecting;
    }, { threshold: 0.3 }).observe(seccion);
  }

  document.addEventListener("keydown", (ev) => {
    if (!seccionVisible) return;
    if (document.getElementById("app").classList.contains("presentando")) return; // ↑/↓ lo manejan las diapositivas
    const campo = ev.target.tagName;
    if (campo === "INPUT" || campo === "SELECT" || campo === "TEXTAREA") return;
    if (ev.key === "ArrowRight") irA(pasoActual + 1);
    if (ev.key === "ArrowLeft") irA(pasoActual - 1);
  });
}

export function cargar(datos) {
  detenerReproduccion();
  traza = datos.traza || [];
  literalesIniciales = datos.original.literales;
  pasoActual = 0;
  dom.lInicial.textContent = String(literalesIniciales);
  dom.vacia.hidden = traza.length > 0;
  dom.pasoLey.hidden = traza.length === 0;
  if (traza.length === 0) {
    dom.lActual.textContent = String(literalesIniciales);
    dom.barra.style.width = "0%";
    dom.contador.textContent = "Paso 0 de 0";
    dibujarArbol(dom.arbol, datos.original.arbol);
  } else {
    renderizar(datos);
  }
}

function literalesTrasPaso(n) {
  if (n === 0) return literalesIniciales;
  // L baja solo cuando la ley reduce literales; lo calculamos contando el
  // árbol resultante con la misma lógica que contar_literales en Python.
  return contarLiterales(traza[n - 1].arbol);
}

function contarLiterales(nodo) {
  if (nodo.tipo === "VAR") return 1;
  if (nodo.tipo === "CONST") return 0;
  if (nodo.tipo === "NO") return contarLiterales(nodo.hijos[0]);
  return nodo.hijos.reduce((acc, h) => acc + contarLiterales(h), 0);
}

function irA(n) {
  if (!traza.length) return;
  pasoActual = Math.max(0, Math.min(traza.length, n));
  renderizarActual();
}

let datosActuales = null;

function renderizar(datos) {
  datosActuales = datos;
  renderizarActual();
}

function renderizarActual() {
  if (!datosActuales) return;
  const total = traza.length;
  dom.contador.textContent = `Paso ${pasoActual} de ${total}`;
  dom.anterior.disabled = pasoActual === 0;
  dom.siguiente.disabled = pasoActual === total;

  const lActual = literalesTrasPaso(pasoActual);
  dom.lActual.textContent = String(lActual);
  const pct = literalesIniciales > 0 ? (100 * lActual) / literalesIniciales : 100;
  dom.barra.style.width = `${pct}%`;

  let arbolAMostrar = datosActuales.original.arbol;
  let resaltarTexto = null;

  if (pasoActual === 0) {
    dom.pasoLey.hidden = total === 0;
    if (total > 0) {
      const p = traza[0];
      dom.nombreLey.textContent = "Fórmula original";
      dom.antes.textContent = "";
      dom.despues.textContent = "";
      dom.expresion.textContent = datosActuales.original.texto;
      dom.leyMatematica.innerHTML = "<p>Aún no se ha aplicado ninguna ley.</p>";
    }
  } else {
    const p = traza[pasoActual - 1];
    dom.pasoLey.hidden = false;
    dom.nombreLey.textContent = `Paso ${p.n}: ${p.ley}`;
    dom.antes.textContent = p.antes;
    dom.despues.textContent = p.despues;
    dom.expresion.textContent = p.expresion;
    arbolAMostrar = p.arbol;
    resaltarTexto = p.despues;
    const info = LEYES[p.ley];
    dom.leyMatematica.innerHTML = info
      ? `<strong>${p.ley}:</strong> <span class="simbolo">${info.notacion}</span><br><em>Ejemplo:</em> <span class="simbolo">${info.ejemplo}</span>`
      : `<strong>${p.ley}</strong>`;
  }

  dibujarArbol(dom.arbol, arbolAMostrar, { resaltarTexto });
}

function alternarReproduccion() {
  if (temporizador) {
    detenerReproduccion();
    return;
  }
  dom.reproducir.textContent = "⏸ Pausar";
  temporizador = setInterval(() => {
    if (pasoActual >= traza.length) {
      detenerReproduccion();
      return;
    }
    irA(pasoActual + 1);
  }, 1400);
}

function detenerReproduccion() {
  if (temporizador) {
    clearInterval(temporizador);
    temporizador = null;
  }
  if (dom.reproducir) dom.reproducir.textContent = "▶ Reproducir";
}
