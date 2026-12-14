# Detectar Acordes — detecção de acordes, tom e BPM a partir do YouTube ou de um áudio

**Protótipo navegável:** [prototipo.html](./prototipo.html) (desktop + celular)
**Status:** plano revisado; implementação aguardando autorização
**Origem:** revisão do plano técnico original, adaptado à stack e aos padrões atuais do LouvorHub

## 1. Problema

Para estudar uma música, o músico hoje precisa procurar a cifra em outro site, e muitas vezes
ela não bate com a versão que a igreja toca. A ideia é o próprio app gerar a linha do tempo de
acordes, o tom e o BPM da música, e tocar o áudio com os acordes acompanhando, como fazem apps
como Moises e Chordify.

A funcionalidade fica em um **menu próprio, "Detectar Acordes"**, separado da biblioteca, dos
repertórios e das escalas.

## 2. Decisões confirmadas

| Tema | Decisão |
|---|---|
| Entrada de áudio | **Link do YouTube e upload de arquivo de áudio** desde a primeira versão |
| Papel do YouTube | Fonte de áudio por "melhor esforço" + player oficial sincronizado. Se o download falhar, a tela oferece o upload |
| Quem usa | ADM, Pastor, Ministro, Músico e Cantor. **O perfil Sonoplasta não tem acesso** (nem menu, nem rota, nem API) |
| Onde fica | Menu "Detectar Acordes" no sidebar; não entra no bottom-nav |
| Arquivos de áudio | Nunca ficam guardados: o worker apaga o arquivo assim que termina a análise |
| Precisão | A cifra gerada é um **ponto de partida para estudo**, não uma cifra revisada. A tela deixa isso claro |

## 3. Mudanças em relação ao plano original

| Plano original | Ajuste | Motivo |
|---|---|---|
| `id String @default(uuid())`, `requestedById String?` | `id Int @default(autoincrement())`, `solicitadoPorId Int?` com relação | Todos os models usam `Int` e `Usuario.id` é `Int` |
| Nomes em inglês, sem `@map` | Nomes em português, `@map`/`@@map` em snake_case | Padrão do `schema.prisma` |
| Enum `PENDING/PROCESSING/...` | `pendente/processando/concluida/falhou` | Padrão dos enums atuais (`StatusRepertorio`, `StatusPresenca`) |
| `@@index([youtubeId])` | Removido | `@unique` já cria índice |
| Apenas YouTube | YouTube **ou** upload | Download do YouTube em cloud é instável e fere os Termos de Uso (ver §9) |
| Notifica só `requestedById` | Tabela de solicitações, notifica todos que pediram | Duas pessoas podem pedir a mesma música durante o processamento |
| `madmom` / `autochord` | Chordino (`chord-extractor`) + `librosa` | madmom sem manutenção e não instala com Python 3.11/numpy atual; autochord depende de TensorFlow antigo |
| Webhook pela URL pública | Callback pela rede privada do Railway | O tráfego não sai para a internet |
| Worker síncrono | Responde 202 na hora, fila em memória com 1 job por vez | Evita timeout e estouro de memória |
| 2 GB de RAM | Começar com 1 GB e medir | O Chordino roda em CPU com pouca memória |
| Sem limites de entrada | Duração máxima, tamanho máximo de upload e cota diária | Lives de 1 h, abuso e o limite de 100kb do body no webhook |
| Cron marca travado após 5 min | Após 15 min | Cold start do worker + download + análise |

## 4. Arquitetura

```text
┌──────────────────┐  1a. POST /acordes/youtube   ┌──────────────────────┐
│  Angular 19 PWA  │  1b. POST /acordes/upload    │   NestJS 11 API      │
│    (Vercel)      │ ───────────────────────────> │     (Railway)        │
│                  │ <── 200 (cache) ou 202 ───── │                      │
└────────┬─────────┘                              └───┬──────────────┬───┘
         │ 4. Polling GET /acordes/:id                │ 2. Cache     │ 3. Job (rede privada)
         │    + Web Push ao concluir                  ▼              ▼
         │                                   ┌──────────────┐ ┌─────────────────────┐
         │ 5. Player YouTube (embed oficial) │   Supabase   │ │   audio-worker      │
         └─── ou <audio> local + acordes  <──│  PostgreSQL  │ │  FastAPI + yt-dlp   │
                                             └──────▲───────┘ │  + Chordino/librosa │
                                                    │         └──────────┬──────────┘
                                                    └── 3b. Callback ────┘
                                                      (rede privada, X-Webhook-Secret)
```

