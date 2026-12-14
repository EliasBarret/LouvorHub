"""Entrega do resultado ao NestJS (POST /api/acordes/webhook) com retentativas."""

from __future__ import annotations

import asyncio
import logging

import httpx

log = logging.getLogger(__name__)

TENTATIVAS = 3


async def enviar_resultado(
    payload: dict,
    url: str,
    segredo: str,
    tentativas: int = TENTATIVAS,
    espera_base: float = 2.0,
) -> bool:
    """True se o backend aceitou. Erros 4xx não são repetidos (repetir não muda a resposta)."""
    analise_id = payload.get("analiseId")
    if not url:
        log.error("BACKEND_INTERNAL_URL não configurada: resultado da análise %s descartado", analise_id)
        return False
    async with httpx.AsyncClient(timeout=30) as cliente:
        for tentativa in range(1, tentativas + 1):
            try:
                resposta = await cliente.post(
                    url, json=payload, headers={"X-Webhook-Secret": segredo}
                )
                if resposta.is_success:
                    return True
                if 400 <= resposta.status_code < 500 and resposta.status_code != 429:
                    log.error(
                        "Backend recusou o resultado da análise %s: HTTP %s %s",
                        analise_id, resposta.status_code, resposta.text[:300],
                    )
                    return False
                log.warning(
                    "Callback da análise %s: HTTP %s (tentativa %d)",
                    analise_id, resposta.status_code, tentativa,
                )
            except httpx.HTTPError as erro:
                log.warning("Callback da análise %s falhou (tentativa %d): %s", analise_id, tentativa, erro)
            if tentativa < tentativas:
                await asyncio.sleep(espera_base**tentativa)
    log.error("Resultado da análise %s não entregue; o backend vai expirá-la", analise_id)
    return False
