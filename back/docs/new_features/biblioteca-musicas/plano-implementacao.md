# Biblioteca de músicas 2.0 — busca gospel, medleys, versões e importação

**Protótipo navegável:** [prototipo.html](./prototipo.html) · **Análise:** [analise.md](./analise.md)  
**Status:** plano aprovado; implementação aguardando autorização

## 1. Problema

Cadastrar música hoje é 100% manual (título, artista, 2 tons, BPM, tipos, 2 links). Concorrentes
aceleram com busca no Deezer/Spotify, mas um app gospel **não pode exibir música secular**. Além
disso faltam: **medley** (ex.: "Bondade de Deus + Jeová Jireh"), **versões** de uma mesma música
(Original / Acústico / tom da cantora) e **importação em lote**.

## 2. Decisões confirmadas

| Tema | Decisão |
|---|---|
| Música católica | Permitida (gênero "Música Religiosa"); ADM pode bloquear artistas |
| Cadastro manual | Livre para quem já cadastra (não passa pelo filtro) |
| Partes do medley | Escolhidas do catálogo (ou buscadas na hora) |
| Escopo | Busca + manual + medley + sugestões + versões + importação .xlsx + BPM/tom automático + curadoria ADM |

## 3. Pesquisa de APIs (testada em 01/12/2026)

| API | Custo | Gênero | Observações |
|---|---|---|---|
| **Deezer** (`api.deezer.com`) | Grátis, sem chave, 50 req/5 s por IP | Por **álbum** (`genre_id = 186` "Música Religiosa") | Capa 1000px, duração, ISRC, `chart/186` = ranking gospel BR. `bpm` quase sempre 0. **`/genre/186/artists` devolve artistas seculares (Anitta etc.) — não usar.** |
| **iTunes Search** | Grátis, sem chave, ~20 req/min | Por **faixa** (`primaryGenreName`: "Música religiosa", "Gospel", "Cristã e gospel") | Bom desempate quando o Deezer não tem gênero |
| Spotify | Exige app + OAuth; gêneros/recomendações restritos para apps novos | Só por artista | Descartado |
| GetSongBPM | Grátis com chave + **link obrigatório** para getsongbpm.com | — | BPM e tom original como *sugestão* |

Amostra real (10 buscas, 60 faixas): **0 músicas seculares passaram** pelo filtro de gênero do
álbum ("Evidências", pagode, samba, MPB e covers ficaram de fora). Falsos negativos: álbuns gospel
com `genre_id = -1` (Aline Barros "Jeová Jireh", Isaías Saad acústico) ou 165 (Silas Magalhães).
O iTunes classificou esses casos corretamente como religiosos.

## 4. Filtro anti-secular ("fail closed")

Executado **só no backend** (o front nunca fala com o Deezer):

1. Artista **bloqueado** pelo ADM → oculta.
2. Álbum com `genre_id = 186` → mostra.
3. Artista **confiável** (marcado pelo ADM, ou automático: ≥ 2 álbuns 186 já vistos e nenhum fora) → mostra.
4. Gênero `-1`/outro → confere no iTunes (título + artista); se religioso → mostra.
5. Qualquer outra situação, inclusive erro ou timeout de API → **oculta**. A resposta informa
   `ocultas: n` para a UI dizer "X resultados ocultos por não serem do meio gospel".

Gêneros de álbum, reputação de artista e checagens do iTunes ficam em cache no Postgres
(sobrevive ao *sleep* do Render), com `@nestjs/throttler` na rota de busca.

## 5. Modelo de dados (migração única, aditiva)

- `Musica` + `formato` (`musica | medley`), `origem` (`manual | deezer | importacao`), `capaUrl?`,
  `externoId?` (único por origem, para não duplicar), `isrc?`, `duracaoSeg?`.
  **Os campos atuais (`tom`, `tomFeminino`, `bpm`, `tipos`, `linkYoutube`, `linkSpotify`) continuam
  existindo como espelho da versão principal**, assim as ~25 telas e serviços que já os leem não mudam.
