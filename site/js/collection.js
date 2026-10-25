// Sección 5: medición antes/después sobre la colección de ofertas de empleo.

const NS = "http://www.w3.org/2000/svg";
let dom = {};

function el(id) {
  return document.getElementById(id);
}

export function init(onRecalcular) {
  dom = {
    form: el("form-coleccion"),
    n: el("coleccion-n"),
    semilla: el("coleccion-semilla"),
    svg: el("grafico-coleccion"),
    tarjetas: el("coleccion-tarjetas"),
    tablaOfertas: el("tabla-ofertas"),
  };
  dom.form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    onRecalcular(Number(dom.n.value), Number(dom.semilla.value) || 2026);
  });
}

export function cargar(datos) {
  const c = datos.coleccion;
  dibujarGrafico(c);
  renderTarjetas(c);
  renderOfertas(datos.muestra_ofertas || []);
}

function dibujarGrafico(c) {
  const grupos = [
    { etiqueta: "Peor caso (C = N × L)", antes: c.peor_caso_antes, despues: c.peor_caso_despues },
    { etiqueta: "Comparaciones reales", antes: c.reales_antes, despues: c.reales_despues },
  ];
  const max = Math.max(1, ...grupos.flatMap((g) => [g.antes, g.despues]));
  const ancho = 560;
  const alto = 240;
  const margenIzq = 60;
  const margenInf = 30;
  const anchoGrupo = (ancho - margenIzq) / grupos.length;
  const anchoBarra = anchoGrupo / 3;

  dom.svg.innerHTML = "";
  dom.svg.setAttribute("viewBox", `0 0 ${ancho} ${alto}`);

  const eje = document.createElementNS(NS, "line");
  eje.setAttribute("x1", String(margenIzq));
  eje.setAttribute("y1", String(alto - margenInf));
  eje.setAttribute("x2", String(ancho));
  eje.setAttribute("y2", String(alto - margenInf));
  eje.setAttribute("class", "eje");
  dom.svg.appendChild(eje);

  grupos.forEach((g, i) => {
    const xBase = margenIzq + i * anchoGrupo + anchoGrupo / 2;
    [["antes", g.antes, "barra-antes"], ["despues", g.despues, "barra-despues"]].forEach(([, valor, clase], j) => {
      const alturaBarra = (valor / max) * (alto - margenInf - 20);
      const x = xBase + (j - 1) * anchoBarra;
      const y = alto - margenInf - alturaBarra;
      const rect = document.createElementNS(NS, "rect");
      rect.setAttribute("x", String(x));
      rect.setAttribute("y", String(y));
      rect.setAttribute("width", String(anchoBarra - 6));
      rect.setAttribute("height", String(alturaBarra));
      rect.setAttribute("class", clase);
      dom.svg.appendChild(rect);

      const texto = document.createElementNS(NS, "text");
      texto.setAttribute("x", String(x + (anchoBarra - 6) / 2));
      texto.setAttribute("y", String(y - 6));
      texto.setAttribute("text-anchor", "middle");
      texto.textContent = String(valor);
      dom.svg.appendChild(texto);
    });

    const etiqueta = document.createElementNS(NS, "text");
    etiqueta.setAttribute("x", String(xBase));
    etiqueta.setAttribute("y", String(alto - margenInf + 18));
    etiqueta.setAttribute("text-anchor", "middle");
    etiqueta.textContent = g.etiqueta;
    dom.svg.appendChild(etiqueta);
  });
}

function renderTarjetas(c) {
  dom.tarjetas.innerHTML = `
    <div class="metrica"><div class="valor">${c.N}</div><div class="etiqueta">ofertas (N)</div></div>
    <div class="metrica"><div class="valor">${c.literales_antes} → ${c.literales_despues}</div><div class="etiqueta">literales (L)</div></div>
    <div class="metrica"><div class="valor">${c.ahorro_peor_caso_pct} %</div><div class="etiqueta">ahorro peor caso</div></div>
    <div class="metrica"><div class="valor">${c.ahorro_real_pct} %</div><div class="etiqueta">ahorro real (cortocircuito)</div></div>
    <div class="metrica"><div class="valor">${c.resultados_antes} / ${c.resultados_despues}</div><div class="etiqueta">resultados antes/después</div></div>
    <div class="metrica"><div class="valor marca-equivalente ${c.mismos_resultados ? "si" : "no"}">${c.mismos_resultados ? "✔ iguales" : "✘ distintos"}</div><div class="etiqueta">mismos resultados</div></div>
    ${c.literales_antes === c.literales_despues ? '<div class="aviso" style="grid-column:1/-1">Esta consulta ya era mínima: el ahorro es 0 %. No hay nada que optimizar aquí, y eso también es un resultado válido.</div>' : ""}
  `;
}

function renderOfertas(muestra) {
  if (!muestra.length) {
    dom.tablaOfertas.innerHTML = "<caption>Ninguna oferta cumple esta consulta en la colección generada.</caption>";
    return;
  }
  const filas = muestra
    .map((o) => `<tr><td>${o.id}</td><td>${o.titulo}</td><td>${o.terminos.join(", ")}</td></tr>`)
    .join("");
  dom.tablaOfertas.innerHTML = `
    <thead><tr><th>ID</th><th>Título</th><th>Términos</th></tr></thead>
    <tbody>${filas}</tbody>`;
}
