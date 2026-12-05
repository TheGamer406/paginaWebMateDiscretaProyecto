// Arranque, estado global y navegación de la página.
import { dibujarArbol } from "./js/tree.js?v=20261205a";
import * as trace from "./js/trace.js?v=20261205a";
import * as qm from "./js/qm.js?v=20261205a";
import * as truth from "./js/truth.js?v=20261205a";
import * as collection from "./js/collection.js?v=20261205a";
import * as code from "./js/code.js?v=20261205a";

// La demostración arranca con un ejemplo donde se ve el ahorro.
const CONSULTA_INICIAL = "(python AND remoto) OR (python AND híbrido) OR (python AND presencial)";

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
    "form-consulta", "campo-consulta", "boton-optimizar", "ejemplos",
    "caja-error", "estado-pyodide", "punto-estado", "texto-estado",
    "tarjeta-resumen", "resumen-original", "resumen-final", "resumen-l0", "resumen-l1",
    "resumen-ahorro", "resumen-equivalente", "resumen-c0", "resumen-c1", "barra-c0", "barra-c1",
    "cuadros-antes", "cuadros-despues", "casos-prueba", "mando-presentacion", "diapositiva-anterior",
    "diapositiva-siguiente", "salir-presentacion", "ruta-flujo", "visor-figuras", "figuras-pestanas",
    "figura-imagen", "figura-leyenda",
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
      "No se pudo cargar Pyodide: se muestran resultados precalculados de los ejemplos. No es posible escribir una consulta nueva."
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
        "Sin Pyodide solo se pueden ver los ejemplos predefinidos. Elige uno de los botones."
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
  document.querySelectorAll(".consulta-actual").forEach((n) => (n.textContent = estado.consultaActual));
  document.querySelectorAll(".chip-ejemplo").forEach((c) =>
    c.classList.toggle("activa", c.dataset.consulta === estado.consultaActual)
  );
}

function renderResumen(datos) {
  dom["resumen-original"].textContent = datos.original.texto;
  dom["resumen-final"].textContent = datos.final.texto;
  dom["resumen-l0"].textContent = String(datos.original.literales);
  dom["resumen-l1"].textContent = String(datos.final.literales);
  dom["resumen-ahorro"].textContent = `${datos.coleccion.ahorro_peor_caso_pct} %`;
  const c = datos.coleccion;
  dom["resumen-c0"].textContent = String(c.peor_caso_antes);
  dom["resumen-c1"].textContent = String(c.peor_caso_despues);
  dom["barra-c0"].style.width = "100%";
  dom["barra-c1"].style.width = `${c.peor_caso_antes ? (100 * c.peor_caso_despues) / c.peor_caso_antes : 100}%`;
  const cuadro = (cls) => `<span class="cuadro ${cls}"></span>`;
  dom["cuadros-antes"].innerHTML = cuadro("antes").repeat(datos.original.literales);
  dom["cuadros-despues"].innerHTML =
    cuadro("despues").repeat(datos.final.literales) +
    cuadro("quitado").repeat(Math.max(0, datos.original.literales - datos.final.literales));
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
  { id: "entrada", texto: "Entrada: consulta de texto", tipo: "io", seccion: "demo" },
  { id: "sintaxis", texto: "¿Sintaxis válida?", tipo: "decision", seccion: "modelo" },
  { id: "ast", texto: "Árbol lógico (AST)", tipo: "proceso", seccion: "modelo" },
  { id: "leyes", texto: "Aplicar leyes del álgebra de Boole", tipo: "proceso", seccion: "leyes" },
  { id: "qm", texto: "Quine–McCluskey (≤10 variables)", tipo: "proceso", seccion: "qm" },
  { id: "elegir", texto: "Elegir la versión con menos literales", tipo: "decision", seccion: "qm" },
  { id: "verificar", texto: "Verificar equivalencia (tabla de verdad)", tipo: "proceso", seccion: "verdad" },
  { id: "medir", texto: "Medir sobre la colección de ofertas", tipo: "proceso", seccion: "medicion" },
  { id: "salida", texto: "Salida: consulta optimizada", tipo: "io", seccion: "demo" },
];