- **`MusicaVersao`**: `musicaId`, `nome` ("Original", "Acústico"…), `principal`, `tom`, `tomFeminino`,
  `bpm`, `duracaoSeg`, `tipos[]`, `linkYoutube`, `linkSpotify`, `linkCifra`, `referencias Json`
  (`[{descricao,url}]`), `observacoes`, `ordem`.
  A migração de dados cria uma versão "Original" para cada música existente.
- **`MedleyParte`**: `medleyId → Musica`, `musicaId → Musica` (Restrict), `versaoId?`, `ordem`, `tom?`,
  `trecho?` (ex.: "só refrão"). **Sem limite de partes** (mínimo 2, nenhum máximo) e a mesma música pode
  aparecer mais de uma vez (ex.: retomar o refrão da 1ª no final), por isso a chave única é
  `(medleyId, ordem)` e **não** `(medleyId, musicaId)`. No DTO: `@ArrayMinSize(2)` sem `@ArrayMaxSize`.
  Para repertório, escala e confirmação, o medley **é uma Musica**
  (formato `medley`, artista = intérprete/ministério), então essas regras não mudam.
- `RepertorioMusica` + `versaoId?` (SetNull). Prioridade do tom: `tomOverride` > versão > música.
  Atenção: `RepertoriosService.update()` apaga e recria `RepertorioMusica` (repertorios.service.ts:246), então
  o DTO de create/update precisa trazer `versaoId` por música, senão a versão escolhida se perde a cada edição.
- `ArtistaCatalogo` (provedor, externoId, nome, status `automatico | confiavel | bloqueado`, contadores)
  e `CatalogoCache` (chave, valor Json, verificadoEm) para os gêneros de álbum e as checagens do iTunes.

Migração gerada com `prisma migrate diff` e aplicada com `migrate deploy` (**nunca `db push` em prod**).
Testes locais com `DATABASE_URL` apontando para um banco local.

## 6. API (novos endpoints, restritos aos perfis de música)

- `GET /musicas/catalogo/buscar?q=` → `{ biblioteca[], externas[], ocultas }` (a biblioteca vem primeiro)
- `GET /musicas/catalogo/sugestoes` → `chart/186` (cache de 6 h) sem o que já está na biblioteca nem os bloqueados
- `GET /musicas/catalogo/faixa/:id` → dados para pré-preencher (capa, duração, ISRC, links e BPM/tom do GetSongBPM se houver chave)
- `POST/PUT /musicas` ampliados com `versoes[]`, `partes[]` (medley), `origem`, `externoId`, `capaUrl`.
  `externoId` repetido → 409 com o id existente ("Já está na biblioteca")
- `GET /musicas/importar/modelo` (.xlsx), `POST /musicas/importar?simular=true|false` (exceljs; uma linha por versão;
  coluna `partes` com quantos títulos quiser separados por `;`, ex.: `Bondade de Deus; Jeová Jireh; Deus de Promessas`)
- `GET/PUT /musicas/catalogo/artistas` (só ADM: confiar/bloquear)
- `GETSONGBPM_API_KEY` opcional: sem a chave, o recurso fica desligado (mesmo padrão do VAPID)

## 7. Front (UX)

1. **Músicas** (lista): capas, abas *Músicas · Medleys · Artistas*, botão "+" → hub.
2. **Adicionar música** (hub): busca gospel ("Deezer · só músicas gospel"), carrossel de **Sugestões**
   (ranking gospel), atalhos **Criar medley**, **Cadastrar manualmente** e **Importar planilha**.
3. **Resultados**: "Na sua biblioteca" primeiro, depois "Catálogo gospel". Estado vazio mostra quantos
   resultados foram ocultados e oferece o cadastro manual.
