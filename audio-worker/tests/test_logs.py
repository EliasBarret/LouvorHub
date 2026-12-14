import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]

# Processo separado: aplicar o dictConfig aqui mexeria nos handlers de log do próprio pytest.
SCRIPT = """
import logging, logging.config
from app.logs import CONFIG
logging.config.dictConfig(CONFIG)
logging.getLogger("app.fila").info("info-do-app")
logging.getLogger("uvicorn.error").info("info-do-uvicorn")
logging.getLogger("app.processamento").warning("aviso-do-app")
logging.getLogger("app.callback").error("erro-do-app")
"""


def test_info_vai_para_o_stdout_e_avisos_para_o_stderr():
    # O Railway marca como erro tudo o que sai no stderr.
    resultado = subprocess.run(
        [sys.executable, "-c", SCRIPT], cwd=RAIZ, capture_output=True, text=True, check=True
    )
    assert "info-do-app" in resultado.stdout
    assert "info-do-uvicorn" in resultado.stdout
    assert "aviso-do-app" not in resultado.stdout
    assert "info-do-app" not in resultado.stderr
    assert "WARNING app.processamento: aviso-do-app" in resultado.stderr
    assert "ERROR app.callback: erro-do-app" in resultado.stderr