function construirDiagramaFlujo() {
  dom["diagrama-flujo"].innerHTML = NODOS_FLUJO.map(
    (n, i) =>
      `<button type="button" class="nodo-flujo ${n.tipo}" data-id="${n.id}" data-seccion="${n.seccion}">${n.texto}</button>` +
      (i < NODOS_FLUJO.length - 1 ? '<span class="flecha-flujo" aria-hidden="true">→</span>' : "")
  ).join("");
  dom["diagrama-flujo"].querySelectorAll(".nodo-flujo").forEach((b) => {
    b.addEventListener("click", () => {
      irASeccion(b.dataset.seccion);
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
// Casos de prueba (se calculan en vivo con el mismo programa)
// ----------------------------------------------------------------------
const CASOS_PRUEBA = [
  { titulo: "Caso 1: De Morgan, doble negación y absorción", consulta: "NOT (NOT python OR NOT sql) OR (python AND sql AND remoto)" },
  { titulo: "Caso 2: Quine–McCluskey (teorema del consenso)", consulta: "(sql AND docker) OR (NOT sql AND aws) OR (docker AND aws)" },
];

function escaparHtml(t) {
  return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function renderCasos() {
  const tarjetas = CASOS_PRUEBA.map((caso, i) => {
    let r = null;
    try {
      r = estado.modoRespaldo ? estado.ejemplosRespaldo[caso.consulta] : estado.apiFn(caso.consulta, 1000, 2026);
    } catch (err) {
      console.error(err);
    }
    if (!r || !r.ok) return `<article class="caso panel"><h3>${caso.titulo}</h3><p class="nota">No se pudo calcular este caso.</p></article>`;
    const d = r.datos;
    const c = d.coleccion;
    const leyesAlg = [...new Set(d.traza.map((p) => p.ley))].join(", ");
    const leyes = d.final.metodo === "quine-mccluskey"
      ? `Quine–McCluskey: las leyes solo llegaban a ${d.algebraica.literales} literales`
      : leyesAlg || "ninguna (ya era mínima)";
    const eq = d.equivalencia && d.equivalencia.equivalentes;
    return `<article class="caso panel">
      <h3>${caso.titulo}</h3>
      <dl class="caso-datos">
        <div><dt>Consulta</dt><dd><code>${escaparHtml(d.original.texto)}</code></dd></div>
        <div><dt>Optimizada</dt><dd><code class="bueno">${escaparHtml(d.final.texto)}</code></dd></div>
        <div><dt>Método aplicado</dt><dd>${escaparHtml(leyes)}</dd></div>
      </dl>
      <div class="tarjetas-metricas compactas">
        <div class="metrica"><div class="valor">${d.original.literales} → ${d.final.literales}</div><div class="etiqueta">literales</div></div>
        <div class="metrica"><div class="valor">${c.ahorro_peor_caso_pct} %</div><div class="etiqueta">menos comparaciones (peor caso)</div></div>
        <div class="metrica"><div class="valor">${c.ahorro_real_pct} %</div><div class="etiqueta">menos comparaciones reales</div></div>
        <div class="metrica"><div class="valor marca-equivalente ${eq && c.mismos_resultados ? "si" : "no"}">${eq && c.mismos_resultados ? "✔ sí" : "✘ no"}</div><div class="etiqueta">equivalente, mismos ${c.resultados_antes} resultados</div></div>
      </div>
      <button type="button" class="probar-caso" data-caso="${i}">Probar en la demostración</button>
    </article>`;
  });
  dom["casos-prueba"].innerHTML = tarjetas.join("");
  dom["casos-prueba"].querySelectorAll(".probar-caso").forEach((b) =>
    b.addEventListener("click", () => {
      const consulta = CASOS_PRUEBA[Number(b.dataset.caso)].consulta;
      dom["campo-consulta"].value = consulta;
      ejecutarConsulta(consulta);
      irASeccion("demo");
    })
  );
}

// ----------------------------------------------------------------------
// Visor de diagramas de flujo (solo muestra los que existen en assets/)
// ----------------------------------------------------------------------
const FIGURAS = [
  { archivo: "assets/fig1_principal.png", pestana: "Principal", leyenda: "Flujo principal: de la consulta escrita a la consulta optimizada." },
  { archivo: "assets/fig2_leyes.png", pestana: "Leyes", leyenda: "Simplificación con las leyes del álgebra de Boole." },
  { archivo: "assets/fig3_quine_mccluskey.png", pestana: "Quine–McCluskey", leyenda: "Minimización exacta con Quine–McCluskey." },
  { archivo: "assets/fig4_verificacion.png", pestana: "Verificación", leyenda: "Verificación de equivalencia con la tabla de verdad." },
];

async function iniciarVisorFiguras() {
  const existen = await Promise.all(
    FIGURAS.map(
      (f) =>
        new Promise((resolver) => {
          const img = new Image();
          img.onload = () => resolver(true);
          img.onerror = () => resolver(false);
          img.src = f.archivo;
        })
    )
  );
  const lista = FIGURAS.filter((_, i) => existen[i]);
  if (!lista.length) {
    dom["ruta-flujo"].classList.remove("solo-pagina");
    return;
  }
  dom["visor-figuras"].hidden = false;
  dom["figuras-pestanas"].innerHTML = lista
    .map((f, i) => `<button type="button" role="tab" data-i="${i}" aria-selected="false">${f.pestana}</button>`)
    .join("");
  const mostrar = (i) => {
    const f = lista[i];
    dom["figura-imagen"].src = f.archivo;
    dom["figura-imagen"].alt = `Diagrama de flujo: ${f.leyenda}`;
    dom["figura-leyenda"].textContent = f.leyenda;
    dom["figuras-pestanas"].querySelectorAll("button").forEach((b, idx) => {
      b.classList.toggle("activa", idx === i);
      b.setAttribute("aria-selected", String(idx === i));
    });
  };
  dom["figuras-pestanas"].querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => mostrar(Number(b.dataset.i)))
  );
  dom["figura-imagen"].addEventListener("click", () => dom["figura-imagen"].classList.toggle("ampliada"));
  mostrar(0);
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
        enlaces.forEach((a, i) => {
          a.classList.toggle("activo", i === idx);
          if (i === idx) a.setAttribute("aria-current", "true");
          else a.removeAttribute("aria-current");
        });
      });
    },
    { rootMargin: "-40% 0px -50% 0px" }
  );
  secciones.forEach((s) => s && observer.observe(s));
}