4. **Revisar e salvar** (mesmo componente do cadastro manual, refeito): capa, título, artista,
   observações e **Versões** (cards com Clonar/Editar). BPM/tom sugeridos aparecem com o selo "confira".
5. **Folha de versão**: nome, tom M/F, BPM, duração, momentos do culto, links (YouTube, Spotify, Cifra, outros).
6. **Criar medley**: adicionar **quantas músicas quiser** (2 ou mais, sem limite; cada toque adiciona uma
   parte e a mesma música pode repetir), busca na biblioteca com opção de buscar fora, reordenar ↑ ↓,
   tom e trecho por parte, sequência de tons (ex.: D → G → A → D); título sugerido "A + B + C…"
   (sem nomes repetidos, editável); intérprete. Na escala, o medley mostra a sequência completa de tons.
7. **Importar planilha**: passo a passo, *simular* (n ok / duplicadas / erros por linha) → confirmar.
8. **Curadoria (ADM)**: artistas bloqueados, confiáveis e "sem gênero" para revisar.
9. **Repertório e nova escala**: se a música tem mais de 1 versão, mostra chips para escolher a versão.

## 8. Todos (ordem sugerida)

`docs-prototipo` ✅ (publicado em `back/docs/new_features/biblioteca-musicas/`). O detalhamento das demais
está na seção 10 (plano de implementação).

## 9. Riscos e cuidados

- Termos do Deezer: exibir atribuição "Dados: Deezer" e link para a faixa; não armazenar áudio
  (o preview de 30 s só é tocado via URL).
- Capas são URLs externas (`cdn-images.dzcdn.net`), então não sobem para o nosso storage.
- Gênero errado na origem (álbum secular marcado como 186) → o ADM bloqueia o artista, e a lista de bloqueados vale para todos.
- `ultimoUso`, privacidade do `motivoRecusa` e o update incremental do repertório não são afetados.

## 10. Plano de implementação (aguardando autorização — nada foi codificado)

### 10.0 Premissas e regras de execução

- Branch `feat/biblioteca-musicas`; entregar em **5 PRs** pequenos e independentes (10.9), cada um deployável sozinho.
- **Banco local obrigatório**: `back/.env` aponta para o Supabase de PROD e os `@Cron` notificam usuários reais.
  Rodar API, Prisma e scripts sempre com `DATABASE_URL` de um Postgres local (ver back/README.md, passo
  `migrate diff --from-empty` + `migrate resolve --applied` + `migrate deploy`).
- Nunca `prisma db push`/`migrate dev` em PROD; só `migrate diff` (offline) + `migrate deploy`.
- Lint só dos arquivos tocados (`npx eslint <arquivos>`), nunca `npm run lint` inteiro.
- Compatibilidade: o front atual continua funcionando durante todo o rollout (campos legados de `Musica`
  preservados como espelho da versão principal; `versoes`/`partes` opcionais no DTO).
- Regra de negócio dependente de domínio fica em **funções puras** (`*.ts` sem Nest/Prisma) com spec Jest/Jasmine
  próprio, no mesmo padrão de `uso-musicas.ts`, `escalacao-diff.ts` e `nova-escala.dominio.ts`.

### 10.1 Fase 1 — Schema e migração (`schema-versoes-catalogo`)

Arquivo: `back/prisma/schema.prisma`

- Novos enums: `FormatoMusica { musica medley }`, `OrigemMusica { manual deezer importacao }`,
  `StatusArtistaCatalogo { automatico confiavel bloqueado }`.
- `Musica` + `formato FormatoMusica @default(musica)`, `origem OrigemMusica @default(manual)`, `capaUrl String?`,
  `externoId String?`, `isrc String?`, `duracaoSeg Int?`; relações `versoes MusicaVersao[]`,
  `partes MedleyParte[] @relation("MedleyPartes")`, `usadaEmMedleys MedleyParte[] @relation("ParteMusica")`;
  `@@unique([origem, externoId])` (NULLs não colidem no Postgres → manuais sem `externoId` livres).
