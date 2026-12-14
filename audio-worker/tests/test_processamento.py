from pathlib import Path

import pytest

from app import analisador, audio, downloader, processamento
from app.analisador import ResultadoAnalise
from app.config import Config
from app.erros import FalhaAnalise
from app.processamento import Job


@pytest.fixture
def config(tmp_path):
    return Config(
        chave_interna="k",
        segredo_webhook="s",
        url_webhook="http://back/api/acordes/webhook",
        duracao_maxima_seg=720,
        tamanho_fila=5,
        max_bytes_upload=1000,
        pasta_trabalho=tmp_path,
        arquivo_cookies=None,
        proxy=None,
    )


@pytest.fixture
def job_upload(tmp_path):
    pasta = tmp_path / "analise-7"
    pasta.mkdir()
    arquivo = pasta / "upload.mp3"
    arquivo.write_bytes(b"audio")
    return Job(analise_id=7, pasta=pasta, arquivo=arquivo)


RESULTADO = ResultadoAnalise(
    duracao_seg=230.4,
    tom="G",
    bpm=68.0,
    batidas=[0.42, 1.3],
    acordes=[{"inicio": 0.0, "fim": 230.4, "acorde": "G"}],
)


def test_upload_concluido_monta_o_callback_e_apaga_o_audio(monkeypatch, config, job_upload):
    monkeypatch.setattr(audio, "duracao_seg", lambda _c: 230.4)
    monkeypatch.setattr(audio, "converter_para_wav", lambda _o, destino: destino)
    monkeypatch.setattr(analisador, "analisar", lambda _wav: RESULTADO)

    payload = processamento.processar(job_upload, config)

    assert payload == {
        "analiseId": 7,
        "status": "concluida",
        "duracaoSeg": 230,
        "bpm": 68.0,
        "batidas": [0.42, 1.3],
        "acordes": [{"inicio": 0.0, "fim": 230.4, "acorde": "G"}],
        "versaoAnalisador": analisador.VERSAO_ANALISADOR,
        "tomDetectado": "G",
    }
    assert not job_upload.pasta.exists()


def test_youtube_envia_o_titulo_do_video(monkeypatch, config, tmp_path):
    pasta = tmp_path / "analise-8"
    pasta.mkdir()
    baixado = pasta / "original.webm"
    baixado.write_bytes(b"x")
    monkeypatch.setattr(
        downloader,
        "baixar_audio",
        lambda *_a, **_k: downloader.AudioBaixado(baixado, "Bondade de Deus", 230.0),
    )
    monkeypatch.setattr(audio, "duracao_seg", lambda _c: 230.0)
    monkeypatch.setattr(audio, "converter_para_wav", lambda _o, destino: destino)
    monkeypatch.setattr(analisador, "analisar", lambda _wav: RESULTADO)

    payload = processamento.processar(Job(8, pasta, youtube_id="dQw4w9WgXcQ"), config)

    assert payload["titulo"] == "Bondade de Deus"
    assert not pasta.exists()


def test_audio_longo_demais_falha_sem_analisar(monkeypatch, config, job_upload):
    monkeypatch.setattr(audio, "duracao_seg", lambda _c: 3600.0)
    chamado = []
    monkeypatch.setattr(analisador, "analisar", lambda _wav: chamado.append(1))

    payload = processamento.processar(job_upload, config)

    assert payload["status"] == "falhou"
    assert payload["motivoFalha"] == "duracao_excedida"
    assert not chamado
    assert not job_upload.pasta.exists()


def test_falha_de_download_vira_motivo(monkeypatch, config, tmp_path):
    pasta = tmp_path / "analise-9"
    pasta.mkdir()

    def bloqueado(*_a, **_k):
        raise FalhaAnalise("download_bloqueado", "Sign in to confirm you're not a bot")

    monkeypatch.setattr(downloader, "baixar_audio", bloqueado)

    payload = processamento.processar(Job(9, pasta, youtube_id="dQw4w9WgXcQ"), config)

    assert payload == {
        "analiseId": 9,
        "status": "falhou",
        "motivoFalha": "download_bloqueado",
        "mensagemErro": "Sign in to confirm you're not a bot",
    }


def test_erro_inesperado_vira_erro_analise(monkeypatch, config, job_upload):
    monkeypatch.setattr(audio, "duracao_seg", lambda _c: 10.0)
    monkeypatch.setattr(audio, "converter_para_wav", lambda _o, destino: destino)

    def quebra(_wav):
        raise RuntimeError("numba explodiu")

    monkeypatch.setattr(analisador, "analisar", quebra)

    payload = processamento.processar(job_upload, config)

    assert payload["motivoFalha"] == "erro_analise"
    assert "numba explodiu" in payload["mensagemErro"]
    assert not Path(job_upload.pasta).exists()
