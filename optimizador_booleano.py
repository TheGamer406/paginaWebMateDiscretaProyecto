#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Optimizador de consultas de búsqueda mediante Álgebra de Boole
================================================================
Proyecto Algoritmo Condicional · FUN-03 Matemática Discreta I · CENFOTEC

Idea central
------------
Una consulta de búsqueda como  «python AND (remoto OR híbrido) AND NOT senior»
es una fórmula de la lógica proposicional:

    cada término  -> una variable proposicional p  ("el documento contiene p")
    AND, OR, NOT  -> conjunción (∧), disyunción (∨) y negación (¬)

El programa:
    1. Tokeniza y analiza la consulta (precedencia ¬ > ∧ > ∨, paréntesis).
    2. Construye el árbol lógico (AST).
    3. Reescribe el árbol con las leyes del álgebra de Boole y guarda la
       traza (qué ley se aplicó en cada paso).
    4. Calcula la forma mínima con Quine–McCluskey (para ≤ 10 variables).
    5. Elige la versión con menos literales.
    6. Verifica la equivalencia con una tabla de verdad (2^n filas).
    7. Ejecuta ambas consultas sobre ≥ 1000 ofertas de empleo sintéticas y
       cuenta las comparaciones lógicas.

Solo usa la biblioteca estándar de Python (también corre dentro del
navegador con Pyodide).

Uso rápido
----------
    python optimizador_booleano.py                       # demostración
    python optimizador_booleano.py "a AND (a OR b)"      # una consulta
    python optimizador_booleano.py "..." -v              # con detalle QM
