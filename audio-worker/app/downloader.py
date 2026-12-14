"""Download só do áudio de um vídeo do YouTube (yt-dlp), com checagem de duração antes de baixar."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path

from .erros import FalhaAnalise

log = logging.getLogger(__name__)

MAX_BYTES_DOWNLOAD = 100 * 1024 * 1024

# Trechos de mensagens do yt-dlp que indicam que o vídeo em si não pode ser usado
# (o resto — "confirm you're not a bot", 403, "Sign in" — é bloqueio do servidor).
_SINAIS_INDISPONIVEL = (
    "private video",
    "video unavailable",
    "this video is not available",
    "this video has been removed",
    "has been terminated",
    "copyright",
    "members-only",
    "join this channel",
    "premieres in",
    "not available in your country",
    "this live event will begin",
)


@dataclass(frozen=True)
class AudioBaixado:
    caminho: Path
    titulo: str | None
    duracao_seg: float | None


def classificar_erro_download(mensagem: str) -> str:
    texto = mensagem.lower()
    if any(sinal in texto for sinal in _SINAIS_INDISPONIVEL):
        return "video_indisponivel"
    return "download_bloqueado"


class _LogDoYtDlp:
    """Mesmo com `quiet`, o yt-dlp imprime os erros no stderr. Eles já voltam na exceção e são
    logados uma vez pelo processamento; aqui só ficam no nível DEBUG."""

    def debug(self, mensagem: str) -> None:
        log.debug("yt-dlp: %s", mensagem)

    def info(self, mensagem: str) -> None:
        log.debug("yt-dlp: %s", mensagem)

    def warning(self, mensagem: str) -> None:
        log.debug("yt-dlp: %s", mensagem)

    def error(self, mensagem: str) -> None:
        log.debug("yt-dlp: %s", mensagem)


def baixar_audio(
    youtube_id: str,
    pasta: Path,
    duracao_maxima_seg: int,
    arquivo_cookies: Path | None = None,
    proxy: str | None = None,
) -> AudioBaixado:
    import yt_dlp

    url = f"https://www.youtube.com/watch?v={youtube_id}"
    opcoes: dict = {
        "format": "bestaudio/best",
        "outtmpl": str(pasta / "original.%(ext)s"),
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "max_filesize": MAX_BYTES_DOWNLOAD,
        "socket_timeout": 30,
        "retries": 2,
        "cachedir": False,
        "logger": _LogDoYtDlp(),
    }
    if arquivo_cookies:
        opcoes["cookiefile"] = str(arquivo_cookies)
    if proxy:
        opcoes["proxy"] = proxy

    try:
        with yt_dlp.YoutubeDL(opcoes) as ydl:
            info = ydl.extract_info(url, download=False)
            if info.get("is_live") or info.get("live_status") in ("is_live", "is_upcoming"):
                raise FalhaAnalise(
                    "video_indisponivel", "Transmissões ao vivo não podem ser analisadas."
                )
            duracao = info.get("duration")
            if duracao and duracao > duracao_maxima_seg:
                raise FalhaAnalise(
                    "duracao_excedida",
                    f"O vídeo tem {round(duracao / 60)} min; o limite é {duracao_maxima_seg // 60} min.",
                )
            info = ydl.process_ie_result(info, download=True)
    except FalhaAnalise:
        raise
    except yt_dlp.utils.DownloadError as erro:
        mensagem = str(erro)
        raise FalhaAnalise(classificar_erro_download(mensagem), mensagem[:500]) from erro

    caminho = _arquivo_baixado(info, pasta)
    if caminho is None:
        raise FalhaAnalise("download_bloqueado", "O yt-dlp terminou sem gerar o arquivo de áudio.")
    return AudioBaixado(caminho=caminho, titulo=info.get("title"), duracao_seg=info.get("duration"))


def _arquivo_baixado(info: dict, pasta: Path) -> Path | None:
    for baixado in info.get("requested_downloads") or []:
        caminho = baixado.get("filepath")
        if caminho and Path(caminho).exists():
            return Path(caminho)
    candidatos = sorted(pasta.glob("original.*"))
    return candidatos[0] if candidatos else None
