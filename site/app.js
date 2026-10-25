// Arranque, estado global y navegación de la página.
import { dibujarArbol } from "./js/tree.js";
import * as trace from "./js/trace.js";
import * as qm from "./js/qm.js";
import * as truth from "./js/truth.js";
import * as collection from "./js/collection.js";
import * as code from "./js/code.js";

const CONSULTAS_DEMO = [
  "(R AND S) OR (R AND NOT S)",
  "NOT (NOT A OR NOT B) OR (A AND B AND C)",
  "python AND (remoto OR híbrido) AND NOT senior",
  "(python AND remoto) OR (python AND híbrido) OR (python AND presencial)",
  "NOT (python OR java) AND NOT (NOT sql)",
  "python OR (python AND sql)",
];

const estado = {
  pyodide: null,
  apiFn: null,
  arbolSimpleFn: null,
  modoRespaldo: false,
  ejemplosRespaldo: null,
  datosActuales: null,
  consultaActual: "",
};

const dom = {};

function el(id) {
  return document.getElementById(id);
}

function cachearDom() {
  [
    "form-consulta", "campo-consulta", "boton-optimizar", "selector-ejemplos",
    "caja-error", "estado-pyodide", "punto-estado", "texto-estado",
    "tarjeta-resumen", "resumen-original", "resumen-final", "resumen-l0", "resumen-l1",
    "resumen-ahorro", "resumen-equivalente",
    "fichas-tokens", "arbol-original", "arbol-original-preview",
    "campo-miniejercicio", "error-miniejercicio", "arbol-miniejercicio", "arbol-miniejercicio-preview",
    "diagrama-flujo", "glosario", "glosario-filtro",
    "boton-presentar", "barra-presentacion", "barra-presentacion-relleno", "numero-diapositiva",
    "selector-tema",
  ].forEach((id) => (dom[id] = el(id)));
}

// ----------------------------------------------------------------------
// Tema claro / oscuro / según el sistema
// ----------------------------------------------------------------------
function iniciarSelectorTema() {
  const botones = Array.from(dom["selector-tema"].querySelectorAll("button"));
  const actual = () => {
    const guardado = localStorage.getItem("tema");
    if (guardado === "claro") return "claro";
    if (guardado === "oscuro") return "oscuro";
    return "auto";
  };
  const aplicar = (tema) => {
    if (tema === "claro") {
      document.documentElement.setAttribute("data-theme", "light");
      localStorage.setItem("tema", "claro");
    } else if (tema === "oscuro") {
      document.documentElement.setAttribute("data-theme", "dark");
      localStorage.setItem("tema", "oscuro");
    } else {
      document.documentElement.removeAttribute("data-theme");
      localStorage.removeItem("tema");
    }
    botones.forEach((b) => b.setAttribute("aria-checked", String(b.dataset.tema === tema)));
  };
  botones.forEach((b) => b.addEventListener("click", () => aplicar(b.dataset.tema)));
  aplicar(actual());
}

// ----------------------------------------------------------------------
// Carga de Pyodide
// ----------------------------------------------------------------------
async function cargarPyodide() {
  try {
    const py = await loadPyodide();
    for (const f of ["optimizador_booleano.py", "api.py"]) {
      py.FS.writeFile(f, await (await fetch(`py/${f}`)).text());
    }
    py.runPython("import api");
    const api = py.pyimport("api");
    estado.pyodide = py;
    estado.apiFn = (consulta, n, semilla) => JSON.parse(api.api(consulta, n, semilla));
    estado.arbolSimpleFn = (consulta) => JSON.parse(api.arbol_simple(consulta));
    marcarEstado("ok", "Python (Pyodide) listo: el código real ya corre en tu navegador.");
  } catch (err) {
    console.error("No se pudo cargar Pyodide:", err);
    await activarModoRespaldo();
  }
}

async function activarModoRespaldo() {
  estado.modoRespaldo = true;
  try {
    const resp = await fetch("data/ejemplos.json");
    estado.ejemplosRespaldo = await resp.json();
    marcarEstado(
      "error",
      "No se pudo cargar Pyodide: se muestran resultados precalculados de los 6 ejemplos. No es posible escribir una consulta nueva."
    );
    dom["campo-consulta"].disabled = true;
    dom["campo-miniejercicio"].disabled = true;
  } catch (err) {
    marcarEstado("error", "No se pudo cargar Pyodide ni el respaldo sin conexión. Recarga la página.");
  }
}

function marcarEstado(clase, texto) {
  dom["punto-estado"].className = `punto-estado ${clase}`;
  dom["texto-estado"].textContent = texto;
}

