"""Fila em memória com um job por vez: a análise usa bastante CPU e memória.

Se o processo reiniciar, os jobs na fila se perdem; o backend expira as análises sem resposta.
"""

from __future__ import annotations

import asyncio
import logging
import shutil
from typing import Awaitable, Callable

from .processamento import Job

log = logging.getLogger(__name__)


class Fila:
    def __init__(
        self,
        tamanho_maximo: int,
        processar: Callable[[Job], dict],
        entregar: Callable[[dict], Awaitable[bool]],
    ):
        self._fila: asyncio.Queue[Job] = asyncio.Queue(maxsize=max(1, tamanho_maximo))
        self._processar = processar
        self._entregar = entregar
        self._tarefa: asyncio.Task | None = None

    @property
    def pendentes(self) -> int:
        return self._fila.qsize()

    def enfileirar(self, job: Job) -> bool:
        """False quando a fila está cheia (a API responde 503)."""
        try:
            self._fila.put_nowait(job)
            return True
        except asyncio.QueueFull:
            return False

    def iniciar(self) -> None:
        if self._tarefa is None:
            self._tarefa = asyncio.create_task(self._consumir(), name="fila-analises")

    async def parar(self) -> None:
        if self._tarefa:
            self._tarefa.cancel()
            try:
                await self._tarefa
            except asyncio.CancelledError:
                pass
            self._tarefa = None
        while not self._fila.empty():
            shutil.rmtree(self._fila.get_nowait().pasta, ignore_errors=True)

    async def _consumir(self) -> None:
        while True:
            job = await self._fila.get()
            try:
                log.info("Processando análise %s (%d na fila)", job.analise_id, self._fila.qsize())
                payload = await asyncio.to_thread(self._processar, job)
                await self._entregar(payload)
            except Exception:  # noqa: BLE001 — a fila nunca pode parar
                log.exception("Falha ao concluir a análise %s", job.analise_id)
            finally:
                self._fila.task_done()
