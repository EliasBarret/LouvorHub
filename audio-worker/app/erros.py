"""Falhas esperadas: viram `status = falhou` com um motivo que o front sabe explicar."""

from __future__ import annotations


class FalhaAnalise(Exception):
    """motivo: download_bloqueado | video_indisponivel | duracao_excedida | formato_invalido | erro_analise"""

    def __init__(self, motivo: str, mensagem: str):
        super().__init__(mensagem)
        self.motivo = motivo
        self.mensagem = mensagem
