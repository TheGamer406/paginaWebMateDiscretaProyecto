// Dibuja el árbol lógico (AST) devuelto por optimizador_booleano.a_dict en SVG,
// y ofrece utilidades textuales compartidas con otros módulos (trace.js, qm.js).

const NS = "http://www.w3.org/2000/svg";

/** Replica en JS de optimizador_booleano.a_texto, para resaltar subfórmulas. */
export function formulaDeNodo(nodo, estilo = "simbolos") {
  const opY = estilo === "simbolos" ? " ∧ " : " AND ";
  const opO = estilo === "simbolos" ? " ∨ " : " OR ";
  const opNo = estilo === "simbolos" ? "¬" : "NOT ";

  function rec(n, ctx) {
    if (n.tipo === "VAR") return n.nombre;
    if (n.tipo === "CONST") return String(n.valor);
    if (n.tipo === "NO") return opNo + rec(n.hijos[0], 3);
    if (n.tipo === "Y") {
      const s = n.hijos.map((h) => rec(h, 2)).join(opY);
      return ctx > 2 ? `(${s})` : s;
    }
    const s = n.hijos.map((h) => rec(h, 1)).join(opO);
    return ctx > 1 ? `(${s})` : s;
  }
  return rec(nodo, 0);
}

function etiquetaNodo(nodo) {
  if (nodo.tipo === "VAR") return nodo.nombre;
  if (nodo.tipo === "CONST") return String(nodo.valor);
  if (nodo.tipo === "NO") return "¬";
  if (nodo.tipo === "Y") return "∧";
  return "∨";
}

function calcularLayout(nodo) {
  let siguienteHoja = 0;
  const posiciones = new Map();

  function rec(n, profundidad) {
    const hijos = n.hijos || [];
    let x;
    if (hijos.length === 0) {
      x = siguienteHoja;
      siguienteHoja += 1;
    } else {
      const xs = hijos.map((h) => rec(h, profundidad + 1));
      x = xs.reduce((a, b) => a + b, 0) / xs.length;
    }
    posiciones.set(n, { x, y: profundidad });
    return x;
  }
  rec(nodo, 0);
  return posiciones;
}

/**
 * Dibuja `arbol` dentro de `svg`. `onHover(nodo|null)` se llama al pasar el
 * cursor/foco sobre un nodo. `resaltarTexto` (opcional) marca como "cambiado"
 * los nodos cuyo texto coincide.
 */
export function dibujarArbol(svg, arbol, { onHover, resaltarTexto, previsualizacion } = {}) {
  svg.innerHTML = "";
  if (!arbol) {
    svg.setAttribute("viewBox", "0 0 10 10");
    return;
  }
  const posiciones = calcularLayout(arbol);
  const anchoNivel = 90;
  const altoNivel = 70;
  let maxX = 0;
  let maxY = 0;
  for (const p of posiciones.values()) {
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const ancho = (maxX + 1) * anchoNivel + 40;
  const alto = (maxY + 1) * altoNivel + 40;
  svg.setAttribute("viewBox", `0 0 ${ancho} ${alto}`);
  svg.setAttribute("width", String(ancho));
  svg.setAttribute("height", String(alto));

  function coord(n) {
    const p = posiciones.get(n);
    return { cx: p.x * anchoNivel + 40, cy: p.y * altoNivel + 35 };
  }

  // enlaces primero (para que queden detrás de los nodos)
  function dibujarEnlaces(n) {
    const { cx: x1, cy: y1 } = coord(n);
    for (const h of n.hijos || []) {
      const { cx: x2, cy: y2 } = coord(h);
      const linea = document.createElementNS(NS, "path");
      const my = (y1 + y2) / 2;
      linea.setAttribute("d", `M ${x1} ${y1} C ${x1} ${my}, ${x2} ${my}, ${x2} ${y2}`);
      linea.setAttribute("class", "enlace");
      svg.appendChild(linea);
      dibujarEnlaces(h);
    }
  }
  dibujarEnlaces(arbol);

  function dibujarNodo(n) {
    const { cx, cy } = coord(n);
    const esVar = n.tipo === "VAR" || n.tipo === "CONST";
    const texto = formulaDeNodo(n, "simbolos");
    const cambiado = resaltarTexto && texto.replace(/[()]/g, "") === resaltarTexto.replace(/[()]/g, "");

    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", "nodo" + (cambiado ? " cambiado" : ""));
    g.setAttribute("tabindex", "0");
    g.setAttribute("role", "img");
    g.setAttribute("aria-label", `${etiquetaNodo(n)}: ${texto}`);

    const circulo = document.createElementNS(NS, "circle");
    circulo.setAttribute("cx", String(cx));
    circulo.setAttribute("cy", String(cy));
    circulo.setAttribute("r", esVar ? "16" : "18");
    circulo.setAttribute("class", "nodo-circulo" + (esVar ? " var" : "") + (cambiado ? " cambiado" : ""));
    g.appendChild(circulo);

    const label = document.createElementNS(NS, "text");
    label.setAttribute("x", String(cx));
    label.setAttribute("y", String(cy + 5));
    label.setAttribute("text-anchor", "middle");
    label.textContent = etiquetaNodo(n);
    g.appendChild(label);

    const entra = () => {
      g.classList.add("resaltado");
      if (onHover) onHover(n, texto);
      if (previsualizacion) previsualizacion.textContent = texto;
    };
    const sale = () => {
      g.classList.remove("resaltado");
      if (onHover) onHover(null);
      if (previsualizacion) previsualizacion.textContent = "";
    };
    g.addEventListener("mouseenter", entra);
    g.addEventListener("mouseleave", sale);
    g.addEventListener("focus", entra);
    g.addEventListener("blur", sale);

    svg.appendChild(g);
    for (const h of n.hijos || []) dibujarNodo(h);
  }
  dibujarNodo(arbol);
}
