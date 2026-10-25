# Especificación: página web explicativa e interactiva del Optimizador de Consultas con Álgebra de Boole

> Instrucciones para Claude Code. Construye la página descrita aquí, en español, dentro de esta misma carpeta.
> Proyecto: FUN-03 Matemática Discreta I (CENFOTEC), Proyecto Algoritmo Condicional. Autor: José Alejandro Murillo Chevez. Docente: Lic. Rebeca Chaves Morales.

## 1. Para qué sirve

La página tiene dos usos:

1. **Explicar el código a la profesora.** Debe poder entender, sin leer Python, qué hace el programa en cada etapa y por qué el resultado es correcto.
2. **Servir como apoyo de la presentación final.** Debe funcionar proyectada, con navegación por secciones y letra grande.

La idea central que la página debe dejar clara:

> Una consulta de búsqueda (`python AND (remoto OR híbrido) AND NOT senior`) es una fórmula de lógica proposicional. Con las leyes del álgebra de Boole se puede reescribir en una fórmula **equivalente** con menos literales, y por eso se hacen **menos comparaciones** sobre la misma colección de documentos.

## 2. Decisión técnica: el Python real corre en el navegador

No reescribas la lógica en JavaScript. Usa **Pyodide** para ejecutar el mismo archivo `optimizador_booleano.py` en el navegador. Así lo que ve la profesora es exactamente el código que se entrega.

- Sitio **estático**, sin backend y sin paso de compilación. HTML + CSS + JavaScript puro (módulos ES). No uses frameworks.
- Pyodide desde CDN (`https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.js`; usa una versión fija).
- `optimizador_booleano.py` se copia **sin modificar** a `site/py/` y se carga con `fetch`. Solo usa la biblioteca estándar, así que no hace falta `micropip`.
- Para probar en local: `python -m http.server` dentro de `site/` (con `file://` el `fetch` falla).
- Debe poder publicarse tal cual en GitHub Pages.

### Estructura de carpetas

```
site/
  index.html
  styles.css
  app.js              # arranque, estado global, navegación
  py/optimizador_booleano.py   # copia exacta, NO editar
  py/api.py           # puente delgado (ver sección 3)
  js/tree.js          # dibujo del árbol lógico en SVG
  js/trace.js         # paso a paso de las leyes
  js/qm.js            # visor de Quine–McCluskey
  js/truth.js         # tabla de verdad
  js/collection.js    # medición sobre las ofertas
  js/code.js          # explorador del código
  data/ejemplos.json  # resultados precalculados (respaldo sin conexión)
  assets/             # diagramas PNG de flujo (fig1..fig4)
```

## 3. Puente con Python

Crea `py/api.py`. Convierte excepciones en JSON para que el JavaScript nunca vea un traceback:

```python
import json
from optimizador_booleano import optimizar_a_dict, ErrorConsulta

def api(consulta: str, n_ofertas: int = 1000, semilla: int = 2026) -> str:
    try:
        return json.dumps({"ok": True, "datos": optimizar_a_dict(consulta, n_ofertas, semilla)},
                          ensure_ascii=False)
    except ErrorConsulta as e:
        return json.dumps({"ok": False, "tipo": type(e).__name__, "mensaje": str(e)},
                          ensure_ascii=False)
```

En JavaScript:

```js
const py = await loadPyodide();
for (const f of ["optimizador_booleano.py", "api.py"]) {
  py.FS.writeFile(f, await (await fetch(`py/${f}`)).text());
}
py.runPython("import api");
const api = py.pyimport("api").api;
const r = JSON.parse(api(consulta, 1000, 2026));
```

Mientras Pyodide carga (unos segundos) muestra un indicador claro. Si falla la carga, usa `data/ejemplos.json` (generado en el paso 7) y avisa que se muestran resultados precalculados y que no se puede escribir una consulta nueva.

### Contrato de datos (`r.datos`)

Estos campos ya los entrega `optimizar_a_dict`. No los cambies.