### Fluxo — link do YouTube

1. O front envia a URL. O NestJS extrai o `youtubeId` (11 caracteres) e consulta o banco.
2. Se já houver uma análise `concluida` para esse vídeo, devolve na hora (200). O cache é global:
   a análise de um vídeo vale para qualquer igreja.
3. Se não houver ou se tiver `falhou`, cria ou atualiza a análise para `processando`, registra a
   solicitação do usuário, chama o worker e responde 202.
4. O worker lê os metadados com o yt-dlp, **recusa vídeos acima da duração máxima antes de
   baixar**, baixa só o áudio, analisa, apaga o arquivo e chama o callback.
5. O NestJS salva o resultado e notifica (registro de `Notificacao` + push) todos os solicitantes.
6. Se o download falhar (bloqueio, vídeo privado ou com restrição de idade), a análise fica com
   `falhou` e com `motivoFalha = download_bloqueado`. A tela então oferece o upload.

### Fluxo — upload de áudio

1. O front envia o arquivo (multipart) e, se quiser, um link do YouTube só como referência.
2. O NestJS recebe o arquivo em disco temporário (multer `diskStorage`) e calcula o SHA-256.
3. Se já houver uma análise `concluida` com o mesmo hash, devolve na hora (200) e apaga o arquivo
   temporário.
4. Se não houver, cria a análise, envia o arquivo ao worker pela rede privada (stream, sem carregar
   na memória do Node), apaga o temporário e responde 202.
5. Daqui para frente o fluxo é o mesmo do YouTube, a partir do passo 4 (sem o download).
6. **Reprodução:** o áudio enviado não fica guardado no servidor. O front toca o arquivo que o
   usuário selecionou (`URL.createObjectURL`). Ao reabrir a análise depois, a grade de acordes
   aparece normalmente e, para tocar, o usuário seleciona o arquivo de novo. O front confere o
   hash e avisa se for outro arquivo.

> Upload com link do YouTube informado: os acordes vêm do arquivo, que pode ter outro início ou
> ser outra versão do vídeo. Por isso o resultado **não** entra no cache por `youtubeId`. O link
> fica salvo só como referência para abrir o vídeo.

## 5. Etapa 1 — Banco de dados (Prisma + Supabase)

