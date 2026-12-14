FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    NUMBA_CACHE_DIR=/tmp/numba-cache

# ffmpeg: conversão e duração do áudio. Deno: runtime JavaScript que o yt-dlp exige para o YouTube.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg \
 && rm -rf /var/lib/apt/lists/*
COPY --from=denoland/deno:bin /deno /usr/local/bin/deno

WORKDIR /app
COPY requirements.txt .
# build-essential só para compilar o `vamp` (host do Chordino); sai na mesma camada.
# O setup.py do vamp importa o numpy: ele entra antes, e o vamp compila sem isolamento.
# setuptools < 81: o chord-extractor usa pkg_resources em tempo de execução.
RUN apt-get update \
 && apt-get install -y --no-install-recommends build-essential \
 && pip install "numpy>=1.24,<2" "setuptools<81" wheel \
 && pip install --no-build-isolation "vamp>=1.1" \
 && pip install -r requirements.txt \
 && apt-get purge -y build-essential \
 && apt-get autoremove -y \
 && rm -rf /var/lib/apt/lists/*

COPY app ./app
RUN useradd --create-home --uid 10001 worker
USER worker

EXPOSE 8000
# Socket dual-stack (IPv6 da rede privada do Railway + IPv4) na porta $PORT (padrão 8000).
CMD ["python", "-m", "app.servidor"]
