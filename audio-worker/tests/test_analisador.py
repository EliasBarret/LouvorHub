import pytest

from app.analisador import (
    PERFIL_MAIOR,
    PERFIL_MENOR,
    estimar_tom,
    limpar_batidas,
    montar_trechos,
    normalizar_acorde,
)


@pytest.mark.parametrize(
    "rotulo,esperado",
    [
        ("C", "C"),
        ("F#m", "F#m"),
        ("Bbmaj7", "Bbmaj7"),
        ("C#m7b5", "C#m7b5"),
        ("E/G#", "E/G#"),
        ("Cm/Eb", "Cm/Eb"),
        ("Caug", "Caug"),
        ("Bdim7", "Bdim7"),
        ("N", "N"),
        ("", "N"),
        (None, "N"),
        ("X", "N"),
        ("Am7 (estranho)", "Am"),
        ("Gmaj7 ?", "G"),
        ("lixo", "N"),
    ],
)
def test_normalizar_acorde(rotulo, esperado):
    assert normalizar_acorde(rotulo) == esperado


def test_trechos_contiguos_de_zero_ate_a_duracao():
    trechos = montar_trechos([(0.5, "G"), (2.0, "D/F#"), (4.0, "Em")], duracao=6.0)
    assert trechos == [
        {"inicio": 0.0, "fim": 0.5, "acorde": "N"},
        {"inicio": 0.5, "fim": 2.0, "acorde": "G"},
        {"inicio": 2.0, "fim": 4.0, "acorde": "D/F#"},
        {"inicio": 4.0, "fim": 6.0, "acorde": "Em"},
    ]


def test_une_vizinhos_iguais_e_absorve_trechos_curtos():
    mudancas = [(0.0, "G"), (2.0, "G"), (3.0, "D"), (3.1, "G"), (5.0, "C")]
    assert montar_trechos(mudancas, duracao=7.0) == [
        {"inicio": 0.0, "fim": 5.0, "acorde": "G"},
        {"inicio": 5.0, "fim": 7.0, "acorde": "C"},
    ]


def test_primeiro_trecho_curto_vira_parte_do_seguinte():
    assert montar_trechos([(0.0, "N"), (0.1, "A")], duracao=4.0) == [
        {"inicio": 0.0, "fim": 4.0, "acorde": "A"},
    ]


def test_ignora_mudancas_depois_do_fim_e_sem_mudancas_vira_silencio():
    assert montar_trechos([(10.0, "G")], duracao=3.0) == [
        {"inicio": 0.0, "fim": 3.0, "acorde": "N"},
    ]
    assert montar_trechos([], duracao=0) == []


def test_arredonda_para_duas_casas():
    trechos = montar_trechos([(0.0, "C"), (1.23456, "G")], duracao=2.98765)
    assert trechos[1] == {"inicio": 1.23, "fim": 2.99, "acorde": "G"}


def _girar(perfil, tonica):
    return [perfil[(i - tonica) % 12] for i in range(12)]


@pytest.mark.parametrize(
    "perfil,tonica,esperado",
    [
        (PERFIL_MAIOR, 0, "C"),
        (PERFIL_MAIOR, 7, "G"),
        (PERFIL_MAIOR, 10, "Bb"),
        (PERFIL_MAIOR, 6, "F#"),
        (PERFIL_MENOR, 9, "Am"),
        (PERFIL_MENOR, 4, "Em"),
        (PERFIL_MENOR, 1, "C#m"),
    ],
)
def test_estimar_tom_reconhece_o_proprio_perfil(perfil, tonica, esperado):
    assert estimar_tom(_girar(perfil, tonica)) == esperado


def test_estimar_tom_por_notas_da_escala():
    # Notas de Ré maior (D E F# G A B C#), com tônica e dominante reforçadas.
    croma = [0.0] * 12
    for nota, peso in {2: 3, 4: 1, 6: 2, 7: 1.5, 9: 2.5, 11: 1, 1: 0.8}.items():
        croma[nota] = peso
    assert estimar_tom(croma) == "D"


def test_estimar_tom_sem_informacao():
    assert estimar_tom([0.0] * 12) is None
    assert estimar_tom([1.0, 2.0]) is None


def test_limpar_batidas():
    assert limpar_batidas([0.123, 0.5, 0.5, 0.4, 1.0, 9.0], duracao=2.0) == [0.12, 0.5, 1.0]
