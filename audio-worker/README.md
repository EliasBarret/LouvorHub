# audio-worker

Microsserviço Python da feature **Detectar Acordes**. Recebe jobs do backend NestJS (YouTube ou
arquivo de áudio), detecta acordes (Chordino/NNLS-Chroma), tom (Krumhansl-Kessler), BPM e batidas
(librosa) e devolve o resultado pelo webhook `POST {BACKEND_INTERNAL_URL}/api/acordes/webhook`.
O áudio é apagado assim que a análise termina.

Plano completo: [`back/docs/new_features/deteccao-acordes/plano-implementacao.md`](../back/docs/new_features/deteccao-acordes/plano-implementacao.md).

## API interna (header `X-Internal-Key`)

| Rota | Corpo | Resposta |
|---|---|---|
| `POST /jobs/youtube` | `{ "analiseId": 42, "youtubeId": "dQw4w9WgXcQ" }` | 202 na fila · 503 fila cheia · 401 chave errada |
| `POST /jobs/upload` | multipart: `analiseId` + `arquivo` | 202 · 413 acima de `MAX_BYTES_UPLOAD` · 503 · 401 |
| `GET /health` | — | `{ "ok": true, "naFila": 0 }` |

Um job por vez (fila em memória de `TAMANHO_FILA`). Se o processo reiniciar, os jobs da fila se
perdem e o backend marca as análises como `tempo_esgotado` depois de 15 minutos.

## Variáveis de ambiente

| Variável | Padrão | Uso |
|---|---|---|
| `INTERNAL_API_KEY` | — | Igual a `AUDIO_WORKER_KEY` do backend. Sem ela, todos os jobs são recusados |
| `WEBHOOK_SECRET` | — | Igual a `ACORDES_WEBHOOK_SECRET` do backend |
| `BACKEND_INTERNAL_URL` | — | Ex.: `http://<servico-back>.railway.internal:<porta>` |
| `DURACAO_MAXIMA_SEG` | `720` | Vídeos e áudios mais longos falham com `duracao_excedida` |
| `TAMANHO_FILA` | `5` | Jobs aguardando além do que está em processamento |
| `MAX_BYTES_UPLOAD` | `26214400` | 25 MB (o backend já limita a 20 MB) |
| `YOUTUBE_COOKIES_BASE64` | vazio | Opcional: `cookies.txt` (Netscape) em base64, de uma conta dedicada |
| `YTDLP_PROXY_URL` | vazio | Opcional: proxy para o yt-dlp |
| `PORT` | `8000` | O servidor atende IPv6 e IPv4 (`app/servidor.py`) |

## Rodar e testar

```bash
docker build -t louvorhub-audio-worker .
docker run --rm -p 8000:8000 -e INTERNAL_API_KEY=dev -e WEBHOOK_SECRET=dev \
  -e BACKEND_INTERNAL_URL=http://host.docker.internal:3000 louvorhub-audio-worker

# Testes (inclui a análise real sobre um áudio sintético com acordes conhecidos)
docker run --rm -u root -v "$PWD/tests:/app/tests" louvorhub-audio-worker \
  sh -c "pip install -q pytest && python -m pytest -q tests"
```

Fora do Docker, os testes que não dependem de áudio rodam com `pip install -r requirements-dev.txt`
(o `vamp` precisa de compilador C e de `pip install --no-build-isolation vamp`, como no Dockerfile).

## Manutenção

- O `yt-dlp` não tem versão fixa: faça um rebuild periódico da imagem para pegar a versão mais
  recente (o YouTube muda com frequência). A imagem inclui o Deno, que o yt-dlp usa para o YouTube.
- Em servidores de nuvem o YouTube costuma bloquear o download (`download_bloqueado`): o front
  então oferece o envio do arquivo de áudio.
