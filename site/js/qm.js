// Sección 3: visor de Quine–McCluskey.

let dom = {};

function el(id) {
  return document.getElementById(id);
}

export function init() {
  dom = {
    noDisponible: el("qm-no-disponible"),
    contenido: el("qm-contenido"),
    pestanas: el("qm-pestanas"),
    minterminos: el("qm-minterminos"),
    rondas: el("qm-rondas"),
    primos: el("qm-primos"),
    cobertura: el("qm-cobertura"),
    resultado: el("qm-resultado"),
    botonConsenso: el("qm-ejemplo-consenso"),
  };

  dom.pestanas.querySelectorAll("button[role=tab]").forEach((boton) => {
    boton.addEventListener("click", () => activarPestana(boton.dataset.panel));
  });
}

function activarPestana(idPanel) {
  dom.pestanas.querySelectorAll("button[role=tab]").forEach((b) => {
    const activa = b.dataset.panel === idPanel;
    b.classList.toggle("activa", activa);
    b.setAttribute("aria-selected", String(activa));
  });
  [dom.minterminos, dom.rondas, dom.primos, dom.cobertura].forEach((panel) => {
    panel.hidden = panel.id !== idPanel;
  });
}

export function onEjemploConsenso(callback) {
  dom.botonConsenso.addEventListener("click", () => {
    callback("(A AND B) OR (NOT A AND C) OR (B AND C)");
  });
}

function marcarNoImporta(implicante) {
  return implicante
    .split("")
    .map((c) => (c === "-" ? '<span class="bit-nuevo">-</span>' : c))
    .join("");
}

export function cargar(datos) {
  const qm = datos.qm;
  if (!qm) {
    dom.noDisponible.hidden = false;
    dom.contenido.hidden = true;
    dom.noDisponible.innerHTML = `
      <p>${datos.aviso || "No disponible para más de 10 variables."}</p>
      <p>2<sup>n</sup> crece muy rápido: con 10 variables son 1024 filas en la tabla de verdad;
      con 20 variables serían más de un millón. Por eso el programa limita Quine–McCluskey y la
      verificación exhaustiva a 10 variables.</p>`;
    return;
  }
  dom.noDisponible.hidden = true;
  dom.contenido.hidden = false;
  activarPestana("qm-minterminos");

  renderMinterminos(qm);
  renderRondas(qm);
  renderPrimos(qm);
  renderCobertura(qm);
  renderResultado(datos);
}

function renderMinterminos(qm) {
  const filas = qm.minterminos
    .map((m, i) => `<tr><td>${m}</td><td class="simbolo">${qm.minterminos_bin[i]}</td></tr>`)
    .join("");
  dom.minterminos.innerHTML = `
    <h3>Minterminos (${qm.minterminos.length} de 2<sup>${qm.variables.length}</sup>)</h3>
    <p class="subtitulo" style="font-size:.85rem">Variables, en orden: <span class="simbolo">${qm.variables.join(", ")}</span></p>
    <table><thead><tr><th>Mintérmino</th><th>Binario</th></tr></thead><tbody>${filas}</tbody></table>`;
}

function renderRondas(qm) {
  if (!qm.rondas.length) {
    dom.rondas.innerHTML = "<p>No hay rondas: la fórmula es una constante.</p>";
    return;
  }
  const bloques = qm.rondas
    .map((ronda, i) => {
      const grupos = ronda.grupos
        .map((g) => `<li><strong>${g.unos} unos:</strong> ${g.implicantes.map((x) => `<span class="simbolo">${marcarNoImporta(x)}</span>`).join(", ")}</li>`)
        .join("");
      const combinaciones = ronda.combinaciones.length
        ? ronda.combinaciones
            .map(
              ([a, b, c]) =>
                `<span class="combinacion-qm simbolo">${marcarNoImporta(a)} + ${marcarNoImporta(b)} → ${marcarNoImporta(c)}</span>`
            )
            .join("")
        : "<p><em>Ninguna combinación: todos son implicantes primos.</em></p>";
      return `<div class="panel">
        <h4>Ronda ${i + 1}</h4>
        <ul>${grupos}</ul>
        <h5>Combinaciones (difieren en un bit)</h5>
        ${combinaciones}
        <p>Primos de esta ronda: ${ronda.primos.length ? ronda.primos.map((p) => `<span class="simbolo">${marcarNoImporta(p)}</span>`).join(", ") : "ninguno"}</p>
      </div>`;
    })
    .join("");
  dom.rondas.innerHTML = bloques;
}

function renderPrimos(qm) {
  const filas = qm.primos
    .map((p) => {
      const esencial = qm.esenciales.includes(p);
      const seleccionado = qm.seleccion.includes(p);
      const clases = !seleccionado ? "primo-descartado" : "";
      return `<tr class="${clases}">
        <td class="simbolo">${marcarNoImporta(p)}</td>
        <td>${p.replace(/-/g, "").length}</td>
        <td>${esencial ? "✔ esencial" : "—"}</td>
        <td>${seleccionado ? "✔ seleccionado" : "descartado"}</td>
        <td>${qm.cobertura[p].join(", ")}</td>
      </tr>`;
    })
    .join("");
  dom.primos.innerHTML = `
    <h3>Implicantes primos</h3>
    <table>
      <thead><tr><th>Implicante</th><th>Literales</th><th>¿Esencial?</th><th>¿Seleccionado?</th><th>Cubre minterminos</th></tr></thead>
      <tbody>${filas}</tbody>
    </table>`;
}

function renderCobertura(qm) {
  const minterminos = qm.minterminos;
  const encabezado = minterminos.map((m) => `<th>${m}</th>`).join("");
  const filas = qm.primos
    .map((p) => {
      const esencial = qm.esenciales.includes(p);
      const seleccionado = qm.seleccion.includes(p);
      const cubiertos = new Set(qm.cobertura[p]);
      const celdas = minterminos
        .map((m) => `<td class="${cubiertos.has(m) ? "celda-cubierta" : ""}">${cubiertos.has(m) ? "✔" : ""}</td>`)
        .join("");
      return `<tr class="${seleccionado ? "" : "primo-descartado"} ${esencial ? "fila-esencial" : ""}">
        <td class="simbolo">${marcarNoImporta(p)}${esencial ? " ★" : ""}</td>${celdas}</tr>`;
    })
    .join("");
  dom.cobertura.innerHTML = `
    <h3>Tabla de cobertura</h3>
    <p class="subtitulo" style="font-size:.85rem">★ = implicante esencial (el único que cubre ese mintérmino). Las filas atenuadas son primos que sobran.</p>
    <div class="tabla-scroll"><table><thead><tr><th>Primo \\ Mintérmino</th>${encabezado}</tr></thead><tbody>${filas}</tbody></table></div>`;
}

function renderResultado(datos) {
  const qm = datos.qm;
  dom.resultado.innerHTML = `
    <h3>Resultado de Quine–McCluskey</h3>
    <p>FND mínima: <code class="simbolo">${qm.dnf}</code></p>
    <p>Forma factorizada: <code class="simbolo">${qm.dnf_factorizada}</code></p>
    <p>Versión elegida como resultado final: <strong>${datos.final.metodo === "quine-mccluskey" ? "Quine–McCluskey" : "leyes algebraicas"}</strong>
    (tiene ${datos.final.literales} literal${datos.final.literales === 1 ? "" : "es"}, la menor de las dos opciones).</p>`;
}