- `MusicaVersao` (`musicas_versoes`): `id`, `musicaId` (Cascade), `nome`, `principal Boolean`, `tom`, `tomFeminino`,
  `bpm`, `duracaoSeg?`, `tipos TipoMusica[]`, `linkYoutube`, `linkSpotify`, `linkCifra`, `referencias Json?`,
  `observacoes`, `ordem`, `criadoEm`; `@@index([musicaId])`. "Uma principal por música" garantido no service
  (índice parcial não é representável no Prisma e geraria drift).
- `MedleyParte` (`medleys_partes`): `id`, `medleyId` (Cascade), `musicaId` (**Restrict**), `versaoId?` (SetNull),
  `ordem`, `tom String?`, `trecho String?`; **`@@unique([medleyId, ordem])`** (permite repetir música), `@@index([musicaId])`.
- `RepertorioMusica` + `versaoId Int?` → `MusicaVersao` (SetNull).
- `ArtistaCatalogo` (`artistas_catalogo`): `id`, `provedor @default("deezer")`, `externoId`, `nome`, `status`,
  `albunsGospel Int @default(0)`, `albunsOutros Int @default(0)`, `atualizadoPorId Int?`, `atualizadoEm`;
  `@@unique([provedor, externoId])`.
- `CatalogoCache` (`catalogo_cache`): `chave String @id`, `valor Json`, `expiraEm DateTime`; `@@index([expiraEm])`.

Migração `back/prisma/migrations/20261207_biblioteca_musicas/migration.sql`:
1. `git show HEAD:back/prisma/schema.prisma > %TEMP%\schema-antigo.prisma`;
   `npx prisma migrate diff --from-schema %TEMP%\schema-antigo.prisma --to-schema prisma/schema.prisma --script`.
2. Anexar a migração de dados: `INSERT INTO musicas_versoes (musica_id, nome, principal, tom, tom_feminino, bpm,
   tipos, link_youtube, link_spotify, ordem, …) SELECT id, 'Original', true, tom, tom_feminino, bpm, tipos,
   link_youtube, link_spotify, 0 … FROM musicas;`
3. Validar no banco local: `migrate deploy`, contar `musicas` = `musicas_versoes`, `npx prisma validate`,
   `npx prisma generate`, `npx tsc --noEmit`.

### 10.2 Fase 2 — Versões e medley no back (`back-versoes-medley`)

Novos arquivos em `back/src/musicas/`:
- `dto/versao-musica.dto.ts` (`VersaoMusicaDto`: `id?`, `nome`, `principal?`, tons, `bpm` 0–300, `duracaoSeg?`,
  `tipos[]`, links, `linkCifra`, `referencias[{descricao,url}]`, `observacoes`).
- `dto/medley-parte.dto.ts` (`musicaId`, `versaoId?`, `tom?`, `trecho?` com `@IsIn(TRECHOS)`).
- `versoes.ts` (puro): `normalizarVersoes(dto)` — sem `versoes` monta "Original" a partir dos campos legados;
  garante exatamente 1 principal (a 1ª se nenhuma); `espelhoDaPrincipal(versao)` → campos legados de `Musica`.
- `medley.ts` (puro): `validarPartes(partes, encontradas, medleyId?)` — **≥ 2, sem máximo**, música existe,
  não é medley, não é o próprio medley, `versaoId` pertence à `musicaId`; `tituloSugerido` (sem nomes
  repetidos); `sequenciaDeTons`; constante `TRECHOS`.

Alterações:
- `dto/create-musica.dto.ts`: `formato?`, `origem?`, `externoId?`, `capaUrl?` (`@IsUrl({ protocols: ['https'] })`),
  `isrc?`, `duracaoSeg?`, `versoes?` (`@ValidateNested({ each: true }) @Type`), `partes?`
  (`@ValidateIf(formato === 'medley') @ArrayMinSize(2)`, **sem `@ArrayMaxSize`**).
