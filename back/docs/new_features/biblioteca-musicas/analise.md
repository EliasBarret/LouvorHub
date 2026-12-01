# Biblioteca de músicas 2.0 — análise e protótipo

**Módulo:** Músicas  
**Data:** 01/12/2026  
**Status:** aprovado para implementação (nenhum código alterado ainda)  
**Protótipo navegável:** [prototipo.html](./prototipo.html)  
**Plano de implementação:** [plano-implementacao.md](./plano-implementacao.md)

> **Como usar o protótipo:** abra `prototipo.html` no navegador (só as fontes e os ícones vêm da internet). O painel da esquerda pula para cada tela; o da direita explica as decisões e mostra por que cada resultado da busca apareceu ou sumiu. Os dados são fictícios e ficam só no navegador. O botão **Reiniciar** volta ao início.

---

## 1. Resumo

Hoje cadastrar música é 100% manual (título, artista, 2 tons, BPM, tipos, 2 links). Os concorrentes aceleram com busca no Deezer/Spotify, mas um app gospel **não pode exibir música secular**. Também faltam:

- **Medley**: a cantora junta **quantas músicas quiser** (ex.: "Bondade de Deus + Jeová Jireh + Deus de Promessas"), e o resultado funciona como uma música autoral;
- **Versões** de uma mesma música (Original, Acústico, tom da cantora);
- **Importação em lote** por planilha.

O cadastro manual continua existindo e fica sempre a um toque ("Não encontrou? Cadastre manualmente").

## 2. Decisões confirmadas

| Tema | Decisão |
|---|---|
| Música católica | Permitida (gênero "Música Religiosa"); o ADM pode bloquear artistas |
| Cadastro manual | Livre para quem já cadastra (não passa pelo filtro) |
| Partes do medley | Escolhidas da biblioteca (ou buscadas na hora). **Mínimo 2, sem máximo**, e a mesma música pode repetir |
| Escopo | Busca + manual + medley + sugestões + versões + importação .xlsx + BPM/tom automático + curadoria ADM |

## 3. Pesquisa de APIs (testada em 01/12/2026)

| API | Custo | Gênero | Observações |
|---|---|---|---|
| **Deezer** (`api.deezer.com`) | Grátis, sem chave, 50 req/5 s por IP | Por **álbum** (`genre_id = 186` "Música Religiosa") | Capa, duração, ISRC, `chart/186` = ranking gospel BR. `bpm` quase sempre 0. **`/genre/186/artists` devolve artistas seculares — não usar.** |
| **iTunes Search** | Grátis, sem chave, ~20 req/min | Por **faixa** (`primaryGenreName`: "Música religiosa", "Gospel", "Cristã e gospel") | Desempate quando o Deezer não tem gênero |
| Spotify | Exige app + OAuth; gêneros restritos para apps novos | Só por artista | Descartado |
| GetSongBPM | Grátis com chave + link obrigatório | — | BPM e tom original como *sugestão*; desligado sem `GETSONGBPM_API_KEY` |

Amostra real (10 buscas, 60 faixas): **0 músicas seculares passaram** pelo filtro. Falsos negativos (álbuns gospel com `genre_id = -1` ou 165) foram classificados corretamente pelo iTunes.

## 4. Filtro anti-secular ("fail closed")

Roda **só no backend** (o front nunca fala com o Deezer):

1. Artista **bloqueado** pelo ADM → oculta.
2. Álbum com `genre_id = 186` → mostra.
3. Artista **confiável** (marcado pelo ADM, ou automático: ≥ 2 álbuns 186 vistos e nenhum fora) → mostra.
4. Gênero `-1`/outro → confere no iTunes; se religioso → mostra.
5. Qualquer outro caso, inclusive erro ou timeout → **oculta**. A resposta traz `ocultas: n` para a UI avisar "X resultados ocultos por não serem do meio gospel".

Gêneros, reputação de artista e checagens do iTunes ficam em cache no Postgres, com `@nestjs/throttler` na rota de busca.

## 5. Medley

