#!/usr/bin/env node
/*
 * Convierte diagramas/fig*.svg en PNG de alta resolución (fondo blanco) en site/assets/.
 * Requiere Playwright con Chromium:  npm i playwright  (o NODE_PATH a una instalación existente)
 *   node diagramas/renderizar_png.js [escala=3]
 */
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

(async () => {
  const escala = Number(process.argv[2] || 3);
  const dir = __dirname;
  const destino = path.join(dir, "..", "site", "assets");
  fs.mkdirSync(destino, { recursive: true });
  const navegador = await chromium.launch();
  for (const archivo of fs.readdirSync(dir).filter((f) => /^fig\d.*\.svg$/.test(f)).sort()) {
    const svg = fs.readFileSync(path.join(dir, archivo), "utf8");
    const [, w, h] = svg.match(/width="(\d+)" height="(\d+)"/);
    const pagina = await navegador.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: escala });
    await pagina.setContent(`<html><body style="margin:0;background:#fff">${svg.replace(/^<\?xml[^>]*>/, "")}</body></html>`);
    const png = path.join(destino, archivo.replace(".svg", ".png"));
    await pagina.locator("svg").screenshot({ path: png });
    console.log("PNG", png, `${w * escala}×${h * escala}`);
    await pagina.close();
  }
  await navegador.close();
})();