"""
from __future__ import annotations

import argparse
import itertools
import random
import re
import sys
from collections import defaultdict
from dataclasses import dataclass, field
from typing import Optional, Union

# Límite de variables distintas: la tabla de verdad y Quine–McCluskey
# trabajan sobre 2^n combinaciones (crecimiento exponencial).
MAX_VARIABLES = 10


# ======================================================================
# 1. ERRORES
# ======================================================================
class ErrorConsulta(Exception):
    """Error base del optimizador."""


class ErrorSintaxis(ErrorConsulta):
    """La consulta no cumple la gramática (paréntesis, operadores...)."""


class ErrorLimite(ErrorConsulta):
    """La consulta supera el límite de variables permitido."""


# ======================================================================
# 2. ÁRBOL LÓGICO (AST)
#    Var   : variable proposicional (un término de búsqueda)
#    Const : constante 1 (verdadero) o 0 (falso)
#    No    : negación  ¬x
#    Y     : conjunción n-aria  x1 ∧ x2 ∧ ...
#    O     : disyunción n-aria  x1 ∨ x2 ∨ ...
# ======================================================================
@dataclass(frozen=True)
class Var:
    nombre: str


@dataclass(frozen=True)
class Const:
    valor: bool


@dataclass(frozen=True)
class No:
    arg: "Expr"


@dataclass(frozen=True)
class Y:
    args: tuple


@dataclass(frozen=True)
class O:
    args: tuple


Expr = Union[Var, Const, No, Y, O]

VERDADERO = Const(True)
FALSO = Const(False)


def y_(args) -> Expr:
    """Constructor de ∧: 0 args -> 1 (neutro), 1 arg -> el propio arg."""
    args = tuple(args)
    if not args:
        return VERDADERO
    return args[0] if len(args) == 1 else Y(args)


def o_(args) -> Expr:
    """Constructor de ∨: 0 args -> 0 (neutro), 1 arg -> el propio arg."""
    args = tuple(args)
    if not args:
        return FALSO
    return args[0] if len(args) == 1 else O(args)


# ======================================================================
# 3. TOKENIZADOR Y ANALIZADOR SINTÁCTICO (precedencia ¬ > ∧ > ∨)
#
# Gramática (descenso recursivo):
#    consulta := or_expr
#    or_expr  := and_expr ( OR  and_expr )*
#    and_expr := not_expr ( AND not_expr )*
#    not_expr := NOT not_expr | atomo
#    atomo    := TÉRMINO | '(' or_expr ')'
# ======================================================================
@dataclass(frozen=True)
class Token:
    tipo: str      # "VAR", "Y", "O", "NO", "(", ")"
    valor: str
    pos: int


_SIMBOLOS = {
    "&&": "Y", "&": "Y", "∧": "Y",
    "||": "O", "|": "O", "∨": "O",
    "!": "NO", "~": "NO", "¬": "NO",
    "(": "(", ")": ")",
}
_PALABRAS = {"AND": "Y", "OR": "O", "NOT": "NO"}
_PATRON_TOKEN = re.compile(r"&&|\|\||[&|!~¬∧∨()]|[^\s()&|!~¬∧∨]+")


def tokenizar(texto: str) -> list[Token]:
    """Convierte el texto de la consulta en una lista de tokens."""
    tokens = []
    for m in _PATRON_TOKEN.finditer(texto):
        lex, pos = m.group(), m.start()
        if lex in _SIMBOLOS:
            tipo = _SIMBOLOS[lex]
        elif lex.upper() in _PALABRAS:
            tipo = _PALABRAS[lex.upper()]
        else:
            tipo, lex = "VAR", lex.casefold()   # «Python» y «python» = mismo término
        tokens.append(Token(tipo, lex, pos))
    return tokens


class _Analizador:
    def __init__(self, tokens: list[Token]):
        self.tokens = tokens
        self.i = 0

    def _actual(self) -> Optional[Token]:
        return self.tokens[self.i] if self.i < len(self.tokens) else None

    def analizar(self) -> Expr:
        if not self.tokens:
            raise ErrorSintaxis("La consulta está vacía.")
        arbol = self._or_expr()
        sobrante = self._actual()
        if sobrante is not None:
            raise ErrorSintaxis(
                f"Símbolo inesperado «{sobrante.valor}» en la posición {sobrante.pos + 1}."
            )
        return arbol

    def _or_expr(self) -> Expr:
        args = [self._and_expr()]
        while (t := self._actual()) is not None and t.tipo == "O":
            self.i += 1
            args.append(self._and_expr())
        return o_(args)

    def _and_expr(self) -> Expr:
        args = [self._not_expr()]
        while (t := self._actual()) is not None and t.tipo == "Y":
            self.i += 1
            args.append(self._not_expr())
        return y_(args)

    def _not_expr(self) -> Expr:
        t = self._actual()
        if t is not None and t.tipo == "NO":
            self.i += 1
            return No(self._not_expr())
        return self._atomo()

    def _atomo(self) -> Expr:
        t = self._actual()
        if t is None:
            raise ErrorSintaxis(
                "La consulta termina de forma inesperada: falta un término."
            )
        if t.tipo == "VAR":
            self.i += 1
            return Var(t.valor)
        if t.tipo == "(":
            self.i += 1
            interno = self._or_expr()
            cierre = self._actual()
            if cierre is None or cierre.tipo != ")":
                raise ErrorSintaxis("Falta cerrar un paréntesis «)».")
            self.i += 1
            return interno
        raise ErrorSintaxis(
            f"Se esperaba un término o «(» pero se encontró «{t.valor}» "
            f"en la posición {t.pos + 1}."
        )


def parsear(texto: str) -> Expr:
    """Texto de la consulta -> árbol lógico."""
    return _Analizador(tokenizar(texto)).analizar()


# ======================================================================
# 4. UTILIDADES SOBRE EL ÁRBOL
# ======================================================================
def variables(e: Expr) -> list[str]:
    """Variables distintas, en orden de aparición."""
    vistas: list[str] = []

    def rec(n: Expr) -> None:
        if isinstance(n, Var):
            if n.nombre not in vistas:
                vistas.append(n.nombre)
        elif isinstance(n, No):
            rec(n.arg)
        elif isinstance(n, (Y, O)):
            for a in n.args:
                rec(a)

    rec(e)
    return vistas


def contar_literales(e: Expr) -> int:
    """L = número de apariciones de variables (negadas o no)."""
    if isinstance(e, Var):
        return 1
    if isinstance(e, Const):
        return 0
    if isinstance(e, No):
        return contar_literales(e.arg)
    return sum(contar_literales(a) for a in e.args)


def evaluar(e: Expr, asignacion: dict[str, bool]) -> bool:
    """Valor de verdad de la fórmula bajo una asignación de las variables."""
    if isinstance(e, Var):
        return asignacion[e.nombre]
    if isinstance(e, Const):
        return e.valor
    if isinstance(e, No):
        return not evaluar(e.arg, asignacion)
    if isinstance(e, Y):
        return all(evaluar(a, asignacion) for a in e.args)
    return any(evaluar(a, asignacion) for a in e.args)


def a_texto(e: Expr, estilo: str = "simbolos") -> str:
    """Fórmula -> texto. estilo: «simbolos» (∧ ∨ ¬) o «palabras» (AND OR NOT)."""
    if estilo == "simbolos":
        op_y, op_o, op_no = " ∧ ", " ∨ ", "¬"
    else:
        op_y, op_o, op_no = " AND ", " OR ", "NOT "

    def rec(n: Expr, ctx: int) -> str:
        # ctx: 0 raíz, 1 dentro de ∨, 2 dentro de ∧, 3 dentro de ¬
        if isinstance(n, Var):
            return n.nombre
        if isinstance(n, Const):
            return "1" if n.valor else "0"
        if isinstance(n, No):
            return op_no + rec(n.arg, 3)
        if isinstance(n, Y):
            s = op_y.join(rec(a, 2) for a in n.args)
            return f"({s})" if ctx > 2 else s
        s = op_o.join(rec(a, 1) for a in n.args)
        return f"({s})" if ctx > 1 else s

    return rec(e, 0)


def a_dict(e: Expr) -> dict:
    """Árbol -> diccionario JSON (para dibujarlo en la página web)."""
    if isinstance(e, Var):
        return {"tipo": "VAR", "nombre": e.nombre}
    if isinstance(e, Const):
        return {"tipo": "CONST", "valor": 1 if e.valor else 0}
    if isinstance(e, No):
        return {"tipo": "NO", "hijos": [a_dict(e.arg)]}
    return {"tipo": "Y" if isinstance(e, Y) else "O",
            "hijos": [a_dict(a) for a in e.args]}


# ======================================================================
# 5. LEYES DEL ÁLGEBRA DE BOOLE COMO REGLAS DE REESCRITURA
#    Cada regla recibe un nodo y devuelve el nodo equivalente más simple,
#    o None si la ley no aplica.
# ======================================================================
def _regla_doble_negacion(n):
    # ¬¬A ≡ A
    if isinstance(n, No) and isinstance(n.arg, No):
        return n.arg.arg
    return None


def _regla_negacion_constante(n):
    # ¬1 ≡ 0  ;  ¬0 ≡ 1
    if isinstance(n, No) and isinstance(n.arg, Const):
        return Const(not n.arg.valor)
    return None


def _regla_de_morgan(n):
    # ¬(A ∧ B) ≡ ¬A ∨ ¬B   ;   ¬(A ∨ B) ≡ ¬A ∧ ¬B
    if isinstance(n, No) and isinstance(n.arg, Y):
        return O(tuple(No(a) for a in n.arg.args))
    if isinstance(n, No) and isinstance(n.arg, O):
        return Y(tuple(No(a) for a in n.arg.args))
    return None


def _regla_asociativa(n):
    # A ∧ (B ∧ C) ≡ A ∧ B ∧ C   (aplana anidamientos del mismo operador)
    for clase, constructor in ((Y, y_), (O, o_)):
        if isinstance(n, clase) and any(isinstance(a, clase) for a in n.args):
            plano = []
            for a in n.args:
                plano.extend(a.args if isinstance(a, clase) else (a,))
            return constructor(plano)
    return None


def _regla_dominacion(n):
    # A ∧ 0 ≡ 0   ;   A ∨ 1 ≡ 1
    if isinstance(n, Y) and FALSO in n.args:
        return FALSO
    if isinstance(n, O) and VERDADERO in n.args:
        return VERDADERO
    return None


def _regla_identidad(n):
    # A ∧ 1 ≡ A   ;   A ∨ 0 ≡ A
    if isinstance(n, Y) and VERDADERO in n.args:
        return y_([a for a in n.args if a != VERDADERO])
    if isinstance(n, O) and FALSO in n.args:
        return o_([a for a in n.args if a != FALSO])
    return None


def _regla_idempotencia(n):
    # A ∧ A ≡ A   ;   A ∨ A ≡ A
    if isinstance(n, (Y, O)):
        unicos = list(dict.fromkeys(n.args))      # quita repetidos, conserva el orden
        if len(unicos) < len(n.args):
            return (y_ if isinstance(n, Y) else o_)(unicos)
    return None


def _regla_complemento(n):
    # A ∧ ¬A ≡ 0   ;   A ∨ ¬A ≡ 1
    if isinstance(n, (Y, O)):
        conjunto = set(n.args)
        for a in n.args:
            if No(a) in conjunto:
                return FALSO if isinstance(n, Y) else VERDADERO
    return None


def _regla_absorcion(n):
    # A ∨ (A ∧ B) ≡ A   ;   A ∧ (A ∨ B) ≡ A
    # Generalizada: si los términos de un argumento están contenidos en los
    # de otro, el más grande sobra.
    if isinstance(n, Y):
        dual = O
    elif isinstance(n, O):
        dual = Y
    else:
        return None
    partes = [set(a.args) if isinstance(a, dual) else {a} for a in n.args]
    for i in range(len(n.args)):
        for j in range(len(n.args)):
            if i != j and partes[i] <= partes[j] and (partes[i] != partes[j] or i < j):
                resto = [a for k, a in enumerate(n.args) if k != j]
                return (y_ if isinstance(n, Y) else o_)(resto)
    return None


def _regla_distributiva(n):
    # (A ∧ B) ∨ (A ∧ C) ≡ A ∧ (B ∨ C)      (sacar factor común)
    # (A ∨ B) ∧ (A ∨ C) ≡ A ∨ (B ∧ C)
    # Solo se usa "hacia atrás" (factorizar): siempre reduce literales.
    if isinstance(n, O):
        dual, externo, interno = Y, y_, o_
        construir = o_
    elif isinstance(n, Y):
        dual, externo, interno = O, o_, y_
        construir = y_
    else:
        return None

    def elementos(a):
        return list(a.args) if isinstance(a, dual) else [a]

    listas = [elementos(a) for a in n.args]
    conteo: dict = defaultdict(int)
    for lst in listas:
        for f in set(lst):
            conteo[f] += 1
    candidatos = [f for f, c in conteo.items() if c >= 2]
    if not candidatos:
        return None
    # el factor más repetido; en empate, el que aparece primero
    orden = [f for lst in listas for f in lst]
    f = max(candidatos, key=lambda x: (conteo[x], -orden.index(x)))

    grupo = [i for i, lst in enumerate(listas) if f in lst]
    restos = [externo([x for x in listas[i] if x != f]) for i in grupo]
    factorizado = externo([f, interno(restos)])
    nuevos = []
    for i, a in enumerate(n.args):
        if i == grupo[0]:
            nuevos.append(factorizado)
        elif i not in grupo:
            nuevos.append(a)
    return construir(nuevos)


# Orden de prioridad: primero lo que simplifica "gratis", al final factorizar.
_REGLAS = [
    ("Doble negación", _regla_doble_negacion),
    ("Negación de constante", _regla_negacion_constante),
    ("De Morgan", _regla_de_morgan),
    ("Asociativa", _regla_asociativa),
    ("Dominación", _regla_dominacion),
    ("Identidad", _regla_identidad),
    ("Idempotencia", _regla_idempotencia),
    ("Complemento", _regla_complemento),
    ("Absorción", _regla_absorcion),
    ("Distributiva (factor común)", _regla_distributiva),
]


@dataclass
class Paso:
    """Un paso de la traza: qué ley se aplicó y cómo quedó la fórmula."""
    numero: int
    ley: str
    antes: Expr        # subexpresión antes de aplicar la ley
    despues: Expr      # subexpresión después
    expresion: Expr    # fórmula completa tras el paso


def _una_vez(nodo: Expr):
    """Aplica UNA ley en el primer lugar donde sea posible (hijos primero).
    Devuelve (árbol_nuevo, ley, antes, después) o None si ya no hay nada que hacer."""
    if isinstance(nodo, No):
        r = _una_vez(nodo.arg)
        if r:
            nuevo, ley, antes, despues = r
            return No(nuevo), ley, antes, despues
    elif isinstance(nodo, (Y, O)):
        for i, hijo in enumerate(nodo.args):
            r = _una_vez(hijo)
            if r:
                nuevo, ley, antes, despues = r
                args = nodo.args[:i] + (nuevo,) + nodo.args[i + 1:]
                return type(nodo)(args), ley, antes, despues
    for nombre, regla in _REGLAS:
        nuevo = regla(nodo)
        if nuevo is not None:
            return nuevo, nombre, nodo, nuevo
    return None


def simplificar(e: Expr, max_pasos: int = 1000) -> tuple[Expr, list[Paso]]:
    """Aplica las leyes hasta llegar a un punto fijo. Devuelve (resultado, traza)."""
    traza: list[Paso] = []
    actual = e
    while True:
        r = _una_vez(actual)
        if r is None:
            return actual, traza
        actual, ley, antes, despues = r
        traza.append(Paso(len(traza) + 1, ley, antes, despues, actual))
        if len(traza) >= max_pasos:           # salvaguarda
            raise RuntimeError("Simplificación sin convergencia.")


# ======================================================================
# 6. TABLA DE VERDAD Y VERIFICACIÓN DE EQUIVALENCIA
#    φ ≡ ψ  si y solo si  ∀ asignación: φ = ψ   (φ ↔ ψ es tautología)
# ======================================================================
@dataclass
class Equivalencia:
    variables: list[str]
    filas: list[tuple]            # (valores, valor_original, valor_simplificada)
    equivalentes: bool
    contraejemplo: Optional[dict]


def verificar_equivalencia(a: Expr, b: Expr,
                           vars_: Optional[list[str]] = None) -> Equivalencia:
    """Compara a y b en las 2^n filas de la tabla de verdad."""
    if vars_ is None:
        vars_ = variables(a) + [v for v in variables(b) if v not in variables(a)]
    if len(vars_) > MAX_VARIABLES:
        raise ErrorLimite(
            f"La consulta tiene {len(vars_)} variables; el máximo es {MAX_VARIABLES}."
        )
    filas, contra = [], None
    for valores in itertools.product((True, False), repeat=len(vars_)):
        asign = dict(zip(vars_, valores))
        va, vb = evaluar(a, asign), evaluar(b, asign)
        filas.append((valores, va, vb))
        if va != vb and contra is None:
            contra = asign
    return Equivalencia(vars_, filas, contra is None, contra)


# ======================================================================
# 7. QUINE–McCLUSKEY (minimización de la forma normal disyuntiva)
#    Un implicante se escribe como cadena sobre {0,1,-}; «-» = no importa.
# ======================================================================
def _combinar(a: str, b: str) -> Optional[str]:
    """Une dos implicantes que difieren en exactamente un bit."""
    dif = -1
    for i, (x, y) in enumerate(zip(a, b)):
        if x != y:
            if x == "-" or y == "-" or dif != -1:
                return None
            dif = i
    return None if dif == -1 else a[:dif] + "-" + a[dif + 1:]


def _cubre(implicante: str, minterm_bin: str) -> bool:
    return all(i == "-" or i == b for i, b in zip(implicante, minterm_bin))


def _literales_implicante(imp: str) -> int:
    return sum(1 for c in imp if c != "-")


def _absorber(conjuntos: set) -> set:
    """Petrick: elimina los productos que contienen a otro más pequeño."""
    resultado: list = []
    for t in sorted(conjuntos, key=len):
        if not any(r <= t for r in resultado):
            resultado.append(t)
    return set(resultado)


def _petrick(restantes: list[int], primos: list[str],
             cobertura: dict) -> list[str]:
    """Elige el conjunto mínimo de primos que cubre los minterminos restantes."""
    productos = {frozenset()}
    for m in restantes:
        suma = [i for i, p in enumerate(primos) if m in cobertura[p]]
        productos = _absorber({t | {i} for t in productos for i in suma})
        if len(productos) > 2000:                      # respaldo voraz
            return _voraz(restantes, primos, cobertura)
    mejor = min(productos, key=lambda t: (len(t),
                                          sum(_literales_implicante(primos[i]) for i in t)))
    return [primos[i] for i in sorted(mejor)]


def _voraz(restantes, primos, cobertura):
    falta, elegidos = set(restantes), []
    while falta:
        p = max(primos, key=lambda q: len(falta & set(cobertura[q])))
        elegidos.append(p)
        falta -= set(cobertura[p])
    return elegidos


def quine_mccluskey(minterminos: list[int], n: int) -> dict:
    """Devuelve primos, esenciales, selección y todas las rondas (para mostrarlas)."""
    bin_ = {m: format(m, f"0{n}b") for m in minterminos}
    actual = set(bin_.values())
    rondas, primos = [], set()
    while actual:
        grupos: dict[int, list[str]] = defaultdict(list)
        for imp in sorted(actual):
            grupos[imp.count("1")].append(imp)
        usados, siguiente, combinaciones = set(), set(), []
        for k in sorted(grupos):
            for a in grupos[k]:
                for b in grupos.get(k + 1, []):
                    c = _combinar(a, b)
                    if c:
                        usados.update((a, b))
                        siguiente.add(c)
                        combinaciones.append([a, b, c])
        sin_combinar = sorted(actual - usados)
        primos.update(sin_combinar)
        rondas.append({
            "grupos": [{"unos": k, "implicantes": grupos[k]} for k in sorted(grupos)],
            "combinaciones": combinaciones,
            "primos": sin_combinar,
        })
        actual = siguiente

    primos = sorted(primos)
    cobertura = {p: [m for m in minterminos if _cubre(p, bin_[m])] for p in primos}
    esenciales = []
    for m in minterminos:
        cands = [p for p in primos if _cubre(p, bin_[m])]
        if len(cands) == 1 and cands[0] not in esenciales:
            esenciales.append(cands[0])
    cubiertos = {m for p in esenciales for m in cobertura[p]}
    restantes = [m for m in minterminos if m not in cubiertos]
    seleccion = list(esenciales)
    if restantes:
        seleccion += [p for p in _petrick(restantes, primos, cobertura)
                      if p not in seleccion]
    return {
        "minterminos": list(minterminos),
        "minterminos_bin": [bin_[m] for m in minterminos],
        "rondas": rondas,
        "primos": primos,
        "cobertura": {p: cobertura[p] for p in primos},
        "esenciales": esenciales,
        "seleccion": sorted(seleccion),
    }


def _implicante_a_expr(imp: str, nombres: list[str]) -> Expr:
    lits = [Var(v) if c == "1" else No(Var(v))
            for v, c in zip(nombres, imp) if c != "-"]
    return y_(lits)


def forma_minima_qm(e: Expr) -> tuple[Expr, dict]:
    """Forma normal disyuntiva mínima de e por Quine–McCluskey."""
    nombres = variables(e)
    n = len(nombres)
    if n > MAX_VARIABLES:
        raise ErrorLimite(f"Quine–McCluskey limitado a {MAX_VARIABLES} variables.")
    minterminos = [
        i for i in range(2 ** n)
        if evaluar(e, {v: bool((i >> (n - 1 - k)) & 1) for k, v in enumerate(nombres)})
    ]
    info = {"variables": nombres}
    if not minterminos:                       # contradicción
        info.update(minterminos=[], rondas=[], primos=[], esenciales=[], seleccion=[])
        return FALSO, info
    if len(minterminos) == 2 ** n:            # tautología
        info.update(minterminos=minterminos, rondas=[], primos=["-" * n],
                    esenciales=["-" * n], seleccion=["-" * n])
        return VERDADERO, info
    info.update(quine_mccluskey(minterminos, n))
    dnf = o_([_implicante_a_expr(p, nombres) for p in info["seleccion"]])
    return dnf, info


# ======================================================================
# 8. COLECCIÓN DE PRUEBA (≥ 1000 ofertas) Y CONTADOR DE COMPARACIONES
# ======================================================================
TECNOLOGIAS = ["python", "java", "javascript", "php", "c#", "go", "ruby", "kotlin"]
MODALIDADES = ["remoto", "híbrido", "presencial"]
NIVELES = ["junior", "semi", "senior"]
EXTRAS = ["sql", "docker", "aws", "git", "react", "linux", "inglés", "agile"]


@dataclass(frozen=True)
class Oferta:
    id: int
    titulo: str
    terminos: frozenset


def generar_ofertas(n: int = 1000, semilla: int = 2026) -> list[Oferta]:
    """Genera n ofertas de empleo sintéticas (reproducibles con la semilla)."""
    rng = random.Random(semilla)
    ofertas = []
    for i in range(1, n + 1):
        tec = rng.choice(TECNOLOGIAS)
        mod = rng.choice(MODALIDADES)
        niv = rng.choices(NIVELES, weights=[3, 4, 3])[0]
        extras = rng.sample(EXTRAS, rng.randint(0, 3))
        ofertas.append(Oferta(
            id=i,
            titulo=f"Desarrollador/a {tec} · {niv} · {mod}",
            terminos=frozenset([tec, mod, niv, *extras]),
        ))
    return ofertas


@dataclass
class Contador:
    comparaciones: int = 0


def evaluar_en_documento(e: Expr, terminos: frozenset, c: Contador) -> bool:
    """Evalúa la consulta sobre un documento con cortocircuito.
    Cada pregunta «¿el documento contiene el término t?» cuenta 1 comparación."""
    if isinstance(e, Var):
        c.comparaciones += 1
        return e.nombre in terminos
    if isinstance(e, Const):
        return e.valor
    if isinstance(e, No):
        return not evaluar_en_documento(e.arg, terminos, c)
    if isinstance(e, Y):
        for a in e.args:
            if not evaluar_en_documento(a, terminos, c):
                return False
        return True
    for a in e.args:
        if evaluar_en_documento(a, terminos, c):
            return True
    return False


def ejecutar_consulta(e: Expr, ofertas: list[Oferta]) -> tuple[list[int], int]:
    """(ids de las ofertas que cumplen, comparaciones realizadas)."""
    c = Contador()
    ids = [o.id for o in ofertas if evaluar_en_documento(e, o.terminos, c)]
    return ids, c.comparaciones


def comparar_en_coleccion(original: Expr, final: Expr, ofertas: list[Oferta]) -> dict:
    """Mide el costo de la consulta original frente a la optimizada."""
    N = len(ofertas)
    L0, L1 = contar_literales(original), contar_literales(final)
    ids0, real0 = ejecutar_consulta(original, ofertas)
    ids1, real1 = ejecutar_consulta(final, ofertas)

    def ahorro(a, b):
        return round(100 * (a - b) / a, 1) if a else 0.0

    return {
        "N": N,
        "literales_antes": L0, "literales_despues": L1,
        "peor_caso_antes": N * L0, "peor_caso_despues": N * L1,
        "ahorro_peor_caso_pct": ahorro(N * L0, N * L1),
        "reales_antes": real0, "reales_despues": real1,
        "ahorro_real_pct": ahorro(real0, real1),
        "resultados_antes": len(ids0), "resultados_despues": len(ids1),
        "mismos_resultados": ids0 == ids1,
    }


# ======================================================================
# 9. FLUJO COMPLETO
# ======================================================================
@dataclass
class Resultado:
    texto: str
    original: Expr
    variables: list[str]
    algebraica: Expr
    traza: list[Paso]
    qm_dnf: Optional[Expr] = None
    qm_info: Optional[dict] = None
    qm_final: Optional[Expr] = None
    traza_qm: list[Paso] = field(default_factory=list)
    final: Expr = None
    metodo: str = "algebraica"
    equivalencia: Optional[Equivalencia] = None
    aviso: str = ""


def optimizar(texto: str) -> Resultado:
    """Consulta (texto) -> consulta optimizada, verificada y con su traza."""
    original = parsear(texto)
    vs = variables(original)
    algebraica, traza = simplificar(original)
    res = Resultado(texto, original, vs, algebraica, traza, final=algebraica)

    if len(vs) <= MAX_VARIABLES:
        dnf, info = forma_minima_qm(original)
        qm_final, traza_qm = simplificar(dnf)
        res.qm_dnf, res.qm_info, res.qm_final, res.traza_qm = dnf, info, qm_final, traza_qm
        if contar_literales(qm_final) < contar_literales(algebraica):
            res.final, res.metodo = qm_final, "quine-mccluskey"
        res.equivalencia = verificar_equivalencia(original, res.final, vs)
        if not res.equivalencia.equivalentes:           # no debería ocurrir
            raise ErrorConsulta("Error interno: la versión simplificada no es equivalente.")
    else:
        res.aviso = (f"Más de {MAX_VARIABLES} variables: se aplicaron las leyes algebraicas "
                     "pero no se verificó con tabla de verdad ni Quine–McCluskey.")
    return res


def optimizar_a_dict(texto: str, n_ofertas: int = 1000, semilla: int = 2026) -> dict:
    """Todo el resultado en un diccionario JSON (lo usa la página web)."""
    r = optimizar(texto)
    paso = lambda p: {"n": p.numero, "ley": p.ley, "antes": a_texto(p.antes),
                      "despues": a_texto(p.despues), "expresion": a_texto(p.expresion),
                      "arbol": a_dict(p.expresion)}
    eq = r.equivalencia
    out = {
        "consulta": texto,
        "tokens": [{"tipo": t.tipo, "valor": t.valor} for t in tokenizar(texto)],
        "variables": r.variables,
        "original": {"texto": a_texto(r.original), "palabras": a_texto(r.original, "palabras"),
                     "arbol": a_dict(r.original), "literales": contar_literales(r.original)},
        "traza": [paso(p) for p in r.traza],
        "algebraica": {"texto": a_texto(r.algebraica), "literales": contar_literales(r.algebraica)},
        "qm": None,
        "final": {"texto": a_texto(r.final), "palabras": a_texto(r.final, "palabras"),
                  "arbol": a_dict(r.final), "literales": contar_literales(r.final),
                  "metodo": r.metodo},
        "equivalencia": None,
        "aviso": r.aviso,
        "coleccion": comparar_en_coleccion(r.original, r.final, generar_ofertas(n_ofertas, semilla)),
    }
    if r.qm_info is not None:
        out["qm"] = {**r.qm_info, "dnf": a_texto(r.qm_dnf), "dnf_factorizada": a_texto(r.qm_final),
                     "traza_post": [paso(p) for p in r.traza_qm]}
    if eq is not None:
        out["equivalencia"] = {
            "variables": eq.variables, "equivalentes": eq.equivalentes,
            "filas": [{"valores": [int(v) for v in vals], "original": int(a), "optimizada": int(b)}
                      for vals, a, b in eq.filas],
        }
    return out


# ======================================================================
# 10. SALIDA EN CONSOLA
# ======================================================================
def _bit(b: bool) -> str:
    return "1" if b else "0"


def imprimir_tabla(eq: Equivalencia) -> None:
    cab = " ".join(f"{v[:9]:>9}" for v in eq.variables) + " | original | optimizada"
    print("   " + cab)
    print("   " + "-" * len(cab))
    for vals, a, b in eq.filas:
        fila = " ".join(f"{_bit(v):>9}" for v in vals)
        print(f"   {fila} | {_bit(a):^8} | {_bit(b):^10}")


def imprimir_reporte(r: Resultado, ofertas: list[Oferta], detalle: bool = False) -> None:
    L0, L1 = contar_literales(r.original), contar_literales(r.final)
    print("=" * 72)
    print(f"Consulta:     {r.texto}")
    print(f"Fórmula:      {a_texto(r.original)}      (L = {L0}, variables = {len(r.variables)})")

    print("\n-- Traza de leyes aplicadas " + "-" * 44)
    if not r.traza:
        print("   (ninguna ley aplica: la consulta ya está simplificada)")
    for p in r.traza:
        print(f"{p.numero:>3}. {p.ley:<28} {a_texto(p.antes)}  ⇒  {a_texto(p.despues)}")
    print(f"   Resultado algebraico: {a_texto(r.algebraica)}   (L = {contar_literales(r.algebraica)})")

    if r.qm_info is not None:
        qm = r.qm_info
        print("\n-- Quine–McCluskey " + "-" * 53)
        print(f"   Minterminos ({len(qm['minterminos'])} de {2 ** len(r.variables)}): {qm['minterminos']}")
        print(f"   Implicantes primos: {qm['primos']}")
        print(f"   Esenciales: {qm['esenciales']}   Selección: {qm['seleccion']}")
        print(f"   FND mínima: {a_texto(r.qm_dnf)}  →  factorizada: {a_texto(r.qm_final)}"
              f"   (L = {contar_literales(r.qm_final)})")
        if detalle:
            for k, ronda in enumerate(qm["rondas"], 1):
                print(f"   Ronda {k}:")
                for g in ronda["grupos"]:
                    print(f"      {g['unos']} unos: {g['implicantes']}")
                for a, b, c in ronda["combinaciones"]:
                    print(f"      {a} + {b} -> {c}")
    if r.aviso:
        print(f"\n   AVISO: {r.aviso}")

    print("\n-- Resultado " + "-" * 59)
    print(f"   Optimizada ({r.metodo}): {a_texto(r.final)}")
    print(f"                    en palabras: {a_texto(r.final, 'palabras')}")
    print(f"   Literales: {L0} → {L1}")

    if r.equivalencia is not None:
        eq = r.equivalencia
        marca = "SÍ" if eq.equivalentes else "NO"
        print(f"\n-- Verificación por tabla de verdad ({len(eq.filas)} filas): equivalentes = {marca}")
        if len(r.variables) <= 4 or detalle:
            imprimir_tabla(eq)

    est = comparar_en_coleccion(r.original, r.final, ofertas)
    print(f"\n-- Colección de {est['N']} ofertas " + "-" * 40)
    print(f"   Peor caso C = N × L : {est['peor_caso_antes']:>7} → {est['peor_caso_despues']:>7}"
          f"   (ahorro {est['ahorro_peor_caso_pct']} %)")
    print(f"   Comparaciones reales: {est['reales_antes']:>7} → {est['reales_despues']:>7}"
          f"   (ahorro {est['ahorro_real_pct']} %, con cortocircuito)")
    print(f"   Resultados: {est['resultados_antes']} → {est['resultados_despues']}"
          f"   mismos resultados = {'SÍ' if est['mismos_resultados'] else 'NO'}")
    print()


CONSULTAS_DEMO = [
    "(R AND S) OR (R AND NOT S)",
    "NOT (NOT A OR NOT B) OR (A AND B AND C)",
    "python AND (remoto OR híbrido) AND NOT senior",
    "(python AND remoto) OR (python AND híbrido) OR (python AND presencial)",
    "NOT (python OR java) AND NOT (NOT sql)",
    "python OR (python AND sql)",
]


def main(argv: Optional[list[str]] = None) -> int:
    ap = argparse.ArgumentParser(description="Optimizador de consultas con Álgebra de Boole")
    ap.add_argument("consulta", nargs="?", help="consulta a optimizar (si se omite, corre la demostración)")
    ap.add_argument("-n", "--ofertas", type=int, default=1000, help="número de ofertas (≥ 1000 recomendado)")
    ap.add_argument("-s", "--semilla", type=int, default=2026, help="semilla del generador")
    ap.add_argument("-v", "--detalle", action="store_true", help="muestra rondas de Quine–McCluskey y tabla completa")
    args = ap.parse_args(argv)

    ofertas = generar_ofertas(args.ofertas, args.semilla)
    consultas = [args.consulta] if args.consulta else CONSULTAS_DEMO
    for q in consultas:
        try:
            imprimir_reporte(optimizar(q), ofertas, args.detalle)
        except ErrorConsulta as err:
            print(f"Error en la consulta «{q}»: {err}")
            if args.consulta:
                return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