// ----------------------------------------------------------------------
// Ejecutar una consulta
// ----------------------------------------------------------------------
function ejecutarConsulta(consultaTexto, n = 1000, semilla = 2026) {
  mostrarError("");
  let r;
  if (estado.modoRespaldo) {
    r = estado.ejemplosRespaldo[consultaTexto];
    if (!r) {
      mostrarError(
        "Sin Pyodide solo se pueden ver los 6 ejemplos predefinidos del menú. Elige uno de la lista."
      );
      return;
    }
  } else {
    try {
      r = estado.apiFn(consultaTexto, n, semilla);
    } catch (err) {
      mostrarError(`Error inesperado al ejecutar Python: ${err}`);
      return;
    }
  }
  if (!r.ok) {
    mostrarError(r.mensaje || "La consulta no es válida.");
    return;
  }
  estado.consultaActual = consultaTexto;
  estado.datosActuales = r.datos;
  renderTodo(r.datos);
}

function mostrarError(mensaje) {
  dom["caja-error"].textContent = mensaje;
}

// ----------------------------------------------------------------------
// Render de cada sección
// ----------------------------------------------------------------------
function renderTodo(datos) {
  dom["tarjeta-resumen"].hidden = false;
  renderResumen(datos);
  renderTokensYArbol(datos);
  trace.cargar(datos);
  qm.cargar(datos);
  truth.cargar(datos);
  collection.cargar(datos);
  renderGlosario(datos);
  actualizarDiagramaFlujo(true);
}

function renderResumen(datos) {
  dom["resumen-original"].textContent = datos.original.texto;
  dom["resumen-final"].textContent = datos.final.texto;
  dom["resumen-l0"].textContent = String(datos.original.literales);
  dom["resumen-l1"].textContent = String(datos.final.literales);
  dom["resumen-ahorro"].textContent = `${datos.coleccion.ahorro_peor_caso_pct} %`;
  const marca = dom["resumen-equivalente"];
  if (datos.equivalencia) {
    marca.textContent = datos.equivalencia.equivalentes ? "✔ equivalentes" : "✘ NO equivalentes";
    marca.className = `marca-equivalente ${datos.equivalencia.equivalentes ? "si" : "no"}`;
  } else {
    marca.textContent = "sin verificar (> 10 variables)";
    marca.className = "marca-equivalente";
  }
}

function renderTokensYArbol(datos) {
  dom["fichas-tokens"].innerHTML = datos.tokens
    .map((t) => {
      const clase = t.tipo === "(" || t.tipo === ")" ? "paren" : t.tipo;
      return `<span class="ficha ${clase}">${t.valor}</span>`;
    })
    .join("");
  dibujarArbol(dom["arbol-original"], datos.original.arbol, {
    previsualizacion: dom["arbol-original-preview"],
  });
}

function renderGlosario(datos) {
  const n = datos.variables.length;
  const terminos = [
    { simbolo: "p₁, …, pₙ", nombre: "Variables proposicionales", descripcion: "Cada término de búsqueda es una variable: «¿el documento contiene p?».", ejemplo: `En esta consulta: ${datos.variables.join(", ") || "—"} (n = ${n}).` },
    { simbolo: "n", nombre: "Número de variables", descripcion: "Cantidad de términos distintos en la consulta.", ejemplo: `n = ${n} → la tabla de verdad tiene 2^${n} = ${2 ** n} filas.` },
    { simbolo: "∧ ∨ ¬", nombre: "Conjunción, disyunción, negación", descripcion: "AND, OR y NOT de la lógica proposicional.", ejemplo: `Fórmula actual: ${datos.original.texto}` },
    { simbolo: "U", nombre: "Universo de asignaciones", descripcion: "El conjunto de las 2ⁿ formas posibles de asignar verdadero/falso a las variables.", ejemplo: `|U| = 2^${n} = ${2 ** n}.` },
    { simbolo: "Dᵢ", nombre: "Documento i", descripcion: "Cada oferta de empleo de la colección, vista como un conjunto de términos.", ejemplo: `N = ${datos.coleccion.N} documentos en la medición actual.` },
    { simbolo: "N", nombre: "Tamaño de la colección", descripcion: "Número de documentos sobre los que se ejecuta la consulta.", ejemplo: `N = ${datos.coleccion.N}.` },
    { simbolo: "L", nombre: "Literales", descripcion: "Número de apariciones de variables (negadas o no) en la fórmula.", ejemplo: `L₀ = ${datos.original.literales} → L₁ = ${datos.final.literales}.` },
    { simbolo: "C = N × L", nombre: "Peor caso", descripcion: "Comparaciones si se evaluara cada literal en cada documento, sin cortocircuito.", ejemplo: `C₀ = ${datos.coleccion.peor_caso_antes} → C₁ = ${datos.coleccion.peor_caso_despues}.` },
    { simbolo: "R(φ)", nombre: "Comparaciones reales", descripcion: "Comparaciones que realmente se hacen, aprovechando el cortocircuito de AND/OR.", ejemplo: `R(φ₀) = ${datos.coleccion.reales_antes} → R(φ₁) = ${datos.coleccion.reales_despues}.` },
  ];
  dom.glosario.innerHTML = terminos
    .map(
      (t) => `<div class="panel glosario-tarjeta" data-busqueda="${(t.simbolo + " " + t.nombre).toLowerCase()}">
        <dt class="simbolo">${t.simbolo}</dt>
        <dd><strong>${t.nombre}.</strong> ${t.descripcion}</dd>
        <p class="glosario-ejemplo">${t.ejemplo}</p>
      </div>`
    )
    .join("");
}