```prisma
enum StatusAnaliseAcordes {
  pendente
  processando
  concluida
  falhou
}

enum OrigemAnaliseAcordes {
  youtube
  upload
}

model AnaliseAcordes {
  id              Int                  @id @default(autoincrement())
  origem          OrigemAnaliseAcordes
  youtubeId       String?              @unique @map("youtube_id")    // só origem = youtube
  hashArquivo     String?              @unique @map("hash_arquivo")  // SHA-256, só origem = upload
  linkReferencia  String?              @map("link_referencia")       // YouTube informado junto com upload
  titulo          String?
  duracaoSeg      Int?                 @map("duracao_seg")
  tomDetectado    String?              @map("tom_detectado")         // "G", "Em", "C#m"
  bpm             Float?
  status          StatusAnaliseAcordes @default(pendente)
  motivoFalha     String?              @map("motivo_falha")          // download_bloqueado, duracao_excedida, ...
  mensagemErro    String?              @map("mensagem_erro")
  // [{ "inicio": 0.0, "fim": 2.45, "acorde": "G" }, ...]  "N" = sem acorde
  acordes         Json?
  // [0.42, 1.30, 2.18, ...] tempos das batidas; o front monta a grade por compasso (4/4)
  batidas         Json?
  versaoAnalisador String?             @map("versao_analisador")     // permite reprocessar ao trocar de modelo
  solicitadoPor   Usuario?             @relation("AnalisesIniciadas", fields: [solicitadoPorId], references: [id], onDelete: SetNull)
  solicitadoPorId Int?                 @map("solicitado_por_id")
  iniciadoEm      DateTime?            @map("iniciado_em")           // para o cron de travados
  criadoEm        DateTime             @default(now()) @map("criado_em")
  atualizadoEm    DateTime             @updatedAt @map("atualizado_em")

  solicitacoes    SolicitacaoAnaliseAcordes[]

  @@index([status])
  @@map("analises_acordes")
}

// Quem pediu cada análise: histórico "Minhas análises" e lista de quem recebe a notificação.
model SolicitacaoAnaliseAcordes {
  id        Int            @id @default(autoincrement())
  analise   AnaliseAcordes @relation(fields: [analiseId], references: [id], onDelete: Cascade)
  analiseId Int            @map("analise_id")
  usuario   Usuario        @relation(fields: [usuarioId], references: [id], onDelete: Cascade)
  usuarioId Int            @map("usuario_id")
  criadoEm  DateTime       @default(now()) @map("criado_em")

  @@unique([analiseId, usuarioId])
  @@index([usuarioId, criadoEm])
  @@map("solicitacoes_analise_acordes")
}
```

Outras alterações no schema:

- `Usuario`: relações `analisesIniciadas AnaliseAcordes[] @relation("AnalisesIniciadas")` e
  `solicitacoesAnaliseAcordes SolicitacaoAnaliseAcordes[]`.
- `TipoNotificacao`: novos valores `analise_acordes_concluida` e `analise_acordes_falhou`.

Migration: `npx prisma migrate dev --name add_analise_acordes`.

**Privacidade das análises de upload:** só aparecem para quem as solicitou. O reaproveitamento por
hash vale apenas para o mesmo arquivo, byte a byte, e só devolve acordes/tom/BPM, nunca o áudio.

## 6. Etapa 2 — Microsserviço `audio-worker` (Python)

Novo diretório `/audio-worker` na raiz do monorepo, com **Python 3.11** e **FastAPI**.

### Stack

| Pacote | Uso |
|---|---|
| `fastapi` + `uvicorn` | API interna (socket dual-stack em `app/servidor.py`) |
| `yt-dlp[default]` (sem versão fixa: cada build pega a mais nova) + Deno | Metadados e download só do áudio (`bestaudio`). O Deno é o runtime JS que o yt-dlp exige para o YouTube |
| `ffmpeg` (no Dockerfile) | Conversão para `.wav` mono 44.1 kHz e `ffprobe` para a duração |
| `chord-extractor` (Chordino / NNLS-Chroma) | Linha do tempo de acordes, incluindo inversões (`E/G#`) |
| `librosa` | BPM e tempos das batidas (`beat.beat_track`), e cromagrama para o tom (perfis de Krumhansl) |
| `httpx` | Callback para o NestJS |

### Estrutura

```text
audio-worker/
├── Dockerfile            # python:3.11-slim + ffmpeg + Deno + vamp (numpy<2, setuptools<81)
├── railway.json          # build por Dockerfile, healthcheck /health
├── requirements.txt
├── tests/                # unitários + integração com áudio sintético (C–G–Am–F a 120 BPM)
└── app/
    ├── config.py         # variáveis de ambiente e cookies opcionais
    ├── servidor.py       # uvicorn em socket IPv6+IPv4 (dual-stack)
    ├── main.py           # rotas, autenticação X-Internal-Key
    ├── fila.py           # fila em memória (asyncio.Queue) com 1 job por vez
    ├── processamento.py  # baixa/converte/analisa um job e limpa a pasta em finally
    ├── downloader.py     # yt-dlp: metadados, limite de duração, cookies opcionais
    ├── audio.py          # ffprobe (duração) e ffmpeg (wav mono)
    ├── analisador.py     # Chordino + librosa; normaliza acordes, tom e batidas
    └── callback.py       # POST para o NestJS com retentativas
```

