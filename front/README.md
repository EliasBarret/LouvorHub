# LouvorHub — Frontend

> **[English version below](#english-version)**

---

## 🇧🇷 Versão em Português

Frontend do sistema **LouvorHub** de gestão de louvor para igrejas, construído com **Angular 19** (componentes standalone).

---

## 🚀 Tecnologias

| Tecnologia | Versão | Descrição |
|------------|--------|-----------|
| **Angular** | 19.2 | Framework SPA com componentes standalone |
| **TypeScript** | ~5.7 | Linguagem principal |
| **RxJS** | ~7.8 | Programação reativa |
| **Angular Router** | — | Roteamento com lazy loading |
| **Reactive Forms** | — | Formulários reativos |
| **HttpClient** | — | Comunicação com a API |
| **SCSS** | — | Estilização |
| **Jasmine / Karma** | — | Testes unitários |

---

## ⚙️ Configuração

### 1. Instalar dependências

```bash
npm install
```

### 2. Configurar o ambiente

Edite o arquivo `src/environments/environment.ts`:

```ts
export const environment = {
  production: false,
  apiUrl: 'http://localhost:3000/api'
};
```

### 3. Iniciar o servidor de desenvolvimento

```bash
ng serve
```

Acesse em: `http://localhost:4200`

Para habilitar o login Google, configure `GOOGLE_CLIENT_ID` no backend e autorize a origem do frontend no Google Cloud Console; consulte a seção **Login com Google** no README do backend. Sem essa configuração, o login por e-mail permanece disponível.

### 4. Build para produção

```bash
ng build
```

Os artefatos são gerados na pasta `dist/`.

---

## 📁 Estrutura do Projeto

```
src/
├── app/
│   ├── app.routes.ts         # Definição de rotas
│   ├── app.config.ts         # Configuração global (interceptors, etc.)
│   ├── layout/
│   │   ├── main-layout/      # Layout principal com sidebar e topbar
│   │   ├── sidebar/          # Menu lateral com itens por perfil
│   │   └── topbar/           # Barra superior com badge de notificações
│   ├── pages/
│   │   ├── login/            # Login, cadastro e recuperação de senha
│   │   ├── verificar-email/  # Verificação de e-mail
│   │   ├── home/             # Dashboard com estatísticas
│   │   ├── repertorios/      # Listagem de repertórios
│   │   ├── nova-escala/      # Assistente "Nova escala" (4 etapas, folhas, store e geração automática)
│   │   ├── gerar-mes/        # Gerar as escalas de um mês de uma vez
│   │   ├── cadastro-repertorio/  # Formulário clássico de repertório (plano B)
│   │   ├── repertorio-detail/    # Visualizar repertório
│   │   ├── status-confirmacoes/  # Status de confirmações por músico
│   │   ├── aprovacoes/       # Fluxo de aprovação (Pastor/ADM)
│   │   ├── musicas/          # Catálogo de músicas (admin)
│   │   ├── cadastro-musica/  # Criar/editar música
│   │   ├── notificacoes/     # Central de notificações
│   │   ├── gestao-igrejas/   # Gestão de igrejas e membros
│   │   ├── gestao-cultos/    # Tipos de culto
│   │   ├── calendario/       # Visão de calendário
│   │   └── meu-perfil/       # Perfil do usuário
│   ├── services/             # Serviços de comunicação com a API
│   ├── guards/               # Guards de rota (auth, perfil)
│   ├── data/                 # Modelos e interfaces TypeScript
│   └── pipes/                # Pipes customizados (TomDisplay)
└── environments/
    ├── environment.ts
    └── environment.prod.ts
```

---

## 🗺️ Rotas da Aplicação

| Rota | Componente | Protegida | Perfil Necessário |
|------|------------|-----------|-------------------|
| `/login` | LoginComponent | ❌ | — |
| `/verificar-email` | VerificarEmailComponent | ❌ | — |
| `/instalar` | InstalarComponent | ❌ | — |
| `/inicio` | HomeComponent | ✅ | Qualquer |
| `/escalacoes` | HomeComponent (minhas escalações) | ✅ | Qualquer |
| `/repertorios` | RepertoriosComponent | ✅ | Qualquer |
| `/repertorios/novo` | NovaEscalaComponent (assistente) | ✅ | ADM / Pastor / Ministro |
| `/repertorios/novo-classico` | CadastroRepertorioComponent (formulário clássico) | ✅ | ADM / Pastor / Ministro |
| `/repertorios/gerar-mes` | GerarMesComponent | ✅ | ADM / Pastor / Ministro |
| `/repertorios/:id/editar` | NovaEscalaComponent (assistente) | ✅ | ADM / Pastor / Ministro |
| `/repertorios/:id/editar-classico` | CadastroRepertorioComponent (formulário clássico) | ✅ | ADM / Pastor / Ministro |
| `/repertorios/:id` | RepertorioDetailComponent | ✅ | Qualquer |
| `/repertorios/:id/confirmacoes` | StatusConfirmacoesComponent | ✅ | Qualquer |
| `/musicas` | MusicasComponent | ✅ | ADM / Pastor / Ministro |
| `/musicas/nova` | CadastroMusicaComponent | ✅ | ADM / Pastor / Ministro |
| `/musicas/:id/editar` | CadastroMusicaComponent | ✅ | ADM / Pastor / Ministro |
| `/notificacoes` | NotificacoesComponent | ✅ | Qualquer |
| `/aprovacoes` | AprovacoesComponent | ✅ | Qualquer |
| `/igrejas` | GestaoIgrejasComponent | ✅ | Qualquer |
| `/cultos` | GestaoCultosComponent | ✅ | Qualquer |
| `/calendario` | CalendarioComponent | ✅ | Qualquer |
| `/meu-perfil` | MeuPerfilComponent | ✅ | Qualquer |

---

## 🔐 Autenticação e Segurança

- Token JWT armazenado em `localStorage` (`louvorhub_token`)
- **authInterceptor**: injeta o token em todas as requisições e faz logout automático em respostas `401`
- **authGuard**: redireciona usuários não autenticados para `/login`
- **musicaAdminGuard**: restringe acesso ao catálogo de músicas para `ADM`, `Pastor` e `Ministro`
- **perfilGuard**: factory de guards genérico para controle por perfil

---

## 👥 Perfis e Acesso

Em celulares, a navegação inferior oferece atalhos para início, agenda, escalações e repertórios.
O quinto atalho é Músicas para ADM, Pastor e Ministro; para Músico e Cantor, é Meu perfil.
O menu lateral continua disponível para as demais opções.

| Perfil | Acesso |
|--------|--------|
| `ADM` | Administrador — acesso total |
| `Pastor` | Aprovação de repertórios |
| `Ministro` | Criação e edição de repertórios |
| `Musico` | Escalações e confirmações |
| `Cantor` | Escalações e confirmações |

---

## ✨ Funcionalidades por Página

### 🏠 Início (Dashboard)
- Cards de estatísticas pessoais (cultos, músicas confirmadas, repertórios)
- Lista de próximas escalações

### 📋 Repertórios
- Listagem com abas **Próximos** e **Passados**
- Busca por nome/tipo
- Para excluir, abra a escala, selecione **Excluir escala** ao lado de **Editar** e confirme. Disponível para administrador, pastor e ministro de louvor; as músicas continuam na biblioteca.
- Paginação
- Criação e edição pelo assistente **Nova escala** (`/repertorios/novo`), em 4 etapas:
  1. **Detalhes**: culto (a data é sugerida pelos dias cadastrados), horários, paleta de cores, observações e pedido de confirmação de presença
  2. **Músicas**: lista na ordem do culto; o momento (Abertura, Adorações, Ofertório, Solo, Apelo, Pós Ceia, Distribuição, EBD, Pré-culto, Encerramento) é sugerido pelo tipo da música e vira o bloco; tom por música
  3. **Equipe**: a mesma equipe em todas as músicas (um toque por pessoa) ou equipe por música; quem está indisponível ou já escalado no dia aparece sinalizado
  4. **Revisão**: checklist automático (indisponíveis, músicas sem equipe, músicas tocadas há pouco…) e envio para a aprovação do pastor
- Ao abrir, o assistente oferece **começar do zero**, **copiar uma escala anterior** (equipe, paleta, horários e, se quiser, músicas), **gerar automaticamente** e **gerar o mês inteiro**
- O rascunho fica salvo no aparelho; editar uma escala só avisa quem foi afetado e mantém as respostas de quem não mudou
- Música que não está na biblioteca: **Nova música** abre "Adicionar música" (catálogo gospel, cadastro manual, medley ou planilha) já com o termo buscado; ao terminar, **Voltar à escala** retoma o assistente de onde parou, com as músicas salvas incluídas no fim da lista
- Formulário clássico mantido como plano B em `/repertorios/novo-classico` e `/repertorios/:id/editar-classico` (link "Prefere o formulário clássico?")
- **Geração automática**: sugere músicas e equipe pelo histórico (estratégias de rodízio, equilíbrio ou manter a base), mostra o motivo de cada escolha, permite "Trocar" por alternativas e "Gerar outra sugestão". Nada é gravado até o envio
- **Gerar o mês** (`/repertorios/gerar-mes`): sugere as escalas de todas as datas de um culto no mês, em sequência (cada data considera as anteriores); marque as que quer enviar ou use "Revisar" para ajustar uma data no assistente
- Fluxo de aprovação: rascunho → envio → aprovação/reprovação (o pastor continua publicando)
- Visualização detalhada com indicadores de risco de confirmação, paleta de cores e **presença**: cada escalado confirma ou recusa (com motivo); o ministro acompanha, lembra pendentes e substitui quem recusou

### 🎵 Músicas (Admin)
- Catálogo agrupado por letra
- Busca full-text (título, artista, tom)
- Visualização do histórico de uso da música
- Cadastro com: tom masculino e feminino, BPM, tipos, tags, links (YouTube / Spotify), observações

### ✅ Confirmações
- Visão por músico com status: `conhece`, `nao_conhece`, `pendente`
- Indicadores de risco: `ok` / `atencao` / `critico`

### 🔔 Notificações
- Polling a cada 30 segundos
- Badge de não lidas na topbar
- Marcar individualmente ou todas como lidas
- Tipos: escalação, lembrete de culto, alteração/aprovação/reprovação de repertório, confirmação pendente

### ⛪ Gestão de Igrejas
- CRUD completo de igrejas
- Gerenciamento de membros com atribuição de perfil

### 📅 Tipos de Culto
- Cadastro de tipos de culto com horário de início e fim e **dias da semana** em que acontecem (sugerem a data na nova escala e alimentam o "Gerar o mês")

### 🗓️ Calendário
- Visão mensal dos cultos agendados

### 👤 Meu Perfil
- Edição de nome, função, ministério, avatar
- Seleção de até 11 instrumentos
- **"Não poderei tocar"**: períodos de indisponibilidade (viagem, férias…) que valem para todas as igrejas; quem monta as escalas vê o aviso (e o motivo) ao escalar
- Alteração de senha
- Visualização de estatísticas pessoais

---

## 🛠️ Serviços

| Serviço | Responsabilidade |
|---------|-----------------|
| `AuthService` | Login, cadastro, logout, redefinição e alteração de senha |
| `RepertorioService` | CRUD de repertórios e fluxo de aprovação |
| `MusicaService` | CRUD de músicas, busca, tags, tons, instrumentos, histórico |
| `EscalacaoService` | Escalações, confirmações de músicas e **presença** (responder, substituir, lembrar) |
| `NotificacaoService` | Listagem, contagem e marcação de notificações |
| `UsuarioService` | Perfil, estatísticas e listagem de usuários |
| `IgrejaService` | CRUD de igrejas e membros |
| `DashboardService` | Estatísticas e escalações do dashboard |
| `TiposCultoService` | CRUD de tipos de culto (com dias da semana) |
| `IndisponibilidadeService` | Períodos de indisponibilidade do usuário e disponibilidade dos membros numa data |
| `EscalaGeracaoService` | Geração automática: parâmetros, sugestão de uma data, sugestão do mês e padrões salvos |
| `MockApiService` | Facade agregador de serviços para componentes |
| `ThemeService` | Gerenciamento de tema |
| `PwaInstallService` | Detecção de plataforma/modo app e diálogo de instalação (`beforeinstallprompt`) |
| `PwaUpdateService` | Detecção de novas versões publicadas (aviso "Atualizar") |
| `PushNotificationService` | Ativação/desativação de notificações push e navegação ao tocar na notificação |

---

## 📱 App instalável (PWA)

O sistema pode ser instalado no celular (Android e iOS) e no computador direto pelo site, sem lojas e sem custo. O link para divulgar é **`/instalar`** (ex.: `https://louvor-hub.vercel.app/instalar`).

- **Android / Chrome / Edge:** botão **Instalar app** (o Chrome instala um WebAPK, que aparece junto com os apps do celular).
- **iPhone / iPad:** Safari → **Compartilhar** → **Adicionar à Tela de Início**. O app instalado não compartilha login com o Safari.
- **Atualizações:** cada deploy na Vercel gera uma nova versão; o app exibe o aviso **Nova versão disponível → Atualizar**.
- **Offline:** o app abre sem internet (shell em cache), mas os dados continuam vindo da API.
- **Notificações push:** ativadas em **Meu Perfil → Notificações no celular** ou pelo convite exibido no app instalado. No iPhone exigem iOS 16.4+ com o app instalado.
- **Orientação e zoom:** no celular instalado, o app prioriza a posição vertical e reduz o zoom acidental por gestos. No iPhone, que não permite travar a orientação do PWA, é exibida uma instrução ao girar o aparelho; recursos de acessibilidade do sistema continuam disponíveis. O site no navegador e o app no computador não são afetados.

Arquivos principais: `ngsw-config.json` (cache do service worker, ativo apenas no build de produção), `public/manifest.webmanifest`, `public/icons/` e os headers de cache em `vercel.json`. Para testar localmente: `ng build` e sirva `dist/louvorhub/browser` em `http://localhost` (o service worker exige HTTPS ou localhost).

> **Reversão de emergência:** para desativar o service worker em todos os aparelhos, publique o `safety-worker.js` gerado no build como `ngsw-worker.js`.

Plano e decisões: [docs/futuro/app-instalavel-pwa.md](docs/futuro/app-instalavel-pwa.md).

---

## 🧪 Testes

```bash
# Testes unitários
ng test

# Testes e2e
ng e2e
```

---

---

## 🇺🇸 English Version

<a name="english-version"></a>

Frontend of the **LouvorHub** church worship management system, built with **Angular 19** (standalone components).

---

## 🚀 Tech Stack

| Technology | Version | Description |
|------------|---------|-------------|
| **Angular** | 19.2 | SPA framework with standalone components |
| **TypeScript** | ~5.7 | Main language |
| **RxJS** | ~7.8 | Reactive programming |
| **Angular Router** | — | Routing with lazy loading |
| **Reactive Forms** | — | Reactive form handling |
| **HttpClient** | — | API communication |
| **SCSS** | — | Styling |
| **Jasmine / Karma** | — | Unit testing |

---

## ⚙️ Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

Edit `src/environments/environment.ts`:

```ts
export const environment = {
  production: false,
  apiUrl: 'http://localhost:3000/api'
};
```

### 3. Start development server

```bash
ng serve
```

Open: `http://localhost:4200`

### 4. Production build

```bash
ng build
```

Build artifacts are output to the `dist/` folder.

---

## 📁 Project Structure

```
src/
├── app/
│   ├── app.routes.ts         # Route definitions
│   ├── app.config.ts         # Global config (interceptors, etc.)
│   ├── layout/
│   │   ├── main-layout/      # Main layout with sidebar and topbar
│   │   ├── sidebar/          # Side navigation with role-based items
│   │   └── topbar/           # Top bar with notification badge
│   ├── pages/
│   │   ├── login/            # Login, register, and password recovery
│   │   ├── verificar-email/  # Email verification
│   │   ├── home/             # Dashboard with stats
│   │   ├── repertorios/      # Repertoire listing
│   │   ├── nova-escala/      # "Nova escala" wizard (4 steps, sheets, store and automatic generation)
│   │   ├── gerar-mes/        # Generate a whole month of schedules at once
│   │   ├── cadastro-repertorio/  # Classic repertoire form (fallback)
│   │   ├── repertorio-detail/    # View repertoire
│   │   ├── status-confirmacoes/  # Confirmation status per musician
│   │   ├── aprovacoes/       # Approval workflow (Pastor/ADM)
│   │   ├── musicas/          # Song catalog (admin)
│   │   ├── cadastro-musica/  # Create/edit song
│   │   ├── notificacoes/     # Notification center
│   │   ├── gestao-igrejas/   # Church and member management
│   │   ├── gestao-cultos/    # Worship service types
│   │   ├── calendario/       # Calendar view
│   │   └── meu-perfil/       # User profile
│   ├── services/             # API communication services
│   ├── guards/               # Route guards (auth, profile)
│   ├── data/                 # TypeScript models and interfaces
│   └── pipes/                # Custom pipes (TomDisplay)
└── environments/
    ├── environment.ts
    └── environment.prod.ts
```

---

## 🗺️ Application Routes

| Route | Component | Protected | Required Role |
|-------|-----------|-----------|---------------|
| `/login` | LoginComponent | ❌ | — |
| `/verificar-email` | VerificarEmailComponent | ❌ | — |
| `/instalar` | InstalarComponent | ❌ | — |
| `/inicio` | HomeComponent | ✅ | Any |
| `/repertorios` | RepertoriosComponent | ✅ | Any |
| `/repertorios/novo` | NovaEscalaComponent (wizard) | ✅ | ADM / Pastor / Ministro |
| `/repertorios/novo-classico` | CadastroRepertorioComponent (classic form) | ✅ | ADM / Pastor / Ministro |
| `/repertorios/gerar-mes` | GerarMesComponent | ✅ | ADM / Pastor / Ministro |
| `/repertorios/:id/editar` | NovaEscalaComponent (wizard) | ✅ | ADM / Pastor / Ministro |
| `/repertorios/:id/editar-classico` | CadastroRepertorioComponent (classic form) | ✅ | ADM / Pastor / Ministro |
| `/repertorios/:id` | RepertorioDetailComponent | ✅ | Any |
| `/repertorios/:id/confirmacoes` | StatusConfirmacoesComponent | ✅ | Any |
| `/musicas` | MusicasComponent | ✅ | ADM / Pastor / Ministro |
| `/musicas/nova` | CadastroMusicaComponent | ✅ | ADM / Pastor / Ministro |
| `/musicas/:id/editar` | CadastroMusicaComponent | ✅ | ADM / Pastor / Ministro |
| `/notificacoes` | NotificacoesComponent | ✅ | Any |
| `/aprovacoes` | AprovacoesComponent | ✅ | Any |
| `/igrejas` | GestaoIgrejasComponent | ✅ | Any |
| `/cultos` | GestaoCultosComponent | ✅ | Any |
| `/calendario` | CalendarioComponent | ✅ | Any |
| `/meu-perfil` | MeuPerfilComponent | ✅ | Any |

---

## 🔐 Authentication & Security

- JWT token stored in `localStorage` (`louvorhub_token`)
- **authInterceptor**: injects the token in all requests and auto-logs out on `401` responses
- **authGuard**: redirects unauthenticated users to `/login`
- **musicaAdminGuard**: restricts song catalog to `ADM`, `Pastor`, and `Ministro`
- **perfilGuard**: generic factory guard for role-based access control

---

## 👥 Roles & Access

| Profile | Access |
|---------|--------|
| `ADM` | Administrator — full access |
| `Pastor` | Repertoire approval |
| `Ministro` | Repertoire creation and editing |
| `Musico` | Escalations and confirmations |
| `Cantor` | Escalations and confirmations |

---

## ✨ Features by Page

### 🏠 Home (Dashboard)
- Personal statistics cards (services, confirmed songs, repertoires)
- List of upcoming escalations

### 📋 Repertoires
- Listing with **Upcoming** and **Past** tabs
- Search by name/type
- To delete a schedule, open its details, select **Excluir escala** next to **Editar**, and confirm. Available to administrators, pastors and worship leaders; songs stay in the library.
- Pagination
- Create and edit through the **Nova escala** wizard (`/repertorios/novo`), in 4 steps:
  1. **Details**: service (the date is suggested from its registered weekdays), times, colour palette, notes and attendance request
  2. **Songs**: list in service order; the moment (Abertura, Adorações, Ofertório, Solo, Apelo, Pós Ceia, Distribuição, EBD, Pré-culto, Encerramento) is suggested from the song type and becomes the block; key per song
  3. **Team**: the same team for every song (one tap per person) or a team per song; people who are unavailable or already scheduled that day are flagged
  4. **Review**: automatic checklist (unavailable people, songs without a team, recently played songs…) and submission to the pastor's approval
- When opened, the wizard offers **start from scratch**, **copy a previous schedule** (team, palette, times and, optionally, songs), **generate automatically** and **generate the whole month**
- The draft is kept on the device; editing a schedule only notifies the people affected and keeps the answers of those who did not change
- Song not in the library: **Nova música** opens "Adicionar música" (gospel catalog, manual entry, medley or spreadsheet) already searching for the typed term; when done, **Voltar à escala** resumes the wizard where it stopped, with the saved songs added to the end of the list
- The classic form is kept as a fallback at `/repertorios/novo-classico` and `/repertorios/:id/editar-classico` ("Prefere o formulário clássico?" link)
- **Automatic generation**: suggests songs and a team from the history (rotation, balance or keep-the-base strategies), shows the reason for each pick, allows "Trocar" (swap) with alternatives and "Gerar outra sugestão" (another suggestion). Nothing is saved until it is submitted
- **Generate the month** (`/repertorios/gerar-mes`): suggests the schedules for every date of a service in the month, in sequence (each date takes the previous ones into account); tick the ones to submit or use "Revisar" to adjust a date in the wizard
- Approval workflow: draft → submission → approval/rejection (the pastor still publishes)
- Detail view with confirmation risk indicators, colour palette and **attendance**: each scheduled person confirms or declines (with a reason); the minister follows up, reminds pending people and replaces who declined

### 🎵 Songs (Admin)
- Catalog grouped alphabetically
- Full-text search (title, artist, key)
- Song usage history viewer
- Registration with: male/female keys, BPM, types, tags, links (YouTube / Spotify), notes

### ✅ Confirmations
- Per-musician view with statuses: `conhece`, `nao_conhece`, `pendente`
- Risk indicators: `ok` / `atencao` / `critico`

### 🔔 Notifications
- 30-second polling
- Unread badge in the topbar
- Mark individual or all as read
- Types: escalation, service reminder, repertoire change/approval/rejection, pending confirmation

### ⛪ Church Management
- Full church CRUD
- Member management with role assignment

### 📅 Worship Service Types
- Register service types with start and end times and the **weekdays** they happen on (they suggest the date of a new schedule and feed "Generate the month")

### 🗓️ Calendar
- Monthly view of scheduled services

### 👤 My Profile
- Edit name, function, ministry, avatar
- Select up to 11 instruments
- **"Não poderei tocar"**: unavailability periods (travel, holidays…) that apply to every church; whoever builds the schedules sees the warning (and the reason) when scheduling
- Change password
- Personal statistics display

---

## 🛠️ Services

| Service | Responsibility |
|---------|----------------|
| `AuthService` | Login, register, logout, password reset and change |
| `RepertorioService` | Repertoire CRUD and approval flow |
| `MusicaService` | Song CRUD, search, tags, keys, instruments, history |
| `EscalacaoService` | Escalations, song confirmations and **attendance** (answer, replace, remind) |
| `NotificacaoService` | List, count, and mark notifications |
| `UsuarioService` | Profile, statistics, and user listing |
| `IgrejaService` | Church and member CRUD |
| `DashboardService` | Dashboard statistics and escalations |
| `TiposCultoService` | Worship service type CRUD (with weekdays) |
| `IndisponibilidadeService` | The user's unavailability periods and members' availability on a date |
| `EscalaGeracaoService` | Automatic generation: parameters, suggestion for one date, suggestion for the month and saved defaults |
| `MockApiService` | Service aggregator facade for components |
| `ThemeService` | Theme management |
| `PwaInstallService` | Platform/installed-mode detection and install dialog (`beforeinstallprompt`) |
| `PwaUpdateService` | Detects newly deployed versions ("Update" prompt) |
| `PushNotificationService` | Enables/disables push notifications and navigates on notification click |

---

## 📱 Installable app (PWA)

The system can be installed on phones (Android and iOS) and desktops straight from the website, with no app stores and no cost. The link to share is **`/instalar`** (e.g. `https://louvor-hub.vercel.app/instalar`).

- **Android / Chrome / Edge:** **Instalar app** button (Chrome installs a WebAPK that shows up with the phone's apps).
- **iPhone / iPad:** Safari → **Share** → **Add to Home Screen**. The installed app does not share the login with Safari.
- **Updates:** every Vercel deploy creates a new version; the app shows a **new version available → Update** prompt.
- **Offline:** the app opens without internet (cached shell), but data still comes from the API.
- **Push notifications:** enabled in **Meu Perfil → Notificações no celular** or through the prompt shown in the installed app. On iPhone they require iOS 16.4+ with the app installed.
- **Orientation and zoom:** on installed phones, the app prefers portrait and reduces accidental gesture zoom. On iPhone, where PWAs cannot lock orientation, a prompt asks the user to rotate the phone back; system accessibility features remain available. The website in a browser and the desktop app are unaffected.

Key files: `ngsw-config.json` (service worker caching, production builds only), `public/manifest.webmanifest`, `public/icons/` and the cache headers in `vercel.json`. To test locally: run `ng build` and serve `dist/louvorhub/browser` on `http://localhost` (service workers require HTTPS or localhost).

> **Emergency rollback:** to disable the service worker on every device, deploy the build's `safety-worker.js` as `ngsw-worker.js`.

Plan and decisions: [docs/futuro/app-instalavel-pwa.md](docs/futuro/app-instalavel-pwa.md).

---

## 🧪 Testing

```bash
# Unit tests
ng test

# End-to-end tests
ng e2e
```
