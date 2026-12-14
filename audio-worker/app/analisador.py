"""Acordes (Chordino/NNLS-Chroma), BPM e batidas (librosa) e tom (perfis de Krumhansl-Kessler).

As funções puras (normalizar_acorde, montar_trechos, estimar_tom) não dependem das bibliotecas
de áudio e são testadas isoladamente; Chordino e librosa só são importados em `analisar`.
"""

from __future__ import annotations

import logging
import math
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable, Sequence

from .erros import FalhaAnalise

log = logging.getLogger(__name__)

VERSAO_ANALISADOR = "chordino-1.0"
# Trechos mais curtos que isso são ruído do detector: viram parte do acorde anterior.
DURACAO_MINIMA_TRECHO = 0.3
MAX_BATIDAS = 3600
TAXA_ANALISE = 22050

# Mesmo formato aceito pelo backend (dto/webhook-analise.dto.ts).
ACORDE_VALIDO = re.compile(r"^(N|[A-G][#b]?[a-z0-9#b+()]{0,10}(/[A-G][#b]?)?)$")
_RAIZ = re.compile(r"^([A-G][#b]?)(.*)$")

TONS_MAIORES = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]
TONS_MENORES = ["Cm", "C#m", "Dm", "Ebm", "Em", "Fm", "F#m", "Gm", "G#m", "Am", "Bbm", "Bm"]
# Krumhansl & Kessler (1982), a partir de Dó.
PERFIL_MAIOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
PERFIL_MENOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]


@dataclass(frozen=True)
class ResultadoAnalise:
    duracao_seg: float
    tom: str | None
    bpm: float | None
    batidas: list[float]
    acordes: list[dict]


# ─── Funções puras ───────────────────────────────────────────────────────────


def normalizar_acorde(rotulo: str | None) -> str:
    """Rótulo do Chordino → formato aceito pelo backend. Rótulo estranho fica só com raiz (+ "m")."""
    texto = (rotulo or "").strip()
    if not texto or texto.upper() in ("N", "X"):
        return "N"
    if ACORDE_VALIDO.match(texto):
        return texto
    combinacao = _RAIZ.match(texto)
    if not combinacao:
        return "N"
    raiz, resto = combinacao.groups()
    menor = resto.startswith("m") and not resto.startswith("maj")
    return raiz + ("m" if menor else "")


def montar_trechos(
    mudancas: Iterable[tuple[float, str]],
    duracao: float,
    minimo: float = DURACAO_MINIMA_TRECHO,
) -> list[dict]:
    """Mudanças de acorde (instante, rótulo) → trechos contíguos de 0 até `duracao`.

    Vizinhos iguais são unidos e trechos menores que `minimo` são absorvidos pelo anterior.
    """
    if duracao <= 0:
        return []
    ordenadas = sorted(
        (max(0.0, float(t)), normalizar_acorde(c))
        for t, c in mudancas
        if math.isfinite(float(t)) and float(t) < duracao
    )
    if not ordenadas or ordenadas[0][0] > 0:
        ordenadas.insert(0, (0.0, "N"))

    trechos: list[list] = []
    for i, (inicio, acorde) in enumerate(ordenadas):
        fim = ordenadas[i + 1][0] if i + 1 < len(ordenadas) else duracao
        if fim <= inicio:
            continue
        if trechos and (acorde == trechos[-1][2] or fim - inicio < minimo):
            trechos[-1][1] = fim
        else:
            trechos.append([inicio, fim, acorde])

    # O primeiro trecho não tem anterior para absorvê-lo: se for curto, o seguinte começa em 0.
    if len(trechos) > 1 and trechos[0][1] - trechos[0][0] < minimo:
        trechos[1][0] = 0.0
        trechos.pop(0)

    return [
        {"inicio": round(inicio, 2), "fim": round(fim, 2), "acorde": acorde}
        for inicio, fim, acorde in trechos
    ]


def _correlacao(a: Sequence[float], b: Sequence[float]) -> float:
    media_a, media_b = sum(a) / len(a), sum(b) / len(b)
    da = [x - media_a for x in a]
    db = [x - media_b for x in b]
    denominador = math.sqrt(sum(x * x for x in da) * sum(x * x for x in db))
    return sum(x * y for x, y in zip(da, db)) / denominador if denominador else 0.0


def estimar_tom(croma_medio: Sequence[float]) -> str | None:
    """Tom pela maior correlação do cromagrama médio com os 24 perfis maiores/menores."""
    croma = [float(x) for x in croma_medio]
    if len(croma) != 12 or max(croma) - min(croma) < 1e-9:
        return None
    melhor, nome = -2.0, None
    for tonica in range(12):
        # Perfil girado para a tônica: posição (tonica + i) recebe o peso do grau i.
        for perfil, nomes in ((PERFIL_MAIOR, TONS_MAIORES), (PERFIL_MENOR, TONS_MENORES)):
            girado = [perfil[(i - tonica) % 12] for i in range(12)]
            valor = _correlacao(croma, girado)
            if valor > melhor:
                melhor, nome = valor, nomes[tonica]
    return nome


def limpar_batidas(batidas: Iterable[float], duracao: float) -> list[float]:
    resultado: list[float] = []
    for t in batidas:
        valor = round(float(t), 2)
        if 0 <= valor <= duracao and (not resultado or valor > resultado[-1]):
            resultado.append(valor)
    return resultado[:MAX_BATIDAS]


# ─── Análise do arquivo ──────────────────────────────────────────────────────


def extrair_mudancas(caminho_wav: Path) -> list[tuple[float, str]]:
    from chord_extractor.extractors import Chordino

    chordino = Chordino(roll_on=1)
    return [(float(m.timestamp), str(m.chord)) for m in chordino.extract(str(caminho_wav))]


def analisar(caminho_wav: Path) -> ResultadoAnalise:
    import librosa
    import numpy as np

    y, sr = librosa.load(str(caminho_wav), sr=TAXA_ANALISE, mono=True)
    duracao = len(y) / sr if sr else 0.0
    if duracao < 1 or float(np.max(np.abs(y))) < 1e-4:
        raise FalhaAnalise("formato_invalido", "O áudio está vazio ou em silêncio.")

    tempo, batidas = librosa.beat.beat_track(y=y, sr=sr, units="time")
    bpm = float(np.atleast_1d(tempo)[0])
    croma = librosa.feature.chroma_cqt(y=y, sr=sr)
    tom = estimar_tom(croma.mean(axis=1).tolist())

    mudancas = extrair_mudancas(caminho_wav)
    return ResultadoAnalise(
        duracao_seg=duracao,
        tom=tom,
        bpm=round(bpm, 1) if math.isfinite(bpm) and bpm > 0 else None,
        batidas=limpar_batidas(np.atleast_1d(batidas).tolist(), duracao),
        acordes=montar_trechos(mudancas, duracao),
    )