| Campo | Contenido |
| --- | --- |
| `consulta` | Texto original |
| `tokens` | `[{tipo, valor}]`. `tipo` ∈ `VAR`, `Y`, `O`, `NO`, `(`, `)` |
| `variables` | Lista ordenada de variables (n = su longitud) |
| `original` | `{texto, palabras, arbol, literales}` |
| `traza` | `[{n, ley, antes, despues, expresion, arbol}]`: un elemento por ley aplicada |
| `algebraica` | `{texto, literales}`: resultado de las leyes |
| `qm` | `null` si n > 10; si no: `{variables, minterminos, minterminos_bin, rondas, primos, cobertura, esenciales, seleccion, dnf, dnf_factorizada, traza_post}` |
| `final` | `{texto, palabras, arbol, literales, metodo}`. `metodo` ∈ `algebraica`, `quine-mccluskey` |
| `equivalencia` | `null` si n > 10; si no: `{variables, equivalentes, filas:[{valores, original, optimizada}]}` |
| `aviso` | Texto si no se pudo verificar (más de 10 variables) |
| `coleccion` | `{N, literales_antes, literales_despues, peor_caso_antes, peor_caso_despues, ahorro_peor_caso_pct, reales_antes, reales_despues, ahorro_real_pct, resultados_antes, resultados_despues, mismos_resultados}` |

Formato del árbol (`arbol`): `{tipo: "VAR", nombre}`, `{tipo: "CONST", valor: 0|1}`, `{tipo: "NO", hijos: [x]}`, `{tipo: "Y"|"O", hijos: [...]}`.

Formato de `qm.rondas`: `[{grupos:[{unos, implicantes:[...]}], combinaciones:[[a, b, resultado]], primos:[...]}]`. En los implicantes, `-` significa «no importa». `qm.cobertura` mapea cada primo a la lista de minterminos que cubre.

## 4. Secciones de la página

Una sola página con navegación lateral fija (en móvil, barra superior desplazable). Cada sección tiene una frase de título que dice la idea, no solo el tema. Las secciones siguen el orden del algoritmo, que es el mismo del diagrama de flujo del documento.

### 0. Cabecera y caja de consulta (siempre visible)

- Campo de texto grande para la consulta, botón **Optimizar** y selector de ejemplos.
- Ejemplos predefinidos (tomados de `CONSULTAS_DEMO` del código):
  1. `(R AND S) OR (R AND NOT S)`: la factorización básica.
  2. `NOT (NOT A OR NOT B) OR (A AND B AND C)`: De Morgan, doble negación y absorción.
  3. `python AND (remoto OR híbrido) AND NOT senior`: consulta ya mínima (no hay nada que mejorar, y eso también se muestra).
  4. `(python AND remoto) OR (python AND híbrido) OR (python AND presencial)`: factor común.
  5. `NOT (python OR java) AND NOT (NOT sql)`.
  6. `python OR (python AND sql)`: absorción.
- Acepta `AND OR NOT`, `∧ ∨ ¬`, `& | !`. Muestra ayuda breve con la precedencia **¬ > ∧ > ∨**.
- Si hay `ErrorSintaxis`, muestra el mensaje en un recuadro de error junto al campo, sin borrar lo escrito. Pruebas: `a AND (b`, `AND a`, `a b`, vacío.
- Debajo, una **tarjeta resumen**: fórmula original → fórmula optimizada, literales L₀ → L₁, `✔ equivalentes`, ahorro de comparaciones.

### 1. Del texto a una fórmula (tokenizar y analizar)

- Muestra los `tokens` como fichas de colores (término, operador, paréntesis).
- Dibuja el **árbol lógico** en SVG (`js/tree.js`): hojas = variables, nodos internos = ∧, ∨, ¬. Al pasar el cursor sobre un nodo, resalta la subfórmula que representa en el texto.
- Mini-ejercicio interactivo: el usuario puede escribir otra consulta y ver cómo cambia el árbol al cambiar un paréntesis (por ejemplo `a OR b AND c` frente a `(a OR b) AND c`). Es la forma más clara de explicar la precedencia.

### 2. Las leyes, paso a paso (el corazón de la página)

- Control tipo reproductor: **Anterior / Siguiente / Reproducir / Reiniciar** sobre `traza`. Atajos: flechas ← →.
- En cada paso muestra: número de paso, **nombre de la ley**, la subfórmula `antes` ⇒ `despues`, la fórmula completa (`expresion`) y el árbol con la zona cambiada resaltada.
- Junto al nombre de la ley, una **tarjeta con la ley en notación matemática** y un ejemplo mínimo (usa la Tabla 4 del documento: Conmutativa, Asociativa, De Morgan, Doble negación, Absorción, Idempotencia, Complemento, Identidad, Dominación, Distributiva).
- Si la traza está vacía, di claramente: «Ninguna ley aplica: la consulta ya estaba simplificada».
- Contador de literales que va bajando con cada paso (L₀ → … → L₁), con una barra o mini-gráfico.

### 3. Quine–McCluskey (solo si `qm` no es `null`)

