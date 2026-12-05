# Proyecto: Optimizador de Consultas con Álgebra de Boole

FUN-03 Matemática Discreta I (CENFOTEC), C3-2026. Docente: Lic. Rebeca Chaves Morales.
Temática elegida: **Optimizador de Consultas para Motores de Búsqueda (Álgebra de Boole)**.
Autor único: José Alejandro Murillo Chevez (trabajo individual, aunque la consigna sea grupal).
Responder siempre en español.

## Archivos clave

- `optimizador_booleano.py` / `test_optimizador.py`: programa entregable y sus pruebas.
- `site/`: página estática que corre el Python real en el navegador con Pyodide
  (`site/py/optimizador_booleano.py` es copia exacta: no editarla aparte).
- `ESPECIFICACION_PAGINA_WEB.md`: especificación original de la web.
- `Informe final del proyecto programado.pdf`: **consigna** de la entrega final (no es el informe).

## Entrega final (consigna) — 5 de diciembre de 2026, PDF, grupal

**Informe (20 %)**, formato APA (citas y referencias). Secciones obligatorias:
1. Título
2. Introducción
3. Objetivos
4. Marco teórico: *solo definiciones* con referencia sólida, **nunca citar a la IA**;
   profundizar en las variables del primer avance; **mínimo 4 referencias**; ejemplos aplicados.
5. Metodología: el *cómo* (sin responder aún), programa/herramientas usadas, **diagrama de flujo**.
6. Análisis de datos: solución, beneficios, ventajas y desventajas; **al menos 2 casos de prueba**
   que demuestren que cumple los objetivos; construcción del **pseudocódigo** e imágenes de él y su aplicación.
7. Conclusiones y recomendaciones (ventajas/desventajas, mejoras, casos donde sea más eficiente).
8. Referencias.

Aplicar las correcciones de la profesora del primer y segundo avance.

**Exposición (5 %)**: cómo se construyó el código, dificultades, modificaciones finales y
conclusión grupal sobre objetivos cumplidos. Exponen todos los integrantes.

Rúbrica: bosquejo de la situación, diagramas de flujo, desarrollo del programa condicional,
funcionamiento (2 casos de prueba completos), resumen de elementos lógicos, documento escrito.

## Plan de trabajo de la entrega final

1. Leer la consigna y actualizar este contexto. ✅
2. ✅ **Informe** (agente con Opus): APA, limpio, con estructura de entregable, sin relleno.
   **Web** (agente con Sonnet + skills de diseño): más limpia, explicativa y demostrativa.
3. ✅ **Presentación** (mismo agente Sonnet de la web): revisar contenido y estructura, aplicar mejoras.
4. ✅ Revisión final de todo y **guion de la presentación**, en dos secciones:
   - Sección 1: qué decir, tal cual, slide por slide.
   - Sección 2: resumen y puntos clave de cada slide (material de apoyo).

Decisiones:
- La **presentación es el modo «Presentar» de la web** (`site/`): no hay .pptx.
- Informe en `informe/` (fuera de git): .docx en APA 7 exportado a PDF.
- Diagramas de flujo hechos de cero, básicos y bien explicados: fuentes en `diagramas/`,
  PNG en `site/assets/fig1_principal.png` … `fig4_verificacion.png` (los usan el informe y la web).
- Guion de la exposición: `informe/Guion_Presentacion.md` y `.pdf` (6 páginas).
- Los dos casos de prueba son los mismos en informe, web y guion (caso 1: De Morgan/absorción 5→2;
  caso 2: Quine–McCluskey 6→4). Si cambian, cambiarlos en los tres.
- Avance 1 (`Optimizador de Consultas (Calificado).pdf`, 100/100, solo correcciones de formato) y
  avance 2 (la web, 100/100): revisados; la Tabla 1 del informe usa las mismas variables. No citar IA.

Cambios de la web: trabajar con git (commits en español) y subir a GitHub.
No subir datos personales ni el PDF de la consigna al repo.

Publicación: `md.jmurilloch.dev/optimizador/` (túnel Cloudflare → md-hub → contenedor en :8420).
Cloudflare guarda JS/CSS 4 h aunque nginx mande `no-cache`: **al cambiar JS o CSS, subir la versión
`?v=` en `index.html`, `app.js` (imports) y `js/trace.js`**, y reconstruir el contenedor
(`sudo docker compose up -d --build`, lo ejecuta el usuario).
