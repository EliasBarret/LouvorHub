"""Configuração lida das variáveis de ambiente (uma vez, na subida do processo)."""

from __future__ import annotations

import base64
import logging
import os
from dataclasses import dataclass
from pathlib import Path

log = logging.getLogger(__name__)


def _inteiro(nome: str, padrao: int) -> int:
    try:
        return int(os.environ.get(nome, padrao))
    except ValueError:
        log.warning("%s inválido, usando %s", nome, padrao)
        return padrao


@dataclass(frozen=True)
class Config:
    chave_interna: str
    segredo_webhook: str
    url_webhook: str
    duracao_maxima_seg: int
    tamanho_fila: int
    max_bytes_upload: int
    pasta_trabalho: Path
    arquivo_cookies: Path | None
    proxy: str | None


def _gravar_cookies(pasta: Path) -> Path | None:
    """YOUTUBE_COOKIES_BASE64 (cookies.txt no formato Netscape) vira um arquivo para o yt-dlp."""
    conteudo = os.environ.get("YOUTUBE_COOKIES_BASE64", "").strip()
    if not conteudo:
        return None
    try:
        dados = base64.b64decode(conteudo, validate=True)
    except ValueError:
        log.error("YOUTUBE_COOKIES_BASE64 não é base64 válido; seguindo sem cookies")
        return None
    caminho = pasta / "cookies.txt"
    caminho.write_bytes(dados)
    caminho.chmod(0o600)
    return caminho


def carregar() -> Config:
    pasta = Path(os.environ.get("PASTA_TRABALHO", "/tmp/audio-worker"))
    pasta.mkdir(parents=True, exist_ok=True)
    backend = os.environ.get("BACKEND_INTERNAL_URL", "").strip().rstrip("/")
    return Config(
        chave_interna=os.environ.get("INTERNAL_API_KEY", "").strip(),
        segredo_webhook=os.environ.get("WEBHOOK_SECRET", "").strip(),
        url_webhook=f"{backend}/api/acordes/webhook" if backend else "",
        duracao_maxima_seg=_inteiro("DURACAO_MAXIMA_SEG", 720),
        tamanho_fila=_inteiro("TAMANHO_FILA", 5),
        max_bytes_upload=_inteiro("MAX_BYTES_UPLOAD", 25 * 1024 * 1024),
        pasta_trabalho=pasta,
        arquivo_cookies=_gravar_cookies(pasta),
        proxy=os.environ.get("YTDLP_PROXY_URL", "").strip() or None,
    )
