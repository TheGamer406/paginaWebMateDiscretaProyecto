# Optimizador de consultas con Álgebra de Boole — página web

Página estática (HTML + CSS + JS, sin frameworks) que ejecuta `optimizador_booleano.py`
directamente en el navegador vía [Pyodide](https://pyodide.org). Ver
`ESPECIFICACION_PAGINA_WEB.md` para el detalle completo.

## Desarrollo local

```bash
cd site
python -m http.server 8000
# abrir http://localhost:8000
```

(`file://` no funciona: el `fetch` de los `.py` lo bloquea el navegador.)

## Docker

```bash
docker compose up -d --build
# http://localhost:8420
```

La imagen es `nginx:alpine` sirviendo `site/` sin backend ni base de datos.

## Despliegue en el homelab (túnel Cloudflare `md.jmurilloch.dev`)

1. En el homelab: `git pull` de este repositorio.
2. `docker compose up -d --build` (sirve en el puerto `8420` del host; cambia el
   mapeo en `docker-compose.yml` si ese puerto ya está en uso).
3. En la configuración de `cloudflared` del homelab (`config.yml`), agrega una
   regla de *ingress* para el hostname, apuntando al servicio local:

   ```yaml
   ingress:
     - hostname: md.jmurilloch.dev
       service: http://localhost:8420
     - service: http_status:404
   ```

4. Recarga/reinicia el túnel (`cloudflared tunnel ingress validate` y luego
   reiniciar el servicio) para que tome la nueva regla.

No se necesita backend, base de datos ni variables de entorno: todo corre en
el navegador del visitante.
