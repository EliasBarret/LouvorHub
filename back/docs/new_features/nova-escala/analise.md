# Nova escala — análise e protótipo

**Módulo:** Repertórios e escalas  
**Data:** 30/11/2026 (implementado em 01/12/2026)  
**Status:** implementado — Fases 1.1, 1.2, 1.3, 2.1 e 2.2 (ver a [seção 11](#11-implementação))  
**Protótipo navegável:** [prototipo.html](./prototipo.html)  
**Relacionado:** [RF — Disponibilidade semanal dos músicos](../disponibilidade-musicos.md) (substituído por esta proposta)

> **Como usar o protótipo:** abra `prototipo.html` no navegador (só as fontes e os ícones vêm da internet). O painel da esquerda pula para cada tela; o da direita explica as decisões e, na revisão, mostra o payload que seria enviado à API. Os dados são fictícios e ficam só no navegador. O botão **Reiniciar** volta ao início.

---

## 1. Resumo

Os usuários reclamam da burocracia para montar repertório e escala. O maior custo não é a quantidade de campos, e sim **escalar pessoa por pessoa, música por música**: numa escala comum isso passa de 40 inclusões individuais.

Proposta em duas fases:

| Fase | O que entrega | Problema que resolve |
|---|---|---|
| **1 — Assistente passo a passo** | Detalhes → Músicas → Equipe → Revisão; "mesma equipe em todas as músicas" ou "equipe por música"; paleta de cores; copiar escala anterior; **confirmação de presença** | O custo de criar a escala e a falta de saber se o músico pode ir |
| **2 — Geração automática** | Sugere músicas e equipe a partir do histórico; o ministro revisa e troca o que quiser antes de enviar | Tempo gasto escolhendo músicas e equilibrando a equipe |

A Fase 2 reaproveita o assistente da Fase 1: a sugestão automática é só um rascunho pré-preenchido.

---

## 2. Diagnóstico do fluxo atual

### 2.1 Como funciona hoje

A tela [cadastro-repertorio](../../../../front/src/app/pages/cadastro-repertorio/cadastro-repertorio.component.ts) é um formulário único:

1. **Dados do culto:** igreja, tipo de culto, data, nome (obrigatório), início e término.
2. **Blocos:** é preciso criar as seções (Abertura, Adorações…) antes de adicionar músicas.
3. **Músicas:** busca por texto dentro de cada bloco.
4. **Escalação:** em **cada música**, abrir o painel de escalação, digitar o nome de cada cantor ou músico e clicar no resultado. O instrumento vem do primeiro instrumento do perfil.
5. **Salvar:** o repertório vai para aprovação do pastor e todos os escalados recebem "Você foi escalado".

### 2.2 Esforço estimado (6 músicas, 6 pessoas tocando todas)

| Etapa | Hoje | Proposta (mesma equipe) |
|---|---|---|
| Dados do culto | ~5 (selects, data, nome) | 1–2 (culto; a data já vem sugerida) |
| Blocos | ~4 (criar as seções) | 0 (momento sugerido por música) |
| Músicas | ~12 (buscar + clicar) | ~8 (abrir a lista e tocar nas sugestões) |
| Equipe | ~78 (6 músicas × abrir painel + 6 × buscar/clicar) | 6 (um toque por pessoa) |
| Navegar e salvar | 1 | 4 |
| **Total** | **~100** | **~20** (~15 copiando a escala anterior) |

Contagem de interações (toques e digitações) estimada a partir do código atual. Serve para comparar ordens de grandeza, não é uma medição.

### 2.3 Pontos do código que afetam a proposta

| # | Achado | Onde | Impacto |
|---|---|---|---|
| 1 | Editar um repertório **apaga e recria todas as escalações**. Cada edição zera os "conheço / não conheço" e todos os escalados recebem "repertório alterado", mesmo quem não foi afetado pela mudança. | [repertorios.service.ts](../../../src/repertorios/repertorios.service.ts), `update` (linha 149) | Com a confirmação de presença, cada edição apagaria as respostas. **O update precisa ficar incremental já na Fase 1.** |
| 2 | `Musica.ultimoUso` existe no schema, mas o backend **nunca o atualiza** (só veio preenchido na carga inicial de músicas). | [schema.prisma](../../../prisma/schema.prisma), linha 129 | "Tocada há X semanas" e a Fase 2 precisam calcular o uso a partir de `repertorios_musicas` + `data_culto`. |
| 3 | Só existe confirmação **por música** (`ConfirmacaoMusica`: conhece / não conhece / pendente). Não existe "vou / não vou". | schema.prisma, linha 261 | A presença precisa de campos novos. |
| 4 | Alguém só fica escalado se estiver ligado a uma música (`MusicaEscalada`), exceto os sonoplastas, incluídos automaticamente. | `criarEscalacoes` e `incluirSonoplastas` em repertorios.service.ts | "Mesma equipe" é expandida para todas as músicas no front; o contrato da API não muda. |
| 5 | Pessoas são buscadas por digitação, uma por vez; o instrumento é sempre o primeiro do perfil. | cadastro-repertorio.component.ts, linhas 377–392 | Substituído por uma lista agrupada por instrumento. |

---

## 3. O que aproveitar do app de referência

| Recurso visto | Decisão | Motivo |
|---|---|---|
| Etapas com contadores (Detalhes, Participantes, Músicas, Roteiro) | **Sim**, como etapas navegáveis | Guia quem cria do zero e permite pular etapas ao editar |
| Paleta de cores (vestimentas + cores) | **Sim** (1.1) | Pedido explícito |
| Pedir confirmação | **Sim**, como confirmação de presença por escala (1.2) | Hoje não sabemos se o músico pode ir |
| Publicar escala | **Não** | Publicar é a aprovação do pastor, que já existe |
| Roteiro | **Não** | Não usamos |
| Repetir (recorrência) | **Não agora** | Cada escala tem músicas próprias; o equivalente útil é "Gerar o mês" (2.2) |
| Gerar escala automática e revisar antes de salvar | **Sim** (2.1) | Pedido explícito |
| Período de análise e "salvar como padrão" | **Sim** (2.1) | Idem |
| Histórico de alterações, Google Agenda | Fora do escopo | Anotados para o futuro |

---

## 4. Fase 1.1 — Assistente "Nova escala"

### 4.1 Fluxo

```mermaid
flowchart LR
  A[Repertórios] --> B{Nova escala}
  B -->|Do zero| D[1. Detalhes]
  B -->|Copiar anterior| D
  B -.->|Gerar automaticamente · Fase 2| G[Parâmetros]
  G -.-> R
  D --> M[2. Músicas] --> E[3. Equipe] --> R[4. Revisão]
  R -->|Enviar para aprovação| P[Pastor aprova]
  R --> N[Escalados recebem o pedido de presença]
```

- As etapas também funcionam como abas: depois de escolher culto e data, dá para pular para qualquer uma.
- O rascunho fica salvo no aparelho (localStorage); fechar o app não perde o trabalho.
- **Editar** abre o mesmo assistente, já preenchido.

### 4.2 Como começar

| Opção | Comportamento |
|---|---|
| Começar do zero | Assistente vazio |
| Copiar uma escala anterior | Lista as últimas escalas e o ministro marca o que copiar: equipe ✓, paleta ✓, culto/horários/observações ✓, músicas ☐. A data vem com a próxima ocorrência do culto. Usa o `GET /api/repertorios/:id` existente. |
| Gerar automaticamente | Fase 2 (oculto ou com selo "em breve" até lá) |

### 4.3 Etapa 1 — Detalhes

| Campo | Obrigatório | Comportamento |
|---|---|---|
| Igreja | Sim | Oculto quando o usuário tem só uma |
| Culto | Sim | Chips com os tipos de culto; preenche nome, início e término |
| Data | Sim | Chips com as próximas 3 ocorrências do culto + "Outra data". Escolher o culto já seleciona a próxima |
| Início e término | Não | Vêm do tipo de culto, editáveis |
| Paleta de cores | Não | Vestimentas (descrição) com uma ou mais cores; atalhos para a paleta da última escala e paletas recorrentes |
| Observações | Não | Campo `aviso` atual (até 500 caracteres) |
| Pedir confirmação de presença | — | Ligado por padrão |
| Nome e local | Não | Em "Mais opções"; o nome padrão é o do culto |

Avisa quando já existe escala do mesmo culto na mesma data.

### 4.4 Etapa 2 — Músicas

- Lista única, na ordem do culto. Não é preciso criar blocos antes.
- Cada música recebe um **momento** sugerido por `Musica.tipos`: `Abertura` → Abertura, `Adoracao` → Adorações, `Ofertorio` → Ofertório, `Solo` → Solo, `Apelo` → Apelo, `DistribuicaoElementos` → Distribuição dos Elementos. Sem tipo, herda o momento da música anterior. Os nomes são os de `BLOCOS_PREDEFINIDOS`.
- **Blocos implícitos:** músicas seguidas com o mesmo momento viram um `BlocoRepertorio`. O que é gravado continua igual a hoje.
- Seleção numa folha com as abas **Sugestões** (não tocadas há mais tempo), **Recentes** (últimas 4 semanas, com alerta de repetição) e **Todas**, além da busca.
- **Música fora da biblioteca:** "Nova música" (ou "Cadastrar na biblioteca", quando a busca não acha nada) leva a `/musicas/adicionar` já buscando o termo digitado. Lá valem todas as formas de cadastro: catálogo Deezer, cadastro manual, medley e planilha. A escala fica guardada na sessão da aba (`EscalaEmAndamentoService`, válida por 3 h e por usuário), inclusive as alterações ainda não enviadas de uma escala existente.
  - Cada música ou medley salvo entra na escala. Se já estava na biblioteca, "Usar na escala" aproveita a existente. Depois de salvar, a pessoa escolhe entre "Adicionar outra" e "Voltar à escala". As músicas importadas por planilha não entram sozinhas.
  - "Voltar à escala" (aviso no topo do hub, seta de voltar e fim de cada fluxo) reabre o assistente na etapa Músicas, com as músicas novas no fim da lista. O "Fechar" continua indo para onde ia antes (ex.: "Gerar o mês").
- Por música: momento, tom do culto (`tomOverride`), reordenar e remover.
- A descrição do bloco (ex.: "Solo — Larissa") deixa de ser necessária, porque a equipe da música já mostra quem canta. A API continua aceitando o campo.

### 4.5 Etapa 3 — Equipe

Interruptor **"Mesma equipe em todas as músicas"**, ligado por padrão:

- **Ligado:** lista de membros agrupada por instrumento (Vocal, Violão, Teclado…). Um toque escala a pessoa naquele instrumento; quem toca mais de um instrumento aparece em cada grupo, e tocar em outro grupo troca o instrumento.
- **Desligado (por música):** a equipe atual é copiada para cada música e o ministro edita só as exceções. Atalhos "copiar da anterior" e "aplicar às próximas"; selos "= anterior" e "muda".
- Avisos, sem bloquear: **indisponível na data** (1.3) pede confirmação; **já escalado em outro culto no mesmo dia** mostra alerta.
- Sonoplastas continuam automáticos (apenas informativo).
- Ao editar, o modo é deduzido: se todas as músicas têm a mesma equipe, abre como "mesma equipe". Não precisa de coluna nova.
- Vocal continua gravado como instrumento `Cantor`.

### 4.6 Etapa 4 — Revisão

Resumo (culto, data, paleta, observações, músicas por bloco, equipe por função, sonoplastia) e um **checklist automático**:

| Verificação | Nível |
|---|---|
| Nenhuma música | Impede o envio |
| Pessoa indisponível na data | Grave: pede confirmação para enviar |
| Música sem ninguém (modo por música) | Grave: pede confirmação para enviar |
| Pessoa em outro culto no mesmo dia | Aviso |
| Música tocada nas últimas 2 semanas | Aviso |
| Escala duplicada (mesmo culto e data) | Aviso |
| Data no passado | Aviso |

Botão final: **Enviar para aprovação** (status `aguardando_aprovacao`, avisa pastores e ADMs como hoje).

### 4.7 Mudanças técnicas da Fase 1.1

**Backend**

- `Repertorio.paletaCores Json?` (`paleta_cores`): `[{ descricao: string, cores: string[] }]`, validado no DTO (cores `#RRGGBB`, limite de itens).
- `Repertorio.pedirConfirmacao Boolean @default(true)` (`pedir_confirmacao`). Entra na 1.1 para o assistente já gravar a escolha; o efeito vem na 1.2. Na migration, as linhas existentes recebem `false` (sem pedido retroativo).
- `TipoCulto.diasSemana Int[] @default([])` (`dias_semana`), opcional, para sugerir datas; a tela de gestão de cultos ganha o campo.
- **`PUT /api/repertorios/:id` incremental.** Comparar o estado atual com o novo por `(usuarioId, musicaId, instrumento)`:
  - manter o que não mudou (`EscalacaoMusico`, `MusicaEscalada`, `ConfirmacaoMusica`);
  - criar só o que é novo (confirmação `pendente`) e remover o que saiu;
  - notificar só quem entrou, quem saiu e quem teve músicas alteradas; mudança de data ou horário avisa todos;
  - o status continua voltando para `aguardando_aprovacao`.
- Uso das músicas: a busca passa a devolver `ultimaVez` e `vezesNoPeriodo`, calculados de `repertorios_musicas` + `repertorios.data_culto` (ou gravar `ultimoUso` na aprovação).
- Migrations conforme o processo do [README do back](../../../README.md) (`prisma migrate diff` + `prisma migrate deploy`).

**Frontend**

- Nova página `pages/nova-escala/` com um componente por etapa (`etapa-detalhes`, `etapa-musicas`, `etapa-equipe`, `etapa-revisao`) e folhas (`seletor-musicas`, `seletor-membros`, `paleta-cores`).
- Estado num store com signals, com o rascunho serializável. Uma função `paraCreateRepertorioDto()` faz a conversão (momentos → blocos; equipe → `cantores`/`musicos` por música). O protótipo faz exatamente isso e mostra o resultado no painel "Payload" da revisão.
- As rotas `repertorios/novo` e `repertorios/:id/editar` passam a abrir o assistente. Sugestão: manter a tela atual numa rota alternativa por uma versão, como plano B.
- O detalhe do repertório e a [imagem de compartilhamento](../../../../front/src/app/utils/escala-compartilhar-canvas.ts) passam a mostrar a paleta.

---

## 5. Confirmação de presença (1.2) e indisponibilidades (1.3)

### 5.1 Alternativas

| Critério | A. Disponibilidade semanal ([doc existente](../disponibilidade-musicos.md)) | B. Confirmação por escala | C. B + indisponibilidades por data (**recomendada**) |
|---|---|---|---|
| Esforço do músico | Declarar toda semana | 1 toque quando é escalado | 1 toque quando é escalado + informar exceções (férias, viagens) |
| Ministro sabe antes de escalar? | Só de quem declarou | Não | Sim, para as exceções informadas |
| Risco de "não informado" dominar | Alto (a RN-02 esconde quem não declarou) | — | Baixo: o padrão é disponível |
| Complexidade | Média-alta (semanas, 2 jobs semanais, tela nova) | Baixa | Média |
| Alimenta a Fase 2 | Sim | Sim (histórico de recusas) | Sim (os dois) |

**Recomendação: C, em dois incrementos.** A confirmação por escala atende o pedido ("saber se o músico de fato tem disponibilidade") com o menor esforço para o músico. As indisponibilidades cobrem o que ela não cobre: saber **antes** de escalar. Da proposta semanal, aproveitamos o aviso sem bloqueio ao escalar alguém indisponível (RF-06) e o histórico (RF-07); a declaração semanal obrigatória e os lembretes semanais (RF-01 e RF-04) deixam de ser necessários.

### 5.2 Fase 1.2 — Confirmação de presença por escala

**Músico** (tela da escala e card em "Minhas escalações"):

- Cartão no topo, "Você pode participar?", com **Vou participar** e **Não poderei**.
- Ao recusar, motivo opcional: chips (Viagem, Trabalho, Saúde, Compromisso familiar, Outro) e texto.
- Pode mudar a resposta até o início do culto.
- O "conheço / não conheço" continua por música; se recusou, as músicas ficam ocultas.

**Ministro e pastor:**

- O painel de confirmações ganha a presença: confirmados, pendentes e quem não pode (com o motivo).
- **Substituir** sugere quem toca o mesmo instrumento, disponíveis primeiro e com menos escalas no período. Troca a pessoa em todas as músicas dela e envia o pedido para quem entrou.
- **Lembrar** reenvia o pedido para quem não respondeu.
- A tela de aprovação mostra o resumo ("5 de 6 confirmaram").

**Regras propostas:**

| Situação | Comportamento |
|---|---|
| Quando pedir | Ao enviar a escala (antes da aprovação), como a notificação de escalação já faz hoje |
| Sonoplastas | Não recebem o pedido (são escalados automaticamente) — a validar |
| `pedirConfirmacao = false` | A presença não aparece nem é cobrada |
| Data ou horário alterados | A presença de todos volta para `pendente` |
| Recusa | Avisa o criador da escala e os pastores/ADMs da igreja (o mesmo grupo de `musico_confirmou`) |
| Lembrete | O job diário das 08h ([notificacoes.scheduler.ts](../../../src/notificacoes/notificacoes.scheduler.ts)) passa a cobrar presença pendente de cultos nos próximos 3 dias, com um aviso por escala |

**Modelo de dados:**

```prisma
enum StatusPresenca {
  pendente
  confirmado
  recusado
}

model EscalacaoMusico {
  // campos atuais…
  statusPresenca StatusPresenca @default(pendente) @map("status_presenca")
  motivoRecusa   String?        @map("motivo_recusa")
  respondidoEm   DateTime?      @map("respondido_em")
}

enum TipoNotificacao {
  // valores atuais…
  presenca_recusada
  lembrete_presenca
}
```

Na migration, as escalações existentes entram como `confirmado`, para não gerar cobranças retroativas.

**Endpoints:**

| Método | Rota | Quem | Descrição |
|---|---|---|---|
| `PATCH` | `/api/escalacoes/:repertorioId/presenca` | O próprio escalado | `{ status: 'confirmado' \| 'recusado', motivo? }` |
| `POST` | `/api/escalacoes/:repertorioId/substituir` | ADM, Pastor, Ministro | `{ deUsuarioId, paraUsuarioId }`: troca em todas as músicas e avisa |
| `POST` | `/api/escalacoes/:repertorioId/lembrar/:usuarioId` | ADM, Pastor, Ministro | Reenvia o pedido |
| `GET` | `/api/confirmacoes/repertorio/:id` | Já existe | Passa a incluir presença e motivo |

As notificações novas passam por `NotificacoesService.criar()`, que já dispara o Web Push.

### 5.3 Fase 1.3 — Indisponibilidades por data

- No perfil, "Minhas indisponibilidades": períodos (de/até) com motivo opcional. Fora deles, a pessoa está disponível.
- Na etapa Equipe, quem está indisponível na data aparece marcado; escalar pede confirmação, sem bloquear.
- Também marca quem já está escalado em outro culto no mesmo dia (dado que já existe).
- O motivo só aparece para ministro, pastor e ADM.

```prisma
model IndisponibilidadeMusico {
  id         Int      @id @default(autoincrement())
  usuario    Usuario  @relation(fields: [usuarioId], references: [id], onDelete: Cascade)
  usuarioId  Int      @map("usuario_id")
  dataInicio DateTime @map("data_inicio") @db.Date
  dataFim    DateTime @map("data_fim") @db.Date
  motivo     String?
  criadoEm   DateTime @default(now()) @map("criado_em")

  @@index([usuarioId, dataInicio])
  @@map("indisponibilidades_musicos")
}
```

A indisponibilidade é do usuário e vale para todas as igrejas dele (quem viaja não toca em nenhuma), diferente da proposta semanal, que era por igreja.

Endpoints: CRUD em `/api/indisponibilidades` (o próprio usuário) e `GET /api/igrejas/:id/disponibilidade?data=AAAA-MM-DD`, que devolve os membros como `disponivel`, `indisponivel` ou `escalado_no_dia`.

---

## 6. Fase 2 — Geração automática

### 6.1 Parâmetros

| Parâmetro | Opções | Padrão |
|---|---|---|
| Culto, data e horário | Do tipo de culto | Próxima ocorrência |
| Equipe: estratégia | **Equilibrada** (quem tocou menos no período), **Rodízio** (quem está há mais tempo sem tocar), **Manter base** (última equipe do culto, trocando só indisponíveis) | Equilibrada |
| Equipe: vagas por função | Vocal, Violão, Teclado… | Composição da última escala do culto |
| Músicas: estratégia | **Rodízio** (evita repetição), **Mais tocadas**, **Equilíbrio** | Rodízio |
| Músicas por momento | Abertura, Adorações, Ofertório, Solo, Apelo | Estrutura da última escala do culto |
| Não repetir as tocadas nas últimas | N semanas | 3 |
| Período de análise | 1, 3, 6 ou 12 meses | 3 meses |
| Salvar como padrão | Por igreja e tipo de culto | Desligado |

### 6.2 Algoritmo

Pontuação simples, determinística e explicável, calculada no backend, sem IA externa e sem enviar dados para fora do servidor.

**Músicas**, para cada momento:

1. Candidatas: `tipos` compatível com o momento, excluindo as tocadas nas últimas N semanas e as nunca tocadas (a equipe ainda não conhece).
2. Nota conforme a estratégia (semanas desde o último uso, vezes no período ou uma mistura) mais um bônus pela fração da equipe que já marcou "conheço".
3. Ficam as N de maior nota.

**Equipe**, para cada vaga:

1. Candidatos: quem toca o instrumento, excluindo indisponíveis na data, quem já está em outro culto no dia e quem já ocupou outra vaga.
2. Nota conforme a estratégia (distância para a média de escalas no período, semanas desde a última escala, presença na equipe base) com penalidade por recusas recentes (dado da 1.2).
3. Ficam os de maior nota.

Cada escolha guarda os **motivos** ("Não tocada há 9 semanas · 85% da equipe conhece", "2 escalas em 3 meses — média 5,3", "Única opção disponível para teclado") e as **alternativas** seguintes, usadas no botão "Trocar". "Gerar outra sugestão" penaliza o que veio na sugestão anterior. O protótipo implementa essa lógica com dados fictícios.

### 6.3 Saída e revisão

- `POST /api/escalas/sugestao` recebe os parâmetros e devolve `{ rascunho, motivos, alternativas, avisos }`. **Nada é gravado.**
- O front abre o assistente da Fase 1 na etapa Revisão, com o aviso "Escala gerada automaticamente. Revise antes de enviar". Tudo pode ser editado e só "Enviar para aprovação" grava.
- "Salvar como padrão" grava os parâmetros em `preferencias_geracao` (`igreja_id`, `tipo_culto_id`, `config` em JSON).

### 6.4 Pré-requisitos

- Histórico de uso das músicas (1.1), de presença e recusas (1.2) e de indisponibilidades (1.3).
- Com pouco histórico (ex.: menos de 4 escalas do culto), a geração avisa e sugere "Copiar escala anterior".
- Os instrumentos dos membros (`Usuario.instrumentos`) precisam estar preenchidos; vale um saneamento antes.

### 6.5 Fase 2.2 — Gerar o mês

É o equivalente útil da "recorrência" do app de referência: gera as escalas de todas as ocorrências do mês (usando `TipoCulto.diasSemana`), em sequência, considerando as já geradas no equilíbrio da equipe. O ministro revisa a lista e envia todas para aprovação.

---

## 7. Plano de entregas

| Incremento | Escopo | Backend | Frontend | Tamanho | Depende de |
|---|---|---|---|---|---|
| **1.1** Assistente | 4 etapas, mesma equipe ou por música, paleta, copiar escala, rascunho local, checklist | Colunas `paleta_cores`, `pedir_confirmacao` e `dias_semana`; **update incremental**; uso das músicas | Página nova, store e folhas | G | — |
| **1.2** Presença | Pedido de presença, recusa com motivo, painel, substituir, lembrar | Campos em `escalacoes_musicos`, 3 endpoints, 2 tipos de notificação, scheduler | Cartão do músico, painel do ministro, resumo na aprovação | M | 1.1 (update incremental) |
| **1.3** Indisponibilidades | Períodos no perfil e avisos na equipe | Tabela nova, CRUD, disponibilidade por data | Tela no perfil e badges no seletor | P | — |
| **2.1** Gerar escala | Parâmetros, sugestão explicável, trocar, gerar outra | `POST /api/escalas/sugestao` e preferências | Tela de parâmetros e modo "gerada" no assistente | G | 1.1, 1.2, 1.3 |
| **2.2** Gerar o mês | Geração em lote | Geração em sequência | Lista de revisão | M | 2.1 |

Tamanhos relativos (P/M/G). A 1.1 resolve a reclamação atual e não depende das outras; a 1.3 é independente e pode andar em paralelo.

---

## 8. Riscos

| Risco | Mitigação |
|---|---|
| Update incremental mais complexo que o atual "apaga e recria" | Testes unitários do cálculo de diferenças: entrou, saiu, mudou instrumento, mudou música, mudou data |
| Mudança de hábito dos ministros | Manter a tela atual numa rota alternativa por uma versão |
| Excesso de notificações | Lembrete agrupado por escala; nas edições, avisar só quem foi afetado |
| Equipe por música com muitas músicas | Atalhos copiar/aplicar e selo de mudança; o padrão continua "mesma equipe" |
| Geração automática com pouco histórico | Aviso e sugestão de copiar a escala anterior; motivos sempre visíveis |
| Sensação de injustiça na geração | Motivos explícitos, estratégia configurável e troca manual |

---

## 9. Decisões

As perguntas em aberto foram resolvidas com as recomendações desta análise, aprovadas pela liderança e pelos usuários:

1. **Presença:** por escala + indisponibilidades por data (recomendação C), no lugar da disponibilidade semanal do RF anterior.
2. **Quando pedir a presença:** ao enviar a escala para aprovação (antes do pastor aprovar), desde que `pedirConfirmacao` esteja ligado (padrão nas escalas novas; as antigas ficam desligadas).
3. **Sonoplastas** não confirmam: são escalados automaticamente, só acompanham e nunca aparecem na equipe nem na presença.
4. **Prazo de resposta:** além do lembrete diário (08h, cultos de hoje até 3 dias), quem montou a escala é avisado quando faltarem 2 dias ou menos e ainda houver pendentes. O ministro também pode lembrar manualmente (no máximo uma vez por hora).
5. **Momentos:** lista fixa (a mesma dos blocos do formulário clássico).
6. **Paleta:** cores livres, com atalhos para as mais comuns.

---

## 10. Critérios de aceite — Fase 1.1

Todos atendidos e conferidos por testes automatizados, pelo teste ponta a ponta contra um banco local e no navegador.

- [x] Escolher culto e data em até 2 toques (a data é sugerida pelo culto).
- [x] Adicionar músicas sem criar blocos; os blocos são gravados conforme os momentos.
- [x] Escalar a mesma equipe em todas as músicas com um toque por pessoa.
- [x] Mudar para "equipe por música", editar uma música e aplicar às seguintes.
- [x] Copiar uma escala anterior escolhendo o que copiar.
- [x] Cadastrar a paleta de cores e vê-la no detalhe da escala e na imagem compartilhada.
- [x] Ver o checklist da revisão e enviar para aprovação.
- [x] Editar uma escala mantém as confirmações de quem não mudou e só avisa quem foi afetado.
- [x] Fechar o app no meio e retomar o rascunho.

---

## 11. Implementação

**Situação em 01/12/2026:** tudo está no código, sem publicação em produção. As migrações precisam ser aplicadas antes do deploy (11.4). Os endpoints, modelos e a estrutura do código estão no [README do back](../../../README.md); o do front descreve rotas e telas.

### 11.1 O que foi entregue

| Incremento | Backend | Frontend |
|---|---|---|
| **1.1** Assistente | Colunas `paleta_cores`, `pedir_confirmacao` e `dias_semana`; `PUT /repertorios/:id` incremental (compara equipe por pessoa e música); `GET /musicas/uso` | `pages/nova-escala` (4 etapas, folhas, store com rascunho local); formulário clássico mantido em `/repertorios/novo-classico` |
| **1.2** Presença | `status_presenca`, `motivo_recusa`, `respondido_em` em `escalacoes_musicos`; responder, substituir, lembrar; notificações `presenca_recusada` e `lembrete_presenca`; job diário das 08h | Cartão "Você pode participar?" no detalhe, painel do ministro com lembrar/substituir, resumo na aprovação e selos no início |
| **1.3** Indisponibilidades | Tabela `indisponibilidades_musicos`, CRUD, `GET /igrejas/:id/disponibilidade` | "Minhas indisponibilidades" no perfil e avisos na equipe do assistente; dias da semana em Tipos de Culto |
| **2.1** Gerar escala | `/api/escalas` (parâmetros, sugestão, preferências), pontuação determinística com motivos e alternativas | "Gerar automaticamente" no "Como começar", motivos, "Trocar", "Gerar outra sugestão", "Ajustar parâmetros" e "Critérios" |
| **2.2** Gerar o mês | `POST /api/escalas/sugestao-mes` (em sequência, pulando datas passadas e já preenchidas) | `/repertorios/gerar-mes`: lista com marcação, "Revisar" no assistente e envio de todas de uma vez |

### 11.2 Diferenças em relação à proposta e ao protótipo

- A escala gerada para uma data abre na Revisão do mesmo assistente; "Gerar outra sugestão" penaliza só as escolhas atuais.
- "Substituir" uma pessoa recusada **não** devolve a escala para a aprovação do pastor; editar a escala (qualquer outra mudança) continua devolvendo.
- O **motivo da recusa** só é visto por ADM, Pastor, Ministro e pela própria pessoa; as listagens de repertório nunca o trazem.
- Alterar só o local avisa todos sem zerar as presenças; mudar data ou horário avisa todos e zera.
- Em "Gerar o mês", a lista fica guardada na sessão do navegador: ao voltar do assistente (botão "Revisar") ela continua ali, e as datas enviadas por lá aparecem como "Enviada".
- No "Trocar", as pessoas alternativas já excluem indisponíveis e quem está escalado no dia (as músicas, as que já estão na escala).

### 11.3 Plano B e segurança do banco

O formulário clássico continua disponível (`/repertorios/novo-classico` e `/repertorios/:id/editar-classico`) pelo link "Prefere o formulário clássico?". A migração do banco **não** apaga nada: só acrescenta colunas e tabelas, e as escalas e escalações que já existem entram com `pedir_confirmacao = false` e `status_presenca = 'confirmado'`, então ninguém recebe cobrança retroativa.

### 11.4 Como publicar

1. Fazer um backup/snapshot do banco.
2. Em `back/`, aplicar as migrações `20261203_*` a `20261206_*` com `npx prisma migrate deploy`. **Nunca** usar `prisma db push` nem `migrate dev` no banco de produção (ver o README do back).
3. Publicar o back e o front (o app instalado mostra o aviso "Atualizar").
4. Cadastrar os **dias da semana** de cada culto em Tipos de Culto (sem eles não há sugestão de data nem "Gerar o mês") e pedir que os músicos confiram os instrumentos no perfil (a geração escala por instrumento).

### 11.5 Limitações conhecidas

- A recusa só pesa na geração enquanto a escalação recusada existir: ao substituir a pessoa, o histórico dessa recusa se perde.
- "Copiar escala anterior" e o aviso de escala duplicada olham a primeira página (50) de `GET /repertorios`; igrejas com muito mais escalas podem não ver as mais antigas.
- A presença só pode ser respondida até o início do culto (fuso de Brasília).
- As folhas de músicas trazem até 100 músicas por consulta; para o resto, use a busca.
- Músicas sem tipo só entram na geração como adoração; com poucas músicas elegíveis as regras são relaxadas e a tela avisa.
- Com menos de 4 escalas do culto no histórico a geração avisa que a sugestão pode ficar menos precisa.

### 11.6 Verificação

- Back: 20 suites e 151 testes (jest), incluindo o cálculo de diferenças da edição incremental, a geração e as presenças.
- Teste ponta a ponta contra um Postgres local (migrações antigas marcadas como aplicadas + `migrate deploy` das novas, sem diferença para o schema): criação, edição incremental, presença, substituição, lembretes, indisponibilidades, geração de uma data e do mês.
- Front: 204 testes (Karma) e build de produção sem novos avisos de orçamento; telas conferidas no navegador em celular e computador, nos temas claro e escuro.
