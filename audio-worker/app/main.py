"""API interna do audio-worker. Só o NestJS chama (rede privada + X-Internal-Key)."""

from __future__ import annotations

import hmac
import logging
import re
import shutil
from contextlib import asynccontextmanager
from functools import partial
from pathlib import Path

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from pydantic import BaseModel, Field

from . import callback, config as configuracao, processamento
from .fila import Fila
from .processamento import Job

# Sem efeito quando sobe pelo app.servidor, que já configura os logs (app/logs.py).
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("audio-worker")

ID_YOUTUBE = re.compile(r"^[A-Za-z0-9_-]{11}$")
EXTENSOES = {".mp3", ".m4a", ".aac", ".wav", ".ogg", ".oga", ".opus", ".flac", ".webm", ".mp4"}
PEDACO = 1024 * 1024


# Fora de criar_app: com `from __future__ import annotations` o FastAPI resolve os tipos pelo módulo.
class JobYoutube(BaseModel):
    analiseId: int = Field(gt=0)
    youtubeId: str


def criar_app(config: configuracao.Config | None = None, fila: Fila | None = None) -> FastAPI:
    config = config or configuracao.carregar()
    fila = fila or Fila(
        config.tamanho_fila,
        partial(processamento.processar, config=config),
        partial(callback.enviar_resultado, url=config.url_webhook, segredo=config.segredo_webhook),
    )

    callback_configurado = bool(config.url_webhook and config.segredo_webhook)

    @asynccontextmanager
    async def ciclo_de_vida(_app: FastAPI):
        if not config.chave_interna:
            log.warning("INTERNAL_API_KEY não configurada: todos os jobs serão recusados")
        if not callback_configurado:
            log.warning("BACKEND_INTERNAL_URL/WEBHOOK_SECRET ausentes: todos os jobs serão recusados")
        fila.iniciar()
        yield
        await fila.parar()

    app = FastAPI(title="LouvorHub audio-worker", docs_url=None, redoc_url=None, lifespan=ciclo_de_vida)

    def autenticar(x_internal_key: str = Header(default="")) -> None:
        if not config.chave_interna or not hmac.compare_digest(
            x_internal_key.encode(), config.chave_interna.encode()
        ):
            raise HTTPException(status_code=401, detail="Chave interna inválida")

    def exigir_callback() -> None:
        # Sem callback o resultado se perderia e a análise ficaria "processando" até o cron do
        # back expirar (15 min). Recusando na hora, o back marca a falha e o usuário já vê.
        if not callback_configurado:
            raise HTTPException(status_code=500, detail="Callback não configurado no audio-worker")

    def pasta_do_job(analise_id: int) -> Path:
        pasta = config.pasta_trabalho / f"analise-{analise_id}"
        shutil.rmtree(pasta, ignore_errors=True)
        pasta.mkdir(parents=True)
        return pasta

    def enfileirar(job: Job) -> dict:
        if not fila.enfileirar(job):
            shutil.rmtree(job.pasta, ignore_errors=True)
            raise HTTPException(status_code=503, detail="Fila cheia")
        return {"aceito": True, "naFila": fila.pendentes}

    @app.get("/health")
    def health() -> dict:
        return {"ok": True, "naFila": fila.pendentes, "callback": callback_configurado}

    @app.post("/jobs/youtube", status_code=202, dependencies=[Depends(autenticar), Depends(exigir_callback)])
    def job_youtube(corpo: JobYoutube) -> dict:
        if not ID_YOUTUBE.match(corpo.youtubeId):
            raise HTTPException(status_code=422, detail="youtubeId inválido")
        pasta = pasta_do_job(corpo.analiseId)
        return enfileirar(Job(analise_id=corpo.analiseId, pasta=pasta, youtube_id=corpo.youtubeId))

    @app.post("/jobs/upload", status_code=202, dependencies=[Depends(autenticar), Depends(exigir_callback)])
    async def job_upload(analiseId: int = Form(gt=0), arquivo: UploadFile = File()) -> dict:
        extensao = Path(arquivo.filename or "").suffix.lower()
        pasta = pasta_do_job(analiseId)
        destino = pasta / f"upload{extensao if extensao in EXTENSOES else ''}"
        recebidos = 0
        try:
            with destino.open("wb") as saida:
                while pedaco := await arquivo.read(PEDACO):
                    recebidos += len(pedaco)
                    if recebidos > config.max_bytes_upload:
                        raise HTTPException(status_code=413, detail="Arquivo grande demais")
                    saida.write(pedaco)
        except BaseException:
            shutil.rmtree(pasta, ignore_errors=True)
            raise
        finally:
            await arquivo.close()
        return enfileirar(Job(analise_id=analiseId, pasta=pasta, arquivo=destino))

    return app


app = criar_app()
