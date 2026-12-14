"""Configuração de logs: INFO no stdout, WARNING e acima no stderr.

O Railway marca como erro tudo o que sai no stderr. O padrão do Python e do uvicorn manda tudo para
o stderr, o que pintava de vermelho até o "Application startup complete".
"""

from __future__ import annotations

import logging

FORMATO = "%(asctime)s %(levelname)s %(name)s: %(message)s"


class AbaixoDeAviso(logging.Filter):
    """Deixa passar só DEBUG e INFO (o resto vai para o stderr)."""

    def filter(self, registro: logging.LogRecord) -> bool:
        return registro.levelno < logging.WARNING


CONFIG: dict = {
    "version": 1,
    "disable_existing_loggers": False,
    "filters": {"abaixo_de_aviso": {"()": AbaixoDeAviso}},
    "formatters": {
        "padrao": {"format": FORMATO},
        "acesso": {
            "()": "uvicorn.logging.AccessFormatter",
            "fmt": '%(asctime)s INFO acesso: %(client_addr)s - "%(request_line)s" %(status_code)s',
            "use_colors": False,
        },
    },
    "handlers": {
        "stdout": {
            "class": "logging.StreamHandler",
            "stream": "ext://sys.stdout",
            "formatter": "padrao",
            "filters": ["abaixo_de_aviso"],
        },
        "stderr": {
            "class": "logging.StreamHandler",
            "stream": "ext://sys.stderr",
            "formatter": "padrao",
            "level": "WARNING",
        },
        "acesso": {"class": "logging.StreamHandler", "stream": "ext://sys.stdout", "formatter": "acesso"},
    },
    "loggers": {
        # uvicorn e uvicorn.error sobem para o root; o log de acesso tem formato próprio.
        "uvicorn": {"level": "INFO"},
        "uvicorn.access": {"handlers": ["acesso"], "level": "INFO", "propagate": False},
    },
    "root": {"handlers": ["stdout", "stderr"], "level": "INFO"},
}
