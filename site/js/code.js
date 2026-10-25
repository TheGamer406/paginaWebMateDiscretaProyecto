// Sección 6: explorador del código real (optimizador_booleano.py), cargado por fetch.

const ETAPAS = [
  {
    titulo: "1. Tokenizar",
    funciones: "tokenizar",
    rango: [149, 161],
    explicacion:
      "Convierte el texto de la consulta en una lista de fichas (tokens): términos de búsqueda, " +
      "los operadores AND/OR/NOT (en cualquiera de sus formas: palabras, &|! o ∧∨¬) y paréntesis. " +
      "Usa una sola expresión regular y no entiende todavía de precedencia: eso lo hace la siguiente etapa.",
  },
  {
    titulo: "2 y 3. Analizar sintácticamente",
    funciones: "parsear, _Analizador",
    rango: [164, 229],
    explicacion:
      "Transforma la lista de tokens en un árbol lógico (AST) mediante descenso recursivo: una función " +
      "por nivel de precedencia (or_expr → and_expr → not_expr → átomo). Si la gramática no se cumple " +
      "(falta un paréntesis, falta un término...) lanza ErrorSintaxis con un mensaje señalando la posición.",
  },
  {
    titulo: "3. Variables y literales",
    funciones: "variables, contar_literales",
    rango: [235, 261],
    explicacion:
      "Recorren el árbol: variables() recoge los nombres distintos en orden de aparición (define n); " +
      "contar_literales() cuenta cuántas veces aparece una variable, negada o no (define L).",
  },
  {
    titulo: "4. Simplificar con las leyes",
    funciones: "simplificar, _una_vez y las reglas _regla_*",
    rango: [318, 507],
    explicacion:
      "Cada _regla_* implementa una ley del álgebra de Boole como una función que recibe un nodo y " +
      "devuelve su versión más simple, o None si la ley no aplica ahí. _una_vez busca el primer lugar " +
      "donde alguna regla aplique (hijos antes que el propio nodo) y aplica solo esa. simplificar() repite " +
      "_una_vez hasta que ninguna regla aplica en ningún lado: ahí la fórmula quedó en un punto fijo.",
  },
  {
    titulo: "5. Quine–McCluskey",
    funciones: "forma_minima_qm, quine_mccluskey",
    rango: [595, 673],
    explicacion:
      "Calcula los minterminos (filas de la tabla de verdad donde la fórmula es verdadera), los combina " +
      "en rondas sucesivas para hallar los implicantes primos, elige los esenciales y resuelve la " +
      "cobertura de los que falten (con Petrick o, si hay demasiadas combinaciones, con un método voraz). " +
      "El resultado es la forma normal disyuntiva mínima garantizada — no depende del orden de aplicación " +
      "de las leyes, siempre encuentra el mínimo global.",
  },
  {
    titulo: "6. Elegir la versión final",
    funciones: "optimizar",
    rango: [783, 802],
    explicacion:
      "Orquesta todo el flujo: parsea, simplifica con las leyes, y si hay ≤ 10 variables también calcula " +
      "Quine–McCluskey y se queda con la versión de menos literales entre las dos. Luego verifica la " +
      "equivalencia con la original antes de devolver el resultado.",
  },
  {
    titulo: "7. Verificar la equivalencia",
    funciones: "verificar_equivalencia",
    rango: [521, 537],
    explicacion:
      "Construye la tabla de verdad completa (2ⁿ filas) evaluando ambas fórmulas bajo cada asignación " +
      "posible de las variables. Si alguna fila difiere, guarda esa asignación como contraejemplo y la " +
      "equivalencia es falsa; si ninguna difiere, φ ≡ ψ.",
  },
  {
    titulo: "8. Medir sobre la colección",
    funciones: "generar_ofertas, evaluar_en_documento, comparar_en_coleccion",
    rango: [691, 760],
    explicacion:
      "generar_ofertas crea una colección reproducible de ofertas de empleo sintéticas. " +
      "evaluar_en_documento ejecuta la consulta sobre una oferta contando una comparación por cada " +
      "variable consultada, con cortocircuito real en AND/OR. comparar_en_coleccion junta ambas métricas " +
      "(peor caso y real) para la consulta original y la optimizada.",
  },
];

const PALABRAS_CLAVE = new Set([
  "def", "class", "return", "if", "elif", "else", "for", "while", "in", "is", "not", "and", "or",
  "import", "from", "as", "raise", "try", "except", "with", "lambda", "yield", "pass", "break",
  "continue", "None", "True", "False", "self", "dataclass", "frozen",
]);

