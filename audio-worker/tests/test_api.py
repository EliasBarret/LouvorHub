from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

from app.config import Config
from app.main import criar_app

CHAVE = {"X-Internal-Key": "chave-interna"}


class FilaFalsa:
    def __init__(self, capacidade=5):
        self.jobs = []
        self.capacidade = capacidade

    @property
    def pendentes(self):
        return len(self.jobs)

    def enfileirar(self, job):
        if len(self.jobs) >= self.capacidade:
            return False
        self.jobs.append(job)
        return True

    def iniciar(self):
        pass

    async def parar(self):
        pass


@pytest.fixture
def config(tmp_path):
    return Config(
        chave_interna="chave-interna",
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
def fila():
    return FilaFalsa()


@pytest.fixture
def cliente(config, fila):
    with TestClient(criar_app(config, fila)) as c:
        yield c


def test_health(cliente):
    assert cliente.get("/health").json() == {"ok": True, "naFila": 0, "callback": True}


@pytest.mark.parametrize("faltando", ["url_webhook", "segredo_webhook"])
def test_sem_callback_recusa_os_jobs_na_hora(config, fila, tmp_path, faltando):
    # Sem callback o resultado se perderia; o back recebe erro e marca a falha na hora.
    with TestClient(criar_app(replace(config, **{faltando: ""}), fila)) as cliente:
        assert cliente.get("/health").json()["callback"] is False
        youtube = cliente.post(
            "/jobs/youtube", json={"analiseId": 7, "youtubeId": "dQw4w9WgXcQ"}, headers=CHAVE
        )
        upload = cliente.post(
            "/jobs/upload",
            data={"analiseId": "8"},
            files={"arquivo": ("ensaio.m4a", b"audio", "audio/mp4")},
            headers=CHAVE,
        )
    assert youtube.status_code == 500
    assert upload.status_code == 500
    assert not fila.jobs
    assert not (tmp_path / "analise-7").exists()
    assert not (tmp_path / "analise-8").exists()


def test_recusa_sem_chave_interna(cliente, fila):
    resposta = cliente.post("/jobs/youtube", json={"analiseId": 1, "youtubeId": "dQw4w9WgXcQ"})
    assert resposta.status_code == 401
    resposta = cliente.post(
        "/jobs/youtube",
        json={"analiseId": 1, "youtubeId": "dQw4w9WgXcQ"},
        headers={"X-Internal-Key": "errada"},
    )
    assert resposta.status_code == 401
    assert not fila.jobs


def test_enfileira_video_do_youtube(cliente, fila):
    resposta = cliente.post(
        "/jobs/youtube", json={"analiseId": 7, "youtubeId": "dQw4w9WgXcQ"}, headers=CHAVE
    )
    assert resposta.status_code == 202
    assert fila.jobs[0].youtube_id == "dQw4w9WgXcQ"
    assert fila.jobs[0].analise_id == 7
    assert fila.jobs[0].pasta.is_dir()


@pytest.mark.parametrize("youtube_id", ["curto", "../../etc/pa", "dQw4w9WgXc!"])
def test_recusa_youtube_id_invalido(cliente, fila, youtube_id):
    resposta = cliente.post(
        "/jobs/youtube", json={"analiseId": 7, "youtubeId": youtube_id}, headers=CHAVE
    )
    assert resposta.status_code == 422
    assert not fila.jobs


def test_fila_cheia_responde_503_e_limpa_a_pasta(config, tmp_path):
    fila = FilaFalsa(capacidade=0)
    with TestClient(criar_app(config, fila)) as cliente:
        resposta = cliente.post(
            "/jobs/youtube", json={"analiseId": 7, "youtubeId": "dQw4w9WgXcQ"}, headers=CHAVE
        )
    assert resposta.status_code == 503
    assert not (tmp_path / "analise-7").exists()


def test_recebe_upload_em_disco(cliente, fila):
    resposta = cliente.post(
        "/jobs/upload",
        data={"analiseId": "8"},
        files={"arquivo": ("ensaio.m4a", b"audio-falso", "audio/mp4")},
        headers=CHAVE,
    )
    assert resposta.status_code == 202
    job = fila.jobs[0]
    assert job.arquivo.name == "upload.m4a"
    assert job.arquivo.read_bytes() == b"audio-falso"


def test_upload_grande_demais_responde_413_sem_deixar_arquivo(cliente, fila, tmp_path):
    resposta = cliente.post(
        "/jobs/upload",
        data={"analiseId": "8"},
        files={"arquivo": ("grande.mp3", b"x" * 1001, "audio/mpeg")},
        headers=CHAVE,
    )
    assert resposta.status_code == 413
    assert not fila.jobs
    assert not (tmp_path / "analise-8").exists()


def test_extensao_desconhecida_nao_vai_para_o_nome_do_arquivo(cliente, fila):
    cliente.post(
        "/jobs/upload",
        data={"analiseId": "8"},
        files={"arquivo": ("x.sh", b"audio", "audio/mpeg")},
        headers=CHAVE,
    )
    assert fila.jobs[0].arquivo.name == "upload"