- `musicas.service.ts`:
  - `create`/`update` dentro de `$transaction`; campos legados = espelho da principal.
  - `update` de versões por **upsert por `id`** (cria novas, atualiza existentes, apaga as ausentes → o
    `versaoId` em repertórios antigos vira NULL e cai no tom da música). Partes do medley: `deleteMany` + `createMany`.
  - `include` de `versoes` (por `ordem`) e `partes` (com `musica { id, titulo, artista, capaUrl }`, por `ordem`)
    em `getAll`/`getById`/`buscar`; `getAll` ganha filtro opcional `formato` (abas).
  - `remove`: se `usadaEmMedleys` > 0 → `ConflictException('Esta música faz parte do medley "X"')`.
  - Dedupe: `externoId` já existente → `ConflictException({ message: 'Já está na biblioteca', musicaId })`
    (pré-checagem + captura de `P2002`).
- `musicas.controller.ts`: `?formato=` no `GET /`.

Testes (Jest, `npx jest src/musicas`):
- `versoes.spec.ts`: legado → Original; 0/2 principais normalizados; espelho.
- `medley.spec.ts`: 1 parte falha; **5 partes com repetição passam**; **30 partes passam**; medley dentro de
  medley falha; `versaoId` de outra música falha; título sem repetidos.
- `musicas.service.spec.ts` (novo, mock do Prisma como em `repertorios.service.spec.ts`): upsert de versões,
  409 no `externoId`, 409 ao apagar música usada em medley.

### 10.3 Fase 3 — Catálogo gospel externo (`back-catalogo-externo`)

Novo módulo `back/src/catalogo/` (importado em `app.module.ts`), rotas sob `api/musicas/catalogo`
(sem conflito com `api/musicas/:id`, que casa só 1 segmento):
- `deezer.client.ts` / `itunes.client.ts`: `fetch` nativo + `AbortSignal.timeout(4000)`; concorrência máx. 5
  para `GET /album/:id` (limite Deezer 50 req/5 s).
- `filtro-gospel.ts` (puro): `classificar(faixa, { generoAlbum, artista, itunes })` → `{ mostrar, motivo }`,
  implementando as 5 regras da seção 4 (**erro/timeout ⇒ oculta**). `atualizarReputacao(artista, generoAlbum)`
  (automático = ≥ 2 álbuns 186 e 0 fora).
- `catalogo-cache.service.ts`: get/set em `CatalogoCache` com TTL (gênero de álbum 30 d, iTunes 30 d,
  chart 6 h) + limpeza diária (`@Cron`, só apaga cache — não notifica ninguém).
- `catalogo.service.ts`: `buscar(q)` → `{ biblioteca, externas (com jaNaBiblioteca/musicaId), ocultas, fonte: 'Deezer' }`;
  `sugestoes()` (`chart/186/tracks`, sem as já cadastradas e bloqueadas); `faixa(id)` para pré-preencher.
- `catalogo.controller.ts`: `GET buscar` com `@Throttle({ default: { limit: 20, ttl: 60000 } })`,
  `GET sugestoes`, `GET faixa/:id`.
- Testes: `filtro-gospel.spec.ts` (tabela com os casos reais da pesquisa: Anitta/"Evidências" ocultas;
  Aline Barros `-1` + iTunes religioso aparece; erro do iTunes oculta; bloqueado oculta mesmo com 186);
  `catalogo.service.spec.ts` com clients mockados. **Nenhum teste chama a internet.**

### 10.4 Fase 4 — GetSongBPM opcional (`back-getsongbpm`)

- `catalogo/getsongbpm.client.ts`; sem `GETSONGBPM_API_KEY` é no-op (mesmo padrão do VAPID, com log de aviso único).
- `faixa(id)` passa a trazer `sugestoes: { bpm?, tom?, fonte: 'GetSongBPM', link }` (a UI mostra "confira" + link obrigatório).
- `.env.example` e back/README.md: documentar a variável (vazia). Spec com o client mockado.

