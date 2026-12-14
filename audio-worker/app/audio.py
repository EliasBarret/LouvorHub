"""ffprobe/ffmpeg: duração e conversão para WAV mono (formato que o analisador espera)."""

from __future__ import annotations

import subprocess
from pathlib import Path

from .erros import FalhaAnalise

TAXA_AMOSTRAGEM = 44100


def duracao_seg(caminho: Path) -> float:
    """Duração pelo container; falha de leitura significa que não é um áudio válido."""
    try:
        saida = subprocess.run(
            [
                "ffprobe", "-v", "error",
                "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1",
                str(caminho),
            ],
            capture_output=True, text=True, timeout=60, check=True,
        ).stdout.strip()
        duracao = float(saida)
    except (subprocess.SubprocessError, ValueError) as erro:
        raise FalhaAnalise("formato_invalido", "Não foi possível ler o arquivo de áudio.") from erro
    if duracao <= 0:
        raise FalhaAnalise("formato_invalido", "O arquivo de áudio está vazio.")
    return duracao


def converter_para_wav(origem: Path, destino: Path) -> Path:
    try:
        subprocess.run(
            [
                "ffmpeg", "-nostdin", "-y", "-loglevel", "error",
                "-i", str(origem),
                "-vn", "-ac", "1", "-ar", str(TAXA_AMOSTRAGEM),
                str(destino),
            ],
            capture_output=True, timeout=300, check=True,
        )
    except subprocess.SubprocessError as erro:
        raise FalhaAnalise("formato_invalido", "Não foi possível converter o áudio.") from erro
    return destino
