"""Análise real (Chordino + librosa) sobre um áudio sintético com acordes e andamento conhecidos.

Roda dentro do container (precisa de ffmpeg, librosa e chord-extractor); fora dele é pulado.
"""

import shutil
import subprocess

import pytest

np = pytest.importorskip("numpy")
sf = pytest.importorskip("soundfile")
pytest.importorskip("librosa")
pytest.importorskip("chord_extractor")

from app import analisador, audio  # noqa: E402

SR = 44100
BPM = 120
SEG_POR_ACORDE = 2.0  # 1 compasso de 4/4 a 120 BPM
# I – V – vi – IV em Dó maior, como num louvor; MIDI das notas (baixo + tríade).
PROGRESSAO = [
    ("C", [36, 60, 64, 67]),
    ("G", [43, 59, 62, 67]),
    ("Am", [45, 60, 64, 69]),
    ("F", [41, 60, 65, 69]),
]
REPETICOES = 4


def _nota(midi: int, duracao: float) -> "np.ndarray":
    t = np.arange(int(SR * duracao)) / SR
    f = 440.0 * 2 ** ((midi - 69) / 12)
    som = sum(np.sin(2 * np.pi * f * h * t) / h**1.5 for h in range(1, 6))
    envelope = np.minimum(1, t / 0.02) * np.exp(-t * 0.6)
    return som * envelope


def _percussao(duracao: float) -> "np.ndarray":
    """Ruído curto de banda larga (como caixa/chimbal): é o transiente que marca a batida."""
    t = np.arange(int(SR * duracao)) / SR
    ruido = np.random.default_rng(42).uniform(-1, 1, len(t))
    return ruido * np.exp(-t * 60)


@pytest.fixture
def musica(tmp_path):
    partes = []
    for _ in range(REPETICOES):
        for _nome, notas in PROGRESSAO:
            trecho = sum(_nota(n, SEG_POR_ACORDE) for n in notas)
            batida = 60 / BPM
            for i in range(int(SEG_POR_ACORDE / batida)):
                inicio = int(i * batida * SR)
                pulso = _percussao(0.1)
                trecho[inicio : inicio + len(pulso)] += 2.0 * pulso[: len(trecho) - inicio]
            partes.append(trecho)
    sinal = np.concatenate(partes)
    sinal = 0.8 * sinal / np.max(np.abs(sinal))
    caminho = tmp_path / "progressao.wav"
    sf.write(caminho, sinal, SR)
    return caminho


def _esperado(t: float) -> str:
    indice = int(t // SEG_POR_ACORDE) % len(PROGRESSAO)
    return PROGRESSAO[indice][0]


def _triade(acorde: str) -> str:
    """Compara só raiz + maior/menor (o detector pode dizer C/E, Am7…)."""
    base = acorde.split("/")[0]
    raiz = base[:2] if len(base) > 1 and base[1] in "#b" else base[:1]
    resto = base[len(raiz):]
    return raiz + ("m" if resto.startswith("m") and not resto.startswith("maj") else "")


def test_detecta_acordes_tom_e_andamento(musica, tmp_path):
    wav = audio.converter_para_wav(musica, tmp_path / "convertido.wav")
    resultado = analisador.analisar(wav)

    duracao_total = SEG_POR_ACORDE * len(PROGRESSAO) * REPETICOES
    assert resultado.duracao_seg == pytest.approx(duracao_total, abs=0.1)
    assert resultado.tom in {"C", "Am"}
    # O rastreador de batidas pode travar no dobro ou na metade do andamento.
    assert any(abs(resultado.bpm - alvo) <= 6 for alvo in (BPM / 2, BPM, BPM * 2))
    assert len(resultado.batidas) > 10

    # Fração do tempo (amostrada a cada 0,1 s) em que o acorde detectado bate com o tocado.
    instantes = np.arange(0.5, duracao_total - 0.5, 0.1)
    acertos = 0
    for t in instantes:
        trecho = next(x for x in resultado.acordes if x["inicio"] <= t < x["fim"])
        acertos += _triade(trecho["acorde"]) == _esperado(t)
    taxa = acertos / len(instantes)
    print(f"\nacertos: {taxa:.0%}  trechos: {[(t['inicio'], t['acorde']) for t in resultado.acordes[:12]]}")
    assert taxa >= 0.7


def test_converte_e_mede_a_duracao(musica, tmp_path):
    if not shutil.which("ffprobe"):
        pytest.skip("sem ffprobe")
    mp3 = tmp_path / "progressao.mp3"
    subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(musica), str(mp3)], check=True)
    assert audio.duracao_seg(mp3) == pytest.approx(32, abs=0.2)
