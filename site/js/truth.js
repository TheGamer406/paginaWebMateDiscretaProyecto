// Sección 4: tabla de verdad y verificación de equivalencia.

let dom = {};
let filasActuales = [];
let soloVerdaderas = false;

function el(id) {
  return document.getElementById(id);
}

export function init() {
  dom = {
    noDisponible: el("truth-no-disponible"),
    contenido: el("truth-contenido"),
    filtroTodas: el("truth-filtro-todas"),
    filtroVerdaderas: el("truth-filtro-verdaderas"),
    veredicto: el("truth-veredicto"),
    tabla: el("tabla-verdad"),
  };
  dom.filtroTodas.addEventListener("click", () => cambiarFiltro(false));
  dom.filtroVerdaderas.addEventListener("click", () => cambiarFiltro(true));
}

function cambiarFiltro(valor) {
  soloVerdaderas = valor;
  dom.filtroTodas.classList.toggle("activa", !valor);
  dom.filtroVerdaderas.classList.toggle("activa", valor);
  dom.filtroTodas.setAttribute("aria-pressed", String(!valor));
  dom.filtroVerdaderas.setAttribute("aria-pressed", String(valor));
  renderTabla();
}

export function cargar(datos) {
  const eq = datos.equivalencia;
  if (!eq) {
    dom.noDisponible.hidden = false;
    dom.contenido.hidden = true;
    dom.noDisponible.innerHTML = `<p>${datos.aviso || "No disponible para más de 10 variables."}</p>`;
    return;
  }
  dom.noDisponible.hidden = true;
  dom.contenido.hidden = false;
  filasActuales = eq.filas;
  soloVerdaderas = false;
  dom.filtroTodas.classList.add("activa");
  dom.filtroVerdaderas.classList.remove("activa");

  dom.veredicto.textContent = eq.equivalentes ? "φ ≡ ψ (equivalentes)" : "NO equivalentes";
  dom.veredicto.classList.toggle("si", eq.equivalentes);
  dom.veredicto.classList.toggle("no", !eq.equivalentes);

  renderCabecera(eq.variables);
  renderTabla();
}

function renderCabecera(variables) {
  const ths = variables.map((v) => `<th>${v}</th>`).join("");
  dom.tabla.innerHTML = `<thead><tr>${ths}<th>original</th><th>optimizada</th></tr></thead><tbody id="tabla-verdad-cuerpo"></tbody>`;
}

function renderTabla() {
  const cuerpo = el("tabla-verdad-cuerpo");
  if (!cuerpo) return;
  const filas = soloVerdaderas ? filasActuales.filter((f) => f.original) : filasActuales;
  cuerpo.innerHTML = filas
    .map((f) => {
      const coincide = f.original === f.optimizada;
      const valores = f.valores.map((v) => `<td>${v}</td>`).join("");
      return `<tr class="${coincide ? "fila-coincide" : "fila-difiere"}">
        ${valores}<td>${f.original ? "✔ 1" : "✘ 0"}</td><td>${f.optimizada ? "✔ 1" : "✘ 0"}</td></tr>`;
    })
    .join("");
}