### Contrato

**`POST /jobs/youtube`** (header `X-Internal-Key`)

```json
{ "analiseId": 42, "youtubeId": "dQw4w9WgXcQ" }
```

**`POST /jobs/upload`** (multipart: `analiseId` + `arquivo`, header `X-Internal-Key`)

As duas rotas respondem **202** assim que o job entra na fila. Se a fila estiver cheia (mais de 5
jobs), respondem **503** e o NestJS marca `falhou` com a mensagem "Servidor ocupado, tente
novamente em instantes".

**Callback `POST {BACKEND_INTERNAL_URL}/api/acordes/webhook`** (header `X-Webhook-Secret`)

```json
{
  "analiseId": 42,
  "status": "concluida",
  "titulo": "Nome do Louvor",
  "duracaoSeg": 312,
  "tomDetectado": "A",
  "bpm": 74.5,
  "versaoAnalisador": "chordino-1.0",
  "batidas": [0.42, 1.30, 2.18, 3.06],
  "acordes": [
    { "inicio": 0.0, "fim": 3.2, "acorde": "N" },
    { "inicio": 3.2, "fim": 6.4, "acorde": "A" },
    { "inicio": 6.4, "fim": 9.6, "acorde": "E/G#" }
  ]
}
```

Em caso de falha: `{ "analiseId": 42, "status": "falhou", "motivoFalha": "download_bloqueado", "mensagemErro": "..." }`.

Valores de `motivoFalha` vindos do worker: `download_bloqueado`, `video_indisponivel`,
`duracao_excedida`, `formato_invalido`, `erro_analise`. O NestJS usa mais três:
`servidor_ocupado` (fila do worker cheia, 503), `worker_indisponivel` (worker fora do ar ou erro
na chamada) e `tempo_esgotado` (cron).

### Regras do worker

- **Duração máxima: 12 minutos.** No YouTube a checagem é feita pelos metadados, antes do download.
  No upload, pelo `ffprobe`.
- O arquivo fica em `/tmp/<analiseId>/` e é apagado em `finally`, com sucesso ou erro.
- Pós-processamento: junta trechos vizinhos com o mesmo acorde e descarta trechos com menos de
  0,3 s, para a grade ficar legível.
- Cookies do YouTube são **opcionais**: se `YOUTUBE_COOKIES_BASE64` existir, o worker grava em
  `/tmp/cookies.txt`; se não existir, baixa sem cookies.
- O callback tenta 3 vezes, com espera crescente. Se mesmo assim falhar, o cron do NestJS resolve
  (§7).
- O servidor escuta em `::` com dual-stack (IPv6 e IPv4), exigido pela rede privada do Railway.
  `uvicorn --host ::` sozinho fica só IPv6, por isso o `app/servidor.py` abre o socket.

## 7. Etapa 3 — Backend (NestJS) — módulo `acordes`

Segue os padrões atuais: DTOs com `class-validator`, Swagger, guards globais, `ResponseInterceptor`
e logger.

### Acesso

- Novo guard `PerfisDeteccaoAcordesGuard` em `common/guards/`, no mesmo formato do
  `PerfisMusicaGuard`. Ele libera ADM, Pastor, Ministro, Músico e Cantor e recusa o Sonoplasta com
  a mensagem "O perfil Sonoplasta não tem acesso à detecção de acordes."
- O guard é aplicado no `AcordesController`. O webhook fica em um controller separado
  (`AcordesWebhookController`), com `@Public()`, porque ele não tem usuário logado.

### Endpoints

