import pytest

from app.downloader import classificar_erro_download


@pytest.mark.parametrize(
    "mensagem,motivo",
    [
        ("ERROR: [youtube] abc: Sign in to confirm you're not a bot.", "download_bloqueado"),
        ("ERROR: [youtube] abc: Sign in to confirm your age", "download_bloqueado"),
        ("HTTP Error 403: Forbidden", "download_bloqueado"),
        ("ERROR: [youtube] abc: Private video. Sign in if you've been granted access", "video_indisponivel"),
        ("ERROR: [youtube] abc: Video unavailable", "video_indisponivel"),
        ("This video is not available in your country", "video_indisponivel"),
        ("Join this channel to get access to members-only content", "video_indisponivel"),
        ("This video has been removed for violating YouTube's Terms of Service", "video_indisponivel"),
    ],
)
def test_classificar_erro_download(mensagem, motivo):
    assert classificar_erro_download(mensagem) == motivo
