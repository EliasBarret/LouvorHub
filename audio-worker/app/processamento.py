"""Um job do início ao fim: obter o áudio → validar → converter → analisar → montar o callback.

Roda numa thread (CPU pesada). O áudio é sempre apagado no final, com sucesso ou erro.
"""

from __future__ import annotations

import logging
import shutil
from dataclasses import dataclass
from pathlib import Path

from . import analisador, audio, downloader
from .config import Config
from .erros import FalhaAnalise

log = logging.getLogger(__name__)


@dataclass(frozen=True)
class Job:
    analise_id: int
    pasta: Path
    youtube_id: str | None = None
    arquivo: Path | None = None


def processar(job: Job, config: Config) -> dict:
    try:
        titulo = None
        if job.youtube_id:
            baixado = downloader.baixar_audio(
                job.youtube_id,
                job.pasta,
                config.duracao_maxima_seg,
                config.arquivo_cookies,
                config.proxy,
            )
            origem, titulo = baixado.caminho, baixado.titulo
        elif job.arquivo:
            origem = job.arquivo
        else:
            raise FalhaAnalise("formato_invalido", "Job sem áudio.")

        duracao = audio.duracao_seg(origem)
        if duracao > config.duracao_maxima_seg + 1:
            raise FalhaAnalise(
                "duracao_excedida",
                f"O áudio tem {round(duracao / 60)} min; o limite é {config.duracao_maxima_seg // 60} min.",
            )
        wav = audio.converter_para_wav(origem, job.pasta / "analise.wav")
        resultado = analisador.analisar(wav)

        log.info(
            "Análise %s concluída: %d trechos, tom %s, %s BPM",
            job.analise_id, len(resultado.acordes), resultado.tom, resultado.bpm,
        )
        payload = {
            "analiseId": job.analise_id,
            "status": "concluida",
            "duracaoSeg": round(resultado.duracao_seg),
            "bpm": resultado.bpm,
            "batidas": resultado.batidas,
            "acordes": resultado.acordes,
            "versaoAnalisador": analisador.VERSAO_ANALISADOR,
        }
        if titulo:
            payload["titulo"] = titulo[:300]
        if resultado.tom:
            payload["tomDetectado"] = resultado.tom
        return payload
    except FalhaAnalise as falha:
        log.warning("Análise %s falhou (%s): %s", job.analise_id, falha.motivo, falha.mensagem)
        return _falha(job.analise_id, falha.motivo, falha.mensagem)
    except Exception as erro:  # noqa: BLE001 — qualquer erro vira falha, o callback precisa ir
        log.exception("Erro inesperado na análise %s", job.analise_id)
        return _falha(job.analise_id, "erro_analise", str(erro))
    finally:
        shutil.rmtree(job.pasta, ignore_errors=True)


def _falha(analise_id: int, motivo: str, mensagem: str) -> dict:
    return {
        "analiseId": analise_id,
        "status": "falhou",
        "motivoFalha": motivo,
        "mensagemErro": (mensagem or "")[:1000],
    }