| Método e rota | Proteção | Comportamento |
|---|---|---|
| `POST /acordes/youtube` | JWT + perfil + `@Throttle(5/min)` + cota diária | Valida a URL, extrai o `youtubeId`, devolve o cache (200) ou dispara o job (202) |
| `POST /acordes/upload` | JWT + perfil + `@Throttle(5/min)` + cota diária | `FileInterceptor` com `diskStorage`, limite de **20 MB**, mimetypes `audio/*`. Calcula o hash, devolve o cache ou dispara o job. Apaga o temporário em `finally` |
| `GET /acordes/:id` | JWT + perfil | Status e resultado. Análise de upload só para quem a solicitou |
| `GET /acordes` | JWT + perfil | "Minhas análises" (paginado, pelas solicitações do usuário) |
| `DELETE /acordes/:id/solicitacao` | JWT + perfil | Remove a análise do histórico do usuário (a análise em si continua no cache) |
| `POST /acordes/webhook` | `@Public()` + `X-Webhook-Secret` | Valida o segredo com `timingSafeEqual`, salva o resultado e notifica os solicitantes |

Observações:

- **Cota diária:** 10 análises **novas** por usuário por dia, contando as `AnaliseAcordes` com
  `solicitadoPorId` igual ao do usuário. Resultados vindos do cache não contam.
- **Webhook e `ValidationPipe`:** como o pipe usa `forbidNonWhitelisted: true`, o DTO do callback
  declara `acordes` com `@ValidateNested({ each: true })`, `@Type(() => TrechoAcordeDto)` e
  `@ArrayMaxSize(2000)`. O mesmo vale para `batidas` (`@IsNumber({}, { each: true })`,
  `@ArrayMaxSize(3600)`). Para não depender do limite global de 100kb, o `main.ts` registra um
  parser JSON de **1mb** só para `/api/acordes/webhook`, antes do parser global. O segredo é
  conferido por um guard antes da validação do corpo.
- **Webhook idempotente:** callback para uma análise que já não está `processando` é ignorado.
- **Chamada ao worker:** é feita com `fetch` e timeout de 60 s (para cobrir o cold start). Se o
  worker não responder ou devolver erro, a análise vira `falhou` e o front mostra a mensagem.
- **Notificação:** cria a `Notificacao` (`analise_acordes_concluida` ou `analise_acordes_falhou`,
  com `referenciaId = analise.id`) para cada solicitante e envia pelo `PushService`. Em
  `urlDaNotificacao`, esses dois tipos abrem `/acordes/{referenciaId}`.
- **Cron (`@nestjs/schedule`)**, a cada 5 minutos: marca como `falhou` as análises em `processando`
  com `iniciadoEm` há mais de 15 minutos (`motivoFalha = tempo_esgotado`).
- **Rede privada:** a API hoje escuta em `0.0.0.0`. Se o ambiente do Railway for só IPv6 na rede
  privada, troca-se para `'::'`, que no Linux também atende IPv4. É preciso confirmar no deploy.

## 8. Etapa 4 — Frontend (Angular 19)

### Rota e menu

- Rotas lazy com `canActivate: [deteccaoAcordesGuard]` (novo, em `guards/perfil.guard.ts`, com a
  constante `perfisDeteccaoAcordes`). O `/acordes/:id` tem `data: { modoFoco: true }`.
  - `/acordes`: nova análise (YouTube ou upload) + "Minhas análises".
  - `/acordes/:id`: player + acordes.
- Sidebar: item `{ label: 'Detectar Acordes', icon: 'graphic_eq', route: '/acordes',
  perfisPermitidos: ['ADM', 'Pastor', 'Ministro', 'Musico', 'Cantor'] }`. A lista de perfis vira
  uma constante compartilhada com o guard.
- Bottom-nav: não muda.

### Serviços e utilitários

1. **`AcordesService`**
   - `analisarYoutube(url)` e `analisarUpload(arquivo, linkReferencia?)`. O acompanhamento
     (`acompanhar(id)`) faz polling com `timer(0, 3000)` + `exhaustMap` +
     `takeWhile(emAndamento, true)`, até 16 minutos (o cron do back expira em 15).
   - O progresso do upload usa `reportProgress` do `HttpClient`.