- Presentación en 4 pestañas o pasos: **Minterminos** (con binario) → **Combinaciones por rondas** → **Implicantes primos** → **Tabla de cobertura**.
- En rondas: muestra los grupos por cantidad de unos y dibuja las combinaciones `a + b → resultado`, con el `-` resaltado.
- En la tabla de cobertura: filas = primos, columnas = minterminos, una marca por cada celda cubierta; resalta los **esenciales** y los **seleccionados**; los primos descartados van atenuados.
- Cierra con la FND mínima (`dnf`) y la forma factorizada (`dnf_factorizada`), y di cuál versión se eligió (`final.metodo`) y por qué (menos literales).
- Ejemplo para el modo explicativo: consulta `(A AND B) OR (NOT A AND C) OR (B AND C)` → minterminos 1, 3, 6, 7 y primos `0-1`, `-11`, `11-`; el primo `-11` sobra. Es el caso en que Quine–McCluskey encuentra algo que las leyes por sí solas no ven; úsalo como botón «Ver un caso donde QM gana».
- Si `qm` es `null`, muestra el `aviso` y explica el límite de 10 variables (2ⁿ crece muy rápido: con 10 variables son 1024 filas; con 20 serían más de un millón).

### 4. ¿Es realmente equivalente? (tabla de verdad)

- Tabla con las 2ⁿ filas de `equivalencia.filas`: columnas de variables, columna **original** y columna **optimizada**.
- Resalta con color cada fila en que ambas coinciden y destaca el veredicto final: `φ ≡ ψ` / **no equivalentes** (con contraejemplo).
- Filtros: ver solo filas verdaderas, ver todas.
- Texto breve con el cuantificador: `∀ d ∈ U, φ(d) = ψ(d)`; para que falle bastaría con `∃ d ∈ U, φ(d) ≠ ψ(d)`.
- Si n es mayor que 6, pagina o desplaza la tabla (hasta 1024 filas) con encabezado fijo.

### 5. Medición sobre 1000 ofertas de empleo

- Gráfico de barras (SVG, sin librerías pesadas) con **antes vs. después**: peor caso `C = N × L` y comparaciones reales con cortocircuito.
- Tarjetas: N, L₀ → L₁, ahorro %, resultados antes/después y `mismos_resultados` (✔).
- Control para cambiar N (1000, 2000, 5000) y la semilla; recalcula llamando de nuevo a `api`.
- Explica con una frase la diferencia entre las dos métricas: el peor caso supone evaluar todos los literales en todas las ofertas; el real se detiene en cuanto el resultado ya se conoce.
- Aviso honesto: cuando `L₀ = L₁` (consulta ya mínima), el ahorro es 0 %. No lo escondas.
- Muestra una tabla con las primeras 10 ofertas que cumplen la consulta (el código genera `titulo` y `terminos`; si hace falta, añade en `py/api.py` —no en el archivo original— una función que llame a `generar_ofertas` y `ejecutar_consulta`).

### 6. El código, explicado

- Vista en dos columnas: a la izquierda el código real (`optimizador_booleano.py`, cargado por `fetch`, con resaltado de sintaxis ligero y números de línea); a la derecha una explicación en lenguaje llano de la función seleccionada.
- Índice por etapas, igual que la Tabla 8 del documento:
  | Etapa | Función o clase |
  | --- | --- |
  | 1 | `tokenizar` |
  | 2 y 3 | `parsear`, `_Analizador` |
  | 3 | `variables`, `contar_literales` |
  | 4 | `simplificar`, `_una_vez` y las 10 reglas `_regla_*` |
  | 5 | `forma_minima_qm`, `quine_mccluskey` |
  | 6 | `optimizar` |
  | 7 | `verificar_equivalencia` |
  | 8 | `generar_ofertas`, `evaluar_en_documento`, `comparar_en_coleccion` |
- Cada etapa lleva un enlace «ver en el diagrama de flujo» que salta al paso correspondiente (sección 7).
- Incluye una explicación visual de tres ideas clave: (a) por qué el analizador por descenso recursivo respeta la precedencia, (b) por qué `_una_vez` busca «hijos primero», (c) por qué la ley distributiva solo se usa para sacar factor común (siempre reduce literales y así el proceso termina).

### 7. Diagrama de flujo interactivo

- Muestra las cuatro figuras del documento (`assets/fig1_principal.png` … `fig4_verificacion.png`) en un visor con zoom, y una vista alternativa interactiva del diagrama principal en SVG/HTML: al ejecutar una consulta, el recorrido real se ilumina paso a paso (entrada → sintaxis → AST → leyes → QM → elegir → verificar → medir → salida).
- Los nodos son clicables: llevan a la sección correspondiente de la página.