function filtrarGlosario() {
  const q = dom["glosario-filtro"].value.trim().toLowerCase();
  dom.glosario.querySelectorAll(".glosario-tarjeta").forEach((tarjeta) => {
    tarjeta.style.display = tarjeta.dataset.busqueda.includes(q) ? "" : "none";
  });
}

// ----------------------------------------------------------------------
// Mini-ejercicio de precedencia (sección 1)
// ----------------------------------------------------------------------
let temporizadorMini = null;
function ejecutarMiniEjercicio() {
  const texto = dom["campo-miniejercicio"].value.trim();
  dom["error-miniejercicio"].textContent = "";
  if (!texto) {
    dibujarArbol(dom["arbol-miniejercicio"], null);
    return;
  }
  let r;
  if (estado.modoRespaldo) {
    dom["error-miniejercicio"].textContent = "No disponible sin Pyodide.";
    return;
  }
  try {
    r = estado.arbolSimpleFn(texto);
  } catch (err) {
    dom["error-miniejercicio"].textContent = `Error inesperado: ${err}`;
    return;
  }
  if (!r.ok) {
    dom["error-miniejercicio"].textContent = r.mensaje;
    return;
  }
  dibujarArbol(dom["arbol-miniejercicio"], r.datos.arbol, {
    previsualizacion: dom["arbol-miniejercicio-preview"],
  });
}

// ----------------------------------------------------------------------
// Diagrama de flujo (sección 7)
// ----------------------------------------------------------------------
const NODOS_FLUJO = [
  { id: "entrada", texto: "Entrada: consulta de texto", tipo: "io", seccion: "0" },
  { id: "sintaxis", texto: "¿Sintaxis válida?", tipo: "decision", seccion: "1" },
  { id: "ast", texto: "Árbol lógico (AST)", tipo: "proceso", seccion: "1" },
  { id: "leyes", texto: "Aplicar leyes del álgebra de Boole", tipo: "proceso", seccion: "2" },
  { id: "qm", texto: "Quine–McCluskey (≤10 variables)", tipo: "proceso", seccion: "3" },
  { id: "elegir", texto: "Elegir la versión con menos literales", tipo: "decision", seccion: "3" },
  { id: "verificar", texto: "Verificar equivalencia (tabla de verdad)", tipo: "proceso", seccion: "4" },
  { id: "medir", texto: "Medir sobre la colección de ofertas", tipo: "proceso", seccion: "5" },
  { id: "salida", texto: "Salida: consulta optimizada", tipo: "io", seccion: "0" },
];

function construirDiagramaFlujo() {
  dom["diagrama-flujo"].innerHTML = NODOS_FLUJO.map(
    (n, i) =>
      `<button type="button" class="nodo-flujo ${n.tipo}" data-id="${n.id}" data-seccion="${n.seccion}">${n.texto}</button>` +
      (i < NODOS_FLUJO.length - 1 ? '<span class="flecha-flujo" aria-hidden="true">→</span>' : "")
  ).join("");
  dom["diagrama-flujo"].querySelectorAll(".nodo-flujo").forEach((b) => {
    b.addEventListener("click", () => {
      document.getElementById(`seccion-${b.dataset.seccion}`).scrollIntoView({ behavior: "smooth" });
    });
  });
}

function actualizarDiagramaFlujo(exito) {
  const activos = exito
    ? NODOS_FLUJO.map((n) => n.id)
    : ["entrada", "sintaxis"];
  dom["diagrama-flujo"].querySelectorAll(".nodo-flujo").forEach((b) => {
    b.classList.toggle("activo", activos.includes(b.dataset.id));
  });
}