2. **Transposição (`utils/acordes-teoria.ts`) e grade (`utils/acordes-grade.ts`)**
   - É trabalho novo: hoje não existe nenhum utilitário de transposição.
   - Transpõe de −11 a +11 semitons, incluindo o baixo invertido (`D/F#` +2 → `E/G#`).
   - Grafia: sustenidos ou bemóis conforme o tom de destino (por exemplo, `F` usa `Bb`, não `A#`).
   - Coberto por testes unitários.
3. **Busca do acorde ativo:** busca binária sobre `inicio` para achar o índice do tempo atual.

### Componente `AnaliseAcordesComponent` (standalone, `/acordes/:id`)

- **Duas fontes de reprodução** atrás de uma mesma interface (`play`, `pause`, `seekTo`,
  `tempoAtual`):
  - YouTube: `@angular/youtube-player` **na versão 19.x**, que usa o embed oficial.
  - Upload: `<audio>` com `URL.createObjectURL(arquivo)`.
- **Sincronização:** relógio de 100 ms fora da zona do Angular, lendo o tempo do player para o
  signal `tempo`. Os índices ativos são `computed` (busca binária).
- **Upload:** o arquivo fica só em memória na sessão (`ArquivosAudioLocaisService`). Ao voltar
  depois, a grade aparece e o usuário seleciona o arquivo de novo (conferido pelo SHA-256).
- **Tela** (ver [prototipo.html](./prototipo.html)):
  - "Agora" e "Próximo" em destaque, com as batidas do compasso, para o músico se antecipar.
  - Faixa horizontal do tempo, com os blocos de acorde passando sob um cursor central.
  - Grade por compasso (4/4, 4 compassos por linha, tempo à esquerda), montada a partir de
    `batidas`, com auto-scroll suave. Tocar em um acorde pula para aquele trecho (`seekTo`).
  - Ferramentas de estudo, todas no front: **Transpor** (o tom exibido muda junto), **Capo**
    (mostra as formas), **Simplificar** (remove 7ª/9ª/inversões), **Velocidade** (0,5×/0,75×/1×,
    via `setPlaybackRate` no YouTube e `playbackRate` no `<audio>`) e **Repetir A–B**.
  - Aviso fixo: "Acordes gerados automaticamente — podem conter erros."
- **Celular:** a rota do player esconde o bottom-nav (flag de rota lida pelo `MainLayoutComponent`)
  e as ferramentas de estudo ficam numa folha "Ajustes". A troca de layout usa container queries
  (700px). Enquanto toca, a tela fica acesa (Wake Lock, quando o navegador suporta).
- **Lista (`/acordes`):** campo de link + "Enviar áudio" (modal no desktop, bottom sheet no
  celular), cota do dia e "Minhas análises" com busca e filtro por origem. Itens processando ou
  com falha abrem a tela de detalhe do status.
- **Falha de download do YouTube:** cartão "Não conseguimos baixar o áudio deste vídeo. Envie o
  arquivo de áudio da música" com botão de upload, levando o link como `linkReferencia`.
- **Limitação conhecida:** no iOS em modo PWA, o áudio para quando a tela bloqueia (limitação da
  plataforma, sem solução no app).

## 9. Riscos e limitações

| Risco | Impacto | Tratamento |
|---|---|---|
| YouTube bloqueia o download vindo de IP de cloud (exige PO token ou login) | Alto e recorrente | O upload é o caminho garantido; YouTube fica como "melhor esforço". yt-dlp com versão fixada e atualização frequente. Cookies opcionais |
| Termos de Uso do YouTube proíbem baixar o áudio fora do player oficial | Jurídico | O áudio nunca é guardado nem redistribuído; só os metadados derivados (acordes/tom/BPM) ficam salvos. A reprodução usa o embed oficial. **É uma decisão de risco consciente do produto**: o upload é a alternativa sem esse problema |
| Conta usada nos cookies pode ser banida | Médio | Conta dedicada, sem vínculo com contas pessoais nem da igreja. A feature funciona sem cookies |
| Precisão dos acordes (cerca de 65–75% em maiores e menores; pior em acordes estendidos e arranjos densos) | Expectativa do usuário | Aviso na tela, `versaoAnalisador` salvo para reprocessar quando o modelo melhorar |
| Upload de áudio protegido por direitos autorais | Baixo | O arquivo é processado e apagado na hora; o usuário só vê o resultado do próprio upload |
| Fila em memória se perde se o worker reiniciar | Baixo | O cron marca as análises travadas como `falhou` e o usuário pode pedir de novo |
| Cold start do worker com App Sleeping | Baixo | Timeout de 60 s na chamada e mensagem "preparando analisador..." no front |