### 8. Glosario y variables

- La Tabla 2 del documento (símbolos p₁…pₙ, n, ∧∨¬, U, Dᵢ, N, L, C = N × L, R(φ)) como tarjetas o tabla filtrable, cada una con un ejemplo vivo tomado de la consulta actual (p. ej. «n = 4 → 16 filas»).

## 5. Modo presentación

- Botón «Presentar» que activa pantalla completa: una sección por «diapositiva», letra ≥ 24 px, navegación con ← → y `Esc` para salir.
- Barra de progreso y número de diapositiva.
- Orden sugerido para exponer (≈ 8 min): problema (sección 0) → árbol (1) → leyes con el ejemplo 2 (2) → QM con el caso del consenso (3) → tabla de verdad (4) → medición con el ejemplo 4 (5) → código (6).

## 6. Diseño y accesibilidad

- Idioma: español. Respeta modo claro y oscuro (`prefers-color-scheme`) y define los colores como variables CSS.
- Estilo sobrio y académico. Paleta alineada con el documento: azul `#1f4e9c` (procesos/títulos), turquesa `#0e7490` (entrada/salida), ámbar `#b7791f` (decisiones), rojo `#c53030` (errores). Fuente del sistema o Inter.
- Los símbolos lógicos deben verse bien: ∧ ∨ ¬ ≡ ⇒ ∀ ∃. Usa una fuente que los incluya.
- Responsive desde 360 px de ancho. Sin scroll horizontal en la página (las tablas largas pueden tener su propio scroll).
- Contraste AA, foco visible, todo operable con teclado, `aria-live` para anunciar el resultado de «Optimizar». El color nunca es la única señal (usa también iconos o texto: ✔ / ✘).
- Respeta `prefers-reduced-motion`: sin animaciones automáticas si está activado.

## 7. Pasos de construcción sugeridos

1. Crear `site/` y copiar `optimizador_booleano.py` a `site/py/` sin modificarlo; copiar los PNG de `diagramas/` a `site/assets/`.
2. Escribir `py/api.py` y comprobar con `python -c "import api; print(api.api('a AND (a OR b)'))"`.
3. Generar `data/ejemplos.json` ejecutando `api.api(...)` para las 6 consultas de demostración (respaldo si Pyodide no carga).
4. Armar `index.html` + `app.js` (carga de Pyodide, caja de consulta, tarjeta resumen).
5. Implementar las secciones 1 a 5, en ese orden, probando cada una con los 6 ejemplos.
6. Secciones 6 a 8 y modo presentación.
7. Pulir accesibilidad y responsive; revisar en 360 px, 768 px y 1440 px.

## 8. Criterios de aceptación

- [ ] Con los 6 ejemplos, la fórmula final coincide con la de la consola: `(R AND S) OR (R AND NOT S)` → `r`; `NOT (NOT A OR NOT B) OR (A AND B AND C)` → `a ∧ b`; el ejemplo 4 → `python ∧ (remoto ∨ híbrido ∨ presencial)`.
- [ ] La consulta 3 muestra «Ninguna ley aplica» y ahorro de 0 %, sin errores.
- [ ] `a AND (b`, `AND a`, `a b` y la consulta vacía muestran el mensaje de `ErrorSintaxis` sin romper la página.
- [ ] Una consulta con más de 10 variables muestra el `aviso` y no intenta tabla de verdad ni QM.
- [ ] La traza se puede recorrer paso a paso con el teclado y cada paso nombra su ley.
- [ ] La tabla de verdad marca `equivalentes = ✔` en todos los ejemplos.
- [ ] La sección de código muestra el archivo real, no una copia reescrita.
- [ ] Funciona sin conexión a un backend (solo el CDN de Pyodide) y puede publicarse en GitHub Pages.
- [ ] No hay errores en la consola del navegador al usar los 6 ejemplos.

## 9. Fuera de alcance

- No modificar `optimizador_booleano.py` ni `test_optimizador.py` (solo se leen).
- No agregar cuentas, base de datos ni envío de datos a servidores.
- No citar ni mencionar herramientas de IA en el contenido de la página (consigna del curso para las definiciones y referencias).
- Las referencias que la página muestre deben ser solo las del documento: Burris y Legris (2021); Doerr y Levasseur (s. f.); Krambeck (2016); Manning et al. (2008); PostgreSQL Global Development Group (s. f.); University of Southern California Libraries (s. f.).