// ----------------------------------------------------------------------
// Modo presentación (una sección = una diapositiva)
// ----------------------------------------------------------------------
let presentando = false;
let diapositivaActual = 0;
function obtenerSecciones() {
  const todas = Array.from(document.querySelectorAll("main.contenido > section.seccion"));
  return presentando ? todas.filter((s) => !s.classList.contains("solo-pagina")) : todas;
}

function irASeccion(nombre) {
  const seccion = document.getElementById(`seccion-${nombre}`);
  if (!seccion) return;
  if (presentando) mostrarDiapositiva(obtenerSecciones().indexOf(seccion));
  else seccion.scrollIntoView({ behavior: "smooth" });
}

function alternarPresentacion() {
  presentando = !presentando;
  const app = document.getElementById("app");
  app.classList.toggle("presentando", presentando);
  document.documentElement.classList.toggle("modo-presentacion", presentando);
  dom["boton-presentar"].setAttribute("aria-pressed", String(presentando));
  dom["barra-presentacion"].hidden = !presentando;
  dom["mando-presentacion"].hidden = !presentando;
  if (presentando) {
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
    window.scrollTo(0, 0);
    mostrarDiapositiva(0);
  } else {
    obtenerSecciones().forEach((s) => s.classList.remove("diapositiva-activa", "diapositiva-larga"));
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  }
}

function mostrarDiapositiva(i) {
  const secciones = obtenerSecciones();
  diapositivaActual = Math.max(0, Math.min(secciones.length - 1, i));
  secciones.forEach((s, idx) => s.classList.toggle("diapositiva-activa", idx === diapositivaActual));
  dom["barra-presentacion-relleno"].style.width = `${(100 * (diapositivaActual + 1)) / secciones.length}%`;
  dom["numero-diapositiva"].textContent = `${diapositivaActual + 1} / ${secciones.length}`;
  dom["diapositiva-anterior"].disabled = diapositivaActual === 0;
  dom["diapositiva-siguiente"].disabled = diapositivaActual === secciones.length - 1;

  window.scrollTo(0, 0);
  const activa = secciones[diapositivaActual];
  activa.scrollTop = 0;
  // Si el contenido no cabe en una pantalla, se ancla arriba y se desplaza dentro de la diapositiva.
  requestAnimationFrame(() => {
    activa.classList.toggle("diapositiva-larga", activa.scrollHeight > activa.clientHeight + 4);
  });
}