### 10.5 Fase 5 — Importação .xlsx (`back-importacao`)

- `npm i exceljs` no back.
- `back/src/musicas/importacao/`: `planilha.ts` (puro: linhas → músicas agrupadas por título+artista; uma linha
  por versão; `formato=medley` com coluna `partes` = **quantos títulos quiser separados por `;`**, resolvidos por
  título normalizado sem acento; ambíguo/inexistente → erro na linha), `importacao.service.ts`, rotas
  `GET api/musicas/importar/modelo` e `POST api/musicas/importar?simular=true|false` (`FileInterceptor`,
  máx. 2 MB / 2.000 linhas, só `.xlsx`). `simular` é o padrão; a confirmação grava em transação e
  reaproveita `MusicasService.create`. Duplicadas (mesmo título+artista ou `externoId`) são puladas e reportadas.
- Rotas literais declaradas **antes** de `@Get(':id')` no controller.
- Testes: `planilha.spec.ts` (medley com 4 partes; parte inexistente; duplicada; versões agrupadas).

### 10.6 Fase 6 — Curadoria ADM (`back-curadoria`)

- Em `catalogo.controller.ts` com `@UseGuards(AdminGuard)`: `GET api/musicas/catalogo/artistas?status=`,
  `PUT api/musicas/catalogo/artistas/:id` (`{ status }`), `POST api/musicas/catalogo/artistas/bloquear`
  (a partir de um resultado de busca: `externoId` + `nome`). Bloquear invalida o cache de sugestões.
- Spec do service + verificação de que não-ADM recebe 403.

### 10.7 Fases 7–11 — Front (Angular 19)

Base comum:
- `front/src/app/models/index.ts`: `Musica` + `formato`, `origem`, `capaUrl`, `versoes: MusicaVersao[]`,
  `partes?: MedleyParte[]`; novos `MusicaVersao`, `MedleyParte`, `ResultadoCatalogo`, `FaixaExterna`,
  `ArtistaCatalogo`, `RelatorioImportacao`. `MusicaForm` ganha `versoes`, `partes`, `formato`, `origem`, `externoId`, `capaUrl`.
- `services/musica.service.ts`: `getMusicas(…, formato?)`, envio de `versoes`/`partes`; novo
  `services/catalogo.service.ts` (buscar, sugestões, faixa, artistas, importar). Conferir `mock-api.service.ts`
  (só delega; ajustar assinaturas se necessário).
- Rotas em `app.routes.ts` (todas com `musicaAdminGuard`, curadoria com `adminGuard`):
  `musicas/adicionar`, `musicas/medley/novo`, `musicas/importar`, `musicas/curadoria`; `musicas/:id/editar`
  continua, abrindo o editor certo conforme o `formato`.

