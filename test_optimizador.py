# -*- coding: utf-8 -*-
"""Pruebas del optimizador.  Ejecutar:  python -m unittest -v test_optimizador"""
import random
import unittest

from optimizador_booleano import (
    ErrorLimite, ErrorSintaxis, No, O, Var, Y,
    a_texto, comparar_en_coleccion, contar_literales, generar_ofertas,
    optimizar, parsear, simplificar, variables, verificar_equivalencia,
)


class TestAnalizador(unittest.TestCase):
    def test_precedencia_y_sobre_o(self):
        # a OR b AND c  ==  a OR (b AND c)
        self.assertEqual(parsear("a OR b AND c"), O((Var("a"), Y((Var("b"), Var("c"))))))

    def test_precedencia_no_sobre_y(self):
        self.assertEqual(parsear("NOT a AND b"), Y((No(Var("a")), Var("b"))))

    def test_parentesis_cambian_precedencia(self):
        self.assertEqual(parsear("(a OR b) AND c"), Y((O((Var("a"), Var("b"))), Var("c"))))

    def test_simbolos_y_palabras_equivalen(self):
        self.assertEqual(parsear("a ∧ ¬b ∨ c"), parsear("a AND NOT b OR c"))

    def test_mayusculas_no_importan(self):
        self.assertEqual(parsear("Python and REMOTO"), parsear("python AND remoto"))

    def test_errores_de_sintaxis(self):
        for mala in ["", "a AND", "(a OR b", "a b", "AND a", "a OR OR b", "()", "a)"]:
            with self.subTest(mala=mala):
                with self.assertRaises(ErrorSintaxis):
                    parsear(mala)


class TestLeyes(unittest.TestCase):
    def simp(self, texto):
        return a_texto(simplificar(parsear(texto))[0])

    def test_de_morgan_y_doble_negacion(self):
        self.assertEqual(self.simp("NOT (NOT a OR NOT b)"), "a ∧ b")

    def test_absorcion(self):
        self.assertEqual(self.simp("a OR (a AND b)"), "a")
        self.assertEqual(self.simp("a AND (a OR b)"), "a")

    def test_idempotencia(self):
        self.assertEqual(self.simp("a AND a AND a"), "a")

    def test_complemento(self):
        self.assertEqual(self.simp("a OR NOT a"), "1")
        self.assertEqual(self.simp("a AND NOT a"), "0")

    def test_identidad_y_dominacion_via_complemento(self):
        self.assertEqual(self.simp("(a OR NOT a) AND b"), "b")
        self.assertEqual(self.simp("(a AND NOT a) OR b"), "b")

    def test_ejemplo_1_del_avance(self):
        r = optimizar("(R AND S) OR (R AND NOT S)")
        self.assertEqual(a_texto(r.final), "r")
        self.assertEqual(contar_literales(r.original), 4)
        self.assertEqual(contar_literales(r.final), 1)
        leyes = [p.ley for p in r.traza]
        self.assertEqual(leyes, ["Distributiva (factor común)", "Complemento", "Identidad"])

    def test_ejemplo_2_del_avance(self):
        r = optimizar("NOT (NOT A OR NOT B) OR (A AND B AND C)")
        self.assertEqual(a_texto(r.final), "a ∧ b")
        self.assertEqual(contar_literales(r.original), 5)
        self.assertEqual(contar_literales(r.final), 2)

    def test_consulta_ya_minima_no_cambia(self):
        r = optimizar("python AND (remoto OR híbrido) AND NOT senior")
        self.assertEqual(contar_literales(r.final), 4)

    def test_factor_comun_triple(self):
        r = optimizar("(p AND x) OR (p AND y) OR (p AND z)")
        self.assertEqual(contar_literales(r.final), 4)       # p ∧ (x ∨ y ∨ z)


class TestQuineMcCluskey(unittest.TestCase):
    def test_qm_encuentra_minimo_que_las_leyes_no_ven(self):
        # Consenso: ab + ¬a c + b c  ≡  ab + ¬a c
        r = optimizar("(a AND b) OR (NOT a AND c) OR (b AND c)")
        self.assertEqual(contar_literales(r.final), 4)
        self.assertTrue(r.equivalencia.equivalentes)

    def test_tautologia_y_contradiccion(self):
        self.assertEqual(a_texto(optimizar("(a AND b) OR NOT a OR NOT b").final), "1")
        self.assertEqual(a_texto(optimizar("(a OR b) AND NOT a AND NOT b").final), "0")


class TestEquivalencia(unittest.TestCase):
    def test_detecta_no_equivalentes(self):
        eq = verificar_equivalencia(parsear("a AND b"), parsear("a OR b"))
        self.assertFalse(eq.equivalentes)
        self.assertIsNotNone(eq.contraejemplo)

    def test_limite_de_variables(self):
        with self.assertRaises(ErrorLimite):
            verificar_equivalencia(parsear(" AND ".join(f"v{i}" for i in range(12))),
                                   parsear("v0"))

    def test_aviso_si_hay_demasiadas_variables(self):
        r = optimizar(" AND ".join(f"v{i}" for i in range(12)))
        self.assertTrue(r.aviso)
        self.assertIsNone(r.equivalencia)


def _aleatoria(rng, nombres, prof):
    if prof == 0 or rng.random() < 0.25:
        v = Var(rng.choice(nombres))
        return No(v) if rng.random() < 0.3 else v
    op = rng.choice(["Y", "O", "NO"])
    if op == "NO":
        return No(_aleatoria(rng, nombres, prof - 1))
    hijos = tuple(_aleatoria(rng, nombres, prof - 1) for _ in range(rng.randint(2, 3)))
    return Y(hijos) if op == "Y" else O(hijos)


class TestPropiedades(unittest.TestCase):
    def test_500_formulas_aleatorias_equivalentes_y_no_mas_largas(self):
        rng = random.Random(7)
        for _ in range(500):
            e = _aleatoria(rng, ["a", "b", "c", "d"], 4)
            texto = a_texto(e, "palabras")
            r = optimizar(texto)
            self.assertTrue(r.equivalencia.equivalentes, texto)
            self.assertLessEqual(contar_literales(r.final), contar_literales(r.original), texto)
            # la rama algebraica sola también debe ser equivalente
            self.assertTrue(verificar_equivalencia(r.original, r.algebraica).equivalentes, texto)

    def test_mismos_resultados_en_1000_ofertas(self):
        ofertas = generar_ofertas(1000)
        self.assertGreaterEqual(len(ofertas), 1000)
        for q in ["python AND (remoto OR híbrido) AND NOT senior",
                  "(python AND remoto) OR (python AND híbrido) OR (python AND presencial)",
                  "NOT (python OR java) AND NOT (NOT sql)",
                  "python OR (python AND sql)"]:
            r = optimizar(q)
            est = comparar_en_coleccion(r.original, r.final, ofertas)
            self.assertTrue(est["mismos_resultados"], q)
            self.assertLessEqual(est["peor_caso_despues"], est["peor_caso_antes"], q)

    def test_generador_es_reproducible(self):
        self.assertEqual(generar_ofertas(50, 1), generar_ofertas(50, 1))


if __name__ == "__main__":
    unittest.main()