function manejarTecladoPresentacion(ev) {
  if (!presentando) return;
  const destino = ev.target;
  const escribiendo = destino && ["INPUT", "SELECT", "TEXTAREA"].includes(destino.tagName);
  if (ev.key === "Escape") {
    // En un campo de texto, Esc primero devuelve el foco a la diapositiva.
    if (escribiendo) destino.blur();
    else alternarPresentacion();
    return;
  }
  if (escribiendo || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const activa = obtenerSecciones()[diapositivaActual];
  const siguiente = ["ArrowRight", "PageDown"].includes(ev.key);
  const anterior = ["ArrowLeft", "PageUp"].includes(ev.key);
  if (siguiente) { mostrarDiapositiva(diapositivaActual + 1); ev.preventDefault(); }
  else if (anterior) { mostrarDiapositiva(diapositivaActual - 1); ev.preventDefault(); }
  else if (ev.key === "Home") mostrarDiapositiva(0);
  else if (ev.key === "End") mostrarDiapositiva(Infinity);
  else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
    // ↑/↓ manejan el control de la diapositiva (p. ej. «siguiente ley»); si no hay, se desplaza.
    const boton = activa.querySelector(`[data-tecla="${ev.key === "ArrowDown" ? "abajo" : "arriba"}"]`);
    if (boton && !boton.disabled) { boton.click(); ev.preventDefault(); }
  }
}

// En el celular: deslizar el dedo a la izquierda/derecha cambia de diapositiva.
function iniciarDeslizarPresentacion() {
  let x0 = null, y0 = null;
  document.addEventListener("touchstart", (ev) => {
    if (!presentando || ev.touches.length !== 1) { x0 = null; return; }
    // No interferir con zonas que se desplazan en horizontal (tablas, código, pestañas).
    if (ev.target.closest(".tabla-scroll, .visor-codigo, .pestanas, input, textarea, select")) { x0 = null; return; }
    x0 = ev.touches[0].clientX; y0 = ev.touches[0].clientY;
  }, { passive: true });
  document.addEventListener("touchend", (ev) => {
    if (x0 === null) return;
    const dx = ev.changedTouches[0].clientX - x0, dy = ev.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) mostrarDiapositiva(diapositivaActual + (dx < 0 ? 1 : -1));
  }, { passive: true });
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

  dom["ejemplos"].querySelectorAll(".chip-ejemplo").forEach((chip) =>
    chip.addEventListener("click", () => {
      dom["campo-consulta"].value = chip.dataset.consulta;
      ejecutarConsulta(chip.dataset.consulta);
    })
  );

  dom["campo-miniejercicio"].addEventListener("input", debounce(ejecutarMiniEjercicio, 250));

  dom["glosario-filtro"].addEventListener("input", filtrarGlosario);

  dom["boton-presentar"].addEventListener("click", alternarPresentacion);
  dom["diapositiva-anterior"].addEventListener("click", () => mostrarDiapositiva(diapositivaActual - 1));
  dom["diapositiva-siguiente"].addEventListener("click", () => mostrarDiapositiva(diapositivaActual + 1));
  dom["salir-presentacion"].addEventListener("click", alternarPresentacion);
  iniciarVisorFiguras();
  document.addEventListener("keydown", manejarTecladoPresentacion);
  iniciarDeslizarPresentacion();
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && presentando) alternarPresentacion();
  });

  marcarEstado("cargando", "Cargando el entorno de Python en el navegador…");
  cargarPyodide().then(() => {
    ejecutarConsulta(CONSULTA_INICIAL);
    dom["campo-consulta"].value = CONSULTA_INICIAL;
    renderCasos();
  });
}

document.addEventListener("DOMContentLoaded", init);