// ----------------------------------------------------------------------
// Navegación lateral: resaltar sección visible
// ----------------------------------------------------------------------
function iniciarNavegacionActiva() {
  const enlaces = Array.from(document.querySelectorAll(".nav-lateral a"));
  const secciones = enlaces.map((a) => document.getElementById(a.getAttribute("href").slice(1)));
  if (!("IntersectionObserver" in window)) return;
  const observer = new IntersectionObserver(
    (entradas) => {
      entradas.forEach((entrada) => {
        if (!entrada.isIntersecting) return;
        const idx = secciones.indexOf(entrada.target);
        enlaces.forEach((a, i) => a.classList.toggle("activo", i === idx));
      });
    },
    { rootMargin: "-40% 0px -50% 0px" }
  );
  secciones.forEach((s) => s && observer.observe(s));
}

// ----------------------------------------------------------------------
// Modo presentación
// ----------------------------------------------------------------------
let presentando = false;
let diapositivaActual = 0;
function obtenerSecciones() {
  return Array.from(document.querySelectorAll("main.contenido > section.seccion"));
}

function alternarPresentacion() {
  presentando = !presentando;
  const app = document.getElementById("app");
  app.classList.toggle("presentando", presentando);
  dom["boton-presentar"].setAttribute("aria-pressed", String(presentando));
  dom["barra-presentacion"].hidden = !presentando;
  dom["numero-diapositiva"].hidden = !presentando;
  if (presentando) {
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
    // El scroll de la página (no el de la diapositiva) queda donde el
    // usuario lo dejó al navegar normalmente; si no se reinicia aquí, la
    // primera diapositiva aparece desplazada y se ve cortada por arriba.
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    diapositivaActual = 0;
    mostrarDiapositiva(0);
  } else {
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  }
}

function mostrarDiapositiva(i) {
  const secciones = obtenerSecciones();
  diapositivaActual = Math.max(0, Math.min(secciones.length - 1, i));
  secciones.forEach((s, idx) => s.classList.toggle("diapositiva-activa", idx === diapositivaActual));
  dom["barra-presentacion-relleno"].style.width = `${(100 * (diapositivaActual + 1)) / secciones.length}%`;
  dom["numero-diapositiva"].textContent = `${diapositivaActual + 1} / ${secciones.length}`;

  if (presentando) window.scrollTo(0, 0);
  const activa = secciones[diapositivaActual];
  activa.scrollTop = 0;
  // Si el contenido no cabe en una pantalla, ancla arriba en vez de
  // centrar (si no, el principio de la diapositiva queda por encima del
  // borde visible y parece "cargado a la izquierda/arriba").
  requestAnimationFrame(() => {
    activa.classList.toggle("diapositiva-larga", activa.scrollHeight > activa.clientHeight + 4);
  });
}

function manejarTecladoPresentacion(ev) {
  if (!presentando) return;
  if (ev.key === "ArrowRight") mostrarDiapositiva(diapositivaActual + 1);
  if (ev.key === "ArrowLeft") mostrarDiapositiva(diapositivaActual - 1);
  if (ev.key === "Escape") alternarPresentacion();
}

// ----------------------------------------------------------------------
// Arranque
// ----------------------------------------------------------------------
function debounce(fn, ms) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

function init() {
  cachearDom();
  trace.init();
  qm.init();
  truth.init();
  collection.init((n, semilla) => ejecutarConsulta(estado.consultaActual, n, semilla));
  qm.onEjemploConsenso((consulta) => {
    dom["campo-consulta"].value = consulta;
    ejecutarConsulta(consulta);
  });
  code.init();
  construirDiagramaFlujo();
  iniciarNavegacionActiva();
  iniciarSelectorTema();

  dom["form-consulta"].addEventListener("submit", (ev) => {
    ev.preventDefault();
    const texto = dom["campo-consulta"].value.trim();
    if (!texto) {
      mostrarError("Escribe una consulta (no puede estar vacía).");
      return;
    }
    ejecutarConsulta(texto);
  });

  dom["selector-ejemplos"].addEventListener("change", (ev) => {
    const valor = ev.target.value;
    if (!valor) return;
    dom["campo-consulta"].value = valor;
    ejecutarConsulta(valor);
  });

  dom["campo-miniejercicio"].addEventListener("input", debounce(ejecutarMiniEjercicio, 250));

  dom["glosario-filtro"].addEventListener("input", filtrarGlosario);

  dom["boton-presentar"].addEventListener("click", alternarPresentacion);
  document.addEventListener("keydown", manejarTecladoPresentacion);
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && presentando) alternarPresentacion();
  });

  marcarEstado("cargando", "Cargando el entorno de Python en el navegador…");
  cargarPyodide().then(() => {
    ejecutarConsulta(CONSULTAS_DEMO[2]);
    dom["campo-consulta"].value = CONSULTAS_DEMO[2];
  });
}

document.addEventListener("DOMContentLoaded", init);
