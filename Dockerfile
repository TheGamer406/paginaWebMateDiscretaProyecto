# Sitio 100% estático (HTML + CSS + JS + Pyodide por CDN): nginx solo sirve archivos.
FROM nginx:1.27-alpine

COPY site/ /usr/share/nginx/html/
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