- O medley **é uma `Musica`** com `formato = medley` e intérprete = cantora ou ministério. Repertório, escala e confirmação continuam iguais.
- **Sem limite de partes:** mínimo 2, nenhum máximo. Cada toque numa música adiciona mais uma parte.
- **A mesma música pode voltar** (ex.: retomar o refrão da 1ª no final). Quando repete, a parte já entra como "Só refrão".
- Cada parte tem **tom** e **trecho** (Completa, Só refrão, Refrão + ponte, Até o 1º refrão, Só a ponte, Final) e pode ser reordenada (↑ ↓).
- A tela mostra a **sequência de tons** (ex.: D → G → A → B → D) e sugere o título "A + B + C…" sem nomes repetidos, editável.
- Não existe medley dentro de medley, e uma música usada em medley não pode ser apagada.

## 6. Modelo de dados (migração única, aditiva)

- `Musica` + `formato` (`musica | medley`), `origem` (`manual | deezer | importacao`), `capaUrl?`, `externoId?` (único por origem), `isrc?`, `duracaoSeg?`. **Os campos atuais (`tom`, `tomFeminino`, `bpm`, `tipos`, `linkYoutube`, `linkSpotify`) continuam como espelho da versão principal**, então as telas e serviços que já os leem não mudam.
- **`MusicaVersao`**: `musicaId`, `nome`, `principal`, `tom`, `tomFeminino`, `bpm`, `duracaoSeg`, `tipos[]`, links, `linkCifra`, `referencias Json`, `observacoes`, `ordem`. A migração de dados cria a versão "Original" de cada música existente.
- **`MedleyParte`**: `medleyId → Musica`, `musicaId → Musica` (Restrict), `versaoId?`, `ordem`, `tom?`, `trecho?`. A chave única é **`(medleyId, ordem)`**, e não `(medleyId, musicaId)`, para permitir repetir uma música. No DTO: `@ArrayMinSize(2)` **sem** `@ArrayMaxSize`.
- `RepertorioMusica` + `versaoId?` (SetNull). Prioridade do tom: `tomOverride` > versão > música. Como `RepertoriosService.update()` recria `RepertorioMusica`, o DTO precisa trazer `versaoId` por música.
- `ArtistaCatalogo` (status `automatico | confiavel | bloqueado`) e `CatalogoCache`.

Migração gerada com `prisma migrate diff` e aplicada com `migrate deploy` (**nunca `db push` em prod**).

## 7. API

- `GET /musicas/catalogo/buscar?q=` → `{ biblioteca[], externas[], ocultas }`
- `GET /musicas/catalogo/sugestoes` → ranking gospel (`chart/186`, cache de 6 h) sem o que já está na biblioteca nem os bloqueados
- `GET /musicas/catalogo/faixa/:id` → dados para pré-preencher
- `POST/PUT /musicas` com `versoes[]`, `partes[]` (2 ou mais, sem máximo), `origem`, `externoId`, `capaUrl`. `externoId` repetido → 409 com o id existente
- `GET /musicas/importar/modelo`, `POST /musicas/importar?simular=true|false` (uma linha por versão; coluna `partes` com quantos títulos quiser separados por `;`)
- `GET/PUT /musicas/catalogo/artistas` (só ADM)

## 8. Telas (ver o protótipo)

1. **Músicas**: capas, abas *Músicas · Medleys · Artistas*, botão "+".
2. **Adicionar música**: busca gospel, sugestões, atalhos para medley, cadastro manual e importação.
3. **Resultados**: biblioteca primeiro, depois o catálogo gospel e a contagem de ocultos.
4. **Revisar e salvar**: mesmo formulário para Deezer, manual e medley, com cards de versões.
5. **Criar medley**: partes ilimitadas, repetição, reordenação, tom e trecho por parte.
6. **Importar planilha**: simulação antes de gravar.
7. **Curadoria (ADM)**: confiar ou bloquear artistas.
8. **Repertório e nova escala**: chips para escolher a versão; o medley mostra a sequência de tons.

## 9. Riscos e cuidados

- Termos do Deezer: exibir "Dados: Deezer" e link para a faixa; não armazenar áudio.
- Capas são URLs externas.
- Álbum secular marcado errado como gospel → o ADM bloqueia o artista, e o bloqueio vale para todas as igrejas.
- `ultimoUso`, privacidade do `motivoRecusa` e o update incremental das escalações não são afetados.