`front-lista-hub`: `pages/musicas` com capas (fallback de iniciais), abas Músicas · Medleys · Artistas, "+";
nova `pages/adicionar-musica` (busca com debounce 400 ms, sugestões, atalhos, resultados com "Na sua
biblioteca" primeiro, aviso de `ocultas`, "Dados: Deezer", estado vazio → manual).

`front-cadastro-versoes`: refazer `pages/cadastro-musica` com `FormArray` de versões em cards (Clonar/Editar/
Principal) e `folhas/versao-folha.component` (mesmo padrão das folhas da nova escala); pré-preenchimento por
`?deezerId=`; selo "confira" nas sugestões; 409 "Já está na biblioteca" → link para a música.

`front-medley`: `pages/cadastro-medley` + `cadastro-medley.dominio.ts` (puro: `adicionarParte` — **sempre
adiciona; repetida entra como "Só refrão"**, `mover`, `remover`, `tituloSugerido`, `sequenciaDeTons`); busca na
biblioteca com "buscar fora" (abre o hub em modo seleção); botão "Continuar com N partes" habilitado a partir de 2.

`front-importacao`: `pages/importar-musicas` (baixar modelo → enviar → relatório da simulação por linha → confirmar).

`front-curadoria`: `pages/curadoria-artistas` (abas Bloqueados / Confiáveis / Sem gênero) + item no menu só para ADM.

Testes (Jasmine, `npx ng test --watch=false --include=<specs>`): `cadastro-medley.dominio.spec.ts` (5 partes
com repetição, 30 partes, mover nos limites, título sem repetidos), spec da `adicionar-musica` (biblioteca
primeiro, aviso de ocultas), spec do `FormArray` de versões (uma principal).

### 10.8 Fase 12 — Versão no repertório e na nova escala (`front-versao-repertorio`)

Back (`back/src/repertorios/`):
- `MusicaRepertorioDto` + `versaoId?` (`@IsInt`); validar que a versão pertence à música (400 caso contrário).
- `criarMusicas` grava `versaoId` **nos dois ramos** (com bloco ~l.378 e legado ~l.393).
- `include` da versão (`musica.versoes` + `versao`) e `formatMusica` (~l.705) devolve `versao` e
  `tomEfetivo = tomOverride ?? versao.tom ?? musica.tom`; medley devolve as partes (sequência de tons).
- `musicasComTomAlterado` (~l.569) passa a comparar o **tom efetivo** (`tomOverride` + versão), para notificar
  quando só a versão mudar. O update incremental de `EscalacaoMusico` não muda.
- Spec em `repertorios.service.spec.ts`: `versaoId` persiste no update; troca de versão notifica só os afetados.

Front:
- `nova-escala.dominio.ts` (~l.144) envia `versaoId`; `etapa-musicas` e `cadastro-repertorio` mostram chips de
  versão quando houver mais de 1; `repertorio-detail` mostra nome da versão e, no medley, a sequência de tons.
- Specs: `nova-escala.dominio.spec.ts` (versaoId no payload), `etapa-musicas.component.spec.ts` (chips).

### 10.9 Entrega (PRs) e rollout

| PR | Conteúdo | Pode subir sozinho porque… |
|---|---|---|
| 1 | Fases 1–2 (schema + versões + medley no back) | Migração aditiva; front atual segue mandando os campos legados |
| 2 | Fases 3, 4 e 6 (catálogo, GetSongBPM, curadoria) | Só endpoints novos |
| 3 | Fases 7–9 do front (lista, hub, cadastro com versões, medley) | Usa só PRs 1–2 |
| 4 | Fase 5 + front-importacao | Independente |
| 5 | Fase 12 (versão no repertório/escala) | Depende do PR 1 |

Ordem de deploy de cada PR: `npx prisma migrate deploy` → back (Render) → front. Rollback: reverter o
front/back; as colunas novas são aditivas e podem ficar.

### 10.10 Verificação por fase

- Back: `npx jest <specs da fase>`, `npx tsc --noEmit`, `npx eslint <arquivos tocados>`, `npm run build`.
- Front: `npx ng test --watch=false --include=<specs>`, `npx ng build`.
- Manual (banco local + `npm run dev:usuario-local`): repetir o roteiro do protótipo no app real — busca
  "Bondade de Deus" (só gospel; contador de ocultas), cadastro via Deezer, cadastro manual, **medley com 5
  partes e uma repetida**, versões no repertório, importação simulada, bloqueio de artista pelo ADM.
- Smoke real do Deezer/iTunes feito manualmente (fora do CI), registrando "0 seculares" numa amostra de buscas.

### 10.11 Fora do escopo / pendências

- `back/.env.example` está versionado com o que parece ser senha real do banco e chave VAPID privada —
  recomendado **rotacionar** essas credenciais e trocar por placeholders (tarefa separada, não faz parte desta feature).
- Spotify, áudio próprio e cifras completas continuam fora.