let dom = {};
let lineas = [];

function el(id) {
  return document.getElementById(id);
}

function escaparHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function resaltarLinea(linea) {
  let resultado = "";
  let i = 0;
  const comentario = linea.indexOf("#");
  let codigo = linea;
  let coment = "";
  if (comentario !== -1 && !/["']/.test(linea.slice(0, comentario))) {
    codigo = linea.slice(0, comentario);
    coment = linea.slice(comentario);
  }
  const partes = codigo.split(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/);
  for (const parte of partes) {
    if (!parte) continue;
    if (/^["']/.test(parte)) {
      resultado += `<span class="tok-str">${escaparHtml(parte)}</span>`;
      continue;
    }
    resultado += escaparHtml(parte).replace(/\b([A-Za-z_]\w*)\b/g, (m) =>
      PALABRAS_CLAVE.has(m) ? `<span class="tok-kw">${m}</span>` : m
    );
  }
  if (coment) resultado += `<span class="tok-com">${escaparHtml(coment)}</span>`;
  return resultado;
}

export async function init() {
  dom = {
    indice: el("indice-etapas"),
    visor: el("visor-codigo"),
    explicacion: el("explicacion-codigo"),
    ideasClave: el("ideas-clave"),
  };

  dom.indice.innerHTML = ETAPAS.map(
    (e, i) => `<button type="button" data-etapa="${i}">${e.titulo} — <code>${e.funciones}</code></button>`
  ).join("");
  dom.indice.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => mostrarEtapa(Number(b.dataset.etapa), true))
  );

  dom.ideasClave.innerHTML = `
    <h3>Tres ideas clave</h3>
    <p><strong>(a) El descenso recursivo respeta la precedencia</strong> porque hay una función por nivel:
    <code>_or_expr</code> llama a <code>_and_expr</code>, que llama a <code>_not_expr</code>, que llama al
    átomo. Como cada nivel solo "ve" operadores de su propio tipo y delega el resto al nivel siguiente,
    <code class="simbolo">∧</code> queda siempre más atado que <code class="simbolo">∨</code>, y
    <code class="simbolo">¬</code> más que <code class="simbolo">∧</code>, sin necesidad de una tabla de
    precedencias explícita.</p>
    <p><strong>(b) <code>_una_vez</code> busca "hijos primero"</strong> porque una ley puede abrir la puerta
    a otra más arriba (por ejemplo, De Morgan puede dejar una doble negación). Simplificar desde las hojas
    hacia la raíz garantiza que, cuando se examina un nodo, sus hijos ya están en su forma más simple
    posible para esa ronda.</p>
    <p><strong>(c) La ley distributiva solo se usa para sacar factor común</strong> (nunca para repartir,
    que es la dirección contraria) porque repartir aumentaría el número de literales y el proceso podría
    no terminar nunca. Factorizar, en cambio, siempre reduce o mantiene el número de literales, así que
    cada aplicación acerca al algoritmo a un punto fijo.</p>`;

  const resp = await fetch("py/optimizador_booleano.py");
  const texto = await resp.text();
  lineas = texto.split("\n");
  dom.visor.innerHTML = `<ol start="1">${lineas
    .map((l) => `<li>${resaltarLinea(l) || "&nbsp;"}</li>`)
    .join("")}</ol>`;
  mostrarEtapa(0);
}

function mostrarEtapa(i, desplazar = false) {
  const etapa = ETAPAS[i];
  dom.indice.querySelectorAll("button").forEach((b, idx) => b.classList.toggle("activa", idx === i));
  dom.explicacion.innerHTML = `
    <h3>${etapa.titulo}</h3>
    <p><code>${etapa.funciones}</code> (líneas ${etapa.rango[0]}–${etapa.rango[1]})</p>
    <p>${etapa.explicacion}</p>`;
  dom.visor.querySelectorAll("li.resaltada").forEach((li) => li.classList.remove("resaltada"));
  const items = dom.visor.querySelectorAll("li");
  for (let n = etapa.rango[0]; n <= etapa.rango[1] && n <= items.length; n++) {
    items[n - 1].classList.add("resaltada");
  }
  const primero = items[etapa.rango[0] - 1];
  // Solo desplaza el visor interno (nunca la página) y solo cuando lo pide el usuario.
  if (desplazar && primero) primero.scrollIntoView({ block: "center", behavior: "smooth" });
}

export function irAEtapaPorNombre(nombreFuncion) {
  const idx = ETAPAS.findIndex((e) => e.funciones.includes(nombreFuncion));
  if (idx >= 0) mostrarEtapa(idx);
}