## 10. Infraestrutura e deploy (Railway)

### Serviço `audio-worker`

- No projeto do Railway: **+ New → GitHub Repo**, com root directory `/audio-worker` e build por
  `Dockerfile`.
- **Sem domínio público.** Acesso só pela rede privada:
  `http://audio-worker.railway.internal:8000`.
- **App Sleeping** ligado. **A confirmar no deploy:** se uma requisição pela rede privada acorda o
  serviço. Se não acordar, o serviço fica sempre ligado com o mínimo de recursos.
- Memória: começar com limite de **1 GB** e ajustar depois de medir o consumo com músicas reais.
- Atualização do `yt-dlp`: rebuild periódico da imagem.

### Variáveis de ambiente

**NestJS (Railway):**

```env
AUDIO_WORKER_URL="http://audio-worker.railway.internal:8000"
AUDIO_WORKER_KEY="segredo-forte-1"        # enviado ao worker em X-Internal-Key
ACORDES_WEBHOOK_SECRET="segredo-forte-2"  # esperado no callback em X-Webhook-Secret
ACORDES_COTA_DIARIA=10
```

**audio-worker (Railway):**

```env
INTERNAL_API_KEY="segredo-forte-1"
WEBHOOK_SECRET="segredo-forte-2"
BACKEND_INTERNAL_URL="http://<servico-back>.railway.internal:<porta>"
DURACAO_MAXIMA_SEG=720
YOUTUBE_COOKIES_BASE64=""                 # opcional
YTDLP_PROXY_URL=""                        # opcional
```

## 11. Ordem de implementação

1. **audio-worker local:** análise de arquivo (`/jobs/upload`) primeiro. É o caminho garantido e
   permite medir a precisão com músicas do repertório real. Depois o `/jobs/youtube`.
2. **Banco + backend:** migration, módulo `acordes`, guard de perfil, webhook, notificações,
   cron e testes unitários (extração de `youtubeId`, cota, idempotência do webhook, guard).
3. **Frontend:** menu e rota, tela de nova análise (YouTube e upload), polling, player com as
   duas fontes, transposição com testes.
4. **Deploy:** serviço no Railway, rede privada, App Sleeping (confirmar o acordar pela rede
   privada), teste do download do YouTube a partir do Railway e teste ponta a ponta na PWA
   (Android e iOS).

### Fase futura (fora deste escopo)

- Botão "Ver acordes" na biblioteca de músicas, usando o `linkYoutube` que já existe em
  `Musica`/`MusicaVersao`.
- Salvar o tom e o BPM detectados direto na versão da música.
- Trocar o Chordino por um modelo neural (por exemplo, BTC) se a precisão não for suficiente.

## 12. Status da implementação

Implementado no código (sem deploy):

- **audio-worker:** completo, com testes (unitários e integração) rodando dentro da imagem Docker.
  Teste ponta a ponta local: upload e YouTube com callback, a partir de IP residencial.
- **Banco:** migration `20261214_add_analise_acordes`, gerada com `prisma migrate diff` (sem tocar
  no banco). Aplicar com `npx prisma migrate deploy`.
- **Backend:** módulo `acordes` (controllers, service, cliente do worker, cron, guards),
  notificações e push; testes com Jest e supertest.
- **Frontend:** menu, rotas, lista + upload (`/acordes`), acompanhamento, falha e player
  (`/acordes/:id`); testes com Karma.

Pendente: deploy no Railway (§10), teste do download do YouTube a partir do IP do Railway, teste
na PWA em Android e iOS.
