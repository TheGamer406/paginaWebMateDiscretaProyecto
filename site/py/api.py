"""Puente delgado entre el optimizador (Python) y la página (JavaScript).

No modifica optimizador_booleano.py: solo lo importa y envuelve sus
resultados en JSON, convirtiendo cualquier excepción en un objeto
{"ok": false, ...} para que el JavaScript nunca vea un traceback.
"""
import json

from optimizador_booleano import (
    ErrorConsulta,
    a_dict,
    ejecutar_consulta,
    generar_ofertas,
    parsear,
    tokenizar,
    optimizar_a_dict,
)


def _muestra_ofertas(consulta: str, n_ofertas: int, semilla: int, limite: int = 10) -> list[dict]:
    """Primeras `limite` ofertas (de las generadas) que cumplen la consulta."""
    arbol = parsear(consulta)
    ofertas = generar_ofertas(n_ofertas, semilla)
    ids, _ = ejecutar_consulta(arbol, ofertas)
    ids_deseados = set(ids[:limite])
    seleccion = [o for o in ofertas if o.id in ids_deseados]
    seleccion.sort(key=lambda o: ids.index(o.id))
    return [
        {"id": o.id, "titulo": o.titulo, "terminos": sorted(o.terminos)}
        for o in seleccion[:limite]
    ]


def arbol_simple(texto: str) -> str:
    """Solo tokeniza y parsea: respaldo ligero para el mini-ejercicio de la sección 1."""
    try:
        arbol = parsear(texto)
        datos = {
            "tokens": [{"tipo": t.tipo, "valor": t.valor} for t in tokenizar(texto)],
            "arbol": a_dict(arbol),
        }
        return json.dumps({"ok": True, "datos": datos}, ensure_ascii=False)
    except ErrorConsulta as e:
        return json.dumps(
            {"ok": False, "tipo": type(e).__name__, "mensaje": str(e)}, ensure_ascii=False
        )


def api(consulta: str, n_ofertas: int = 1000, semilla: int = 2026) -> str:
    try:
        datos = optimizar_a_dict(consulta, n_ofertas, semilla)
        datos["muestra_ofertas"] = _muestra_ofertas(consulta, n_ofertas, semilla)
        return json.dumps({"ok": True, "datos": datos}, ensure_ascii=False)
    except ErrorConsulta as e:
        return json.dumps(
            {"ok": False, "tipo": type(e).__name__, "mensaje": str(e)}, ensure_ascii=False
        )
    except Exception as e:  # frontera Python/JS: nunca debe llegar un traceback
        return json.dumps(
            {"ok": False, "tipo": "ErrorInterno", "mensaje": str(e)}, ensure_ascii=False
        )
