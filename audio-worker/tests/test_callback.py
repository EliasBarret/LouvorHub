import asyncio

import httpx
import pytest

from app import callback


@pytest.fixture
def respostas(monkeypatch):
    """Substitui o transporte do httpx: cada chamada consome a próxima resposta da lista."""
    fila: list = []
    recebidas: list[httpx.Request] = []

    def responder(request: httpx.Request):
        recebidas.append(request)
        proxima = fila.pop(0)
        if isinstance(proxima, Exception):
            raise proxima
        return httpx.Response(proxima)

    cliente_original = httpx.AsyncClient

    def cliente_falso(*args, **kwargs):
        kwargs["transport"] = httpx.MockTransport(responder)
        return cliente_original(*args, **kwargs)

    monkeypatch.setattr(callback.httpx, "AsyncClient", cliente_falso)
    return fila, recebidas


def enviar(payload=None):
    return asyncio.run(
        callback.enviar_resultado(
            payload or {"analiseId": 7, "status": "concluida"},
            "http://back/api/acordes/webhook",
            "segredo",
            espera_base=0,
        )
    )


def test_envia_com_o_segredo(respostas):
    fila, recebidas = respostas
    fila.append(200)
    assert enviar() is True
    assert recebidas[0].headers["X-Webhook-Secret"] == "segredo"


def test_repete_em_erro_de_servidor_e_de_rede(respostas):
    fila, recebidas = respostas
    fila.extend([503, httpx.ConnectError("caiu"), 200])
    assert enviar() is True
    assert len(recebidas) == 3


def test_nao_repete_quando_o_backend_recusa(respostas):
    fila, recebidas = respostas
    fila.append(400)
    assert enviar() is False
    assert len(recebidas) == 1


def test_desiste_depois_de_tres_tentativas(respostas):
    fila, recebidas = respostas
    fila.extend([500, 500, 500])
    assert enviar() is False
    assert len(recebidas) == 3
