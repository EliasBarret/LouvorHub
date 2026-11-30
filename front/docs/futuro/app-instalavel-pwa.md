# RecPlay (LouvorHub) — App instalável no Android e iOS sem custo

> **Status:** Fases 1 e 2 implementadas. Pendentes: deploy (ver [seção 8](#8-implantação-e-divulgação)) e testes em aparelhos reais
> **Data:** Novembro de 2026
> **Abordagem:** PWA (Progressive Web App) instalável, distribuído pelo próprio site https://louvor-hub.vercel.app
> **Relação com documentos anteriores:** por restrição de custo, este plano substitui a publicação em lojas descrita em [migracao-capacitor-tecnico.md](./migracao-capacitor-tecnico.md) e [migracao-capacitor-produto.md](./migracao-capacitor-produto.md).

---

## 1. Objetivo e restrições

**Pedido:** transformar a aplicação em um app instalável em celulares Android e iOS, disponível para "download" no mesmo link da versão web.

**Restrições:**

| Restrição | Consequência |
|-----------|--------------|
| Sem custos extras (uso interno da igreja) | Nada de Apple Developer Program (US$ 99/ano), Google Play (US$ 25) ou Mac para gerar build iOS |
| Distribuição pelo link https://louvor-hub.vercel.app | Sem lojas de aplicativos |
| Mesma base de código | Reaproveitar o front Angular e a API NestJS existentes |

---

## 2. Diagnóstico do projeto atual

| Item | Situação encontrada | Impacto no plano |
|------|---------------------|------------------|
| Front | Angular 19.2 (standalone, builder `application`), deploy na Vercel com rewrite SPA em [vercel.json](../../vercel.json) | Suporte oficial a PWA via `@angular/pwa` / `@angular/service-worker` |
| Back | NestJS 11 + Prisma 7 na Railway, PostgreSQL (Supabase), CORS via `CORS_ORIGINS` | O PWA mantém a origem `louvor-hub.vercel.app` → **nenhuma mudança de CORS** (Capacitor exigiria `capacitor://localhost`) |
| Instalabilidade | Sem `manifest`, sem service worker, sem `apple-touch-icon`, sem `theme-color` | Hoje o site **não** é instalável |
| Identidade visual | Nome exibido "RecPlay"; logo `public/logo-recplay.png` 768×768 com fundo creme `#F4E7DC` (~1 MB) | Serve de base para os ícones; o PNG original é pesado e deve ganhar versão otimizada |
| Autenticação | JWT em `localStorage`, validade padrão de 7 dias (`JWT_EXPIRES_IN`) | No iOS o app instalado tem armazenamento separado do Safari (login uma vez dentro do app); com 7 dias o usuário relogará semanalmente |
| Notificações | Polling a cada 30 s ([notificacao.service.ts](../../src/app/services/notificacao.service.ts)); no back, **todas** as notificações (inclusive lembretes agendados) passam por `NotificacoesService.criar()` | Ponto único para integrar Web Push |
| Zone.js × polling | O `timer` do polling mantém o Angular "instável" | O registro padrão do service worker (`registerWhenStable:30000`) atrasaria 30 s → usar timeout menor |
| Layout | `height: 100vh` no layout, sidebar e login | Em navegadores mobile corta a parte de baixo da tela → usar `100dvh` |
| Ícones/fontes | Material Icons e Inter via Google Fonts (CDN) | Sem cache, os ícones viram texto quando offline → cachear no service worker |
| Vercel | Estáticos servidos com `Cache-Control: public, max-age=0, must-revalidate`; caminhos inexistentes retornam `index.html` (200) | Compatível com service worker; headers explícitos como garantia |
| Testes | Front sem specs (schematics com `skipTests`); back com Jest | Validação do front por build + testes manuais/automatizados no navegador; testes Jest para o push no back |

---

## 3. Alternativas avaliadas

| Critério | **PWA instalável** | APK Android (TWA/Capacitor) baixado do site | App nativo nas lojas (Capacitor) |
|----------|--------------------|---------------------------------------------|----------------------------------|
| Android | ✅ Chrome instala um **WebAPK** (aparece na gaveta de apps e nas configurações) | ✅ com "fontes desconhecidas" e alertas do Play Protect | ✅ |
| iPhone/iPad | ✅ "Adicionar à Tela de Início" | ❌ impossível | ✅ somente com conta paga |
| Custo | **R$ 0** | R$ 0 hoje; verificação de desenvolvedor (US$ 25) a partir de 2027 | US$ 99/ano (Apple) + US$ 25 (Google) + Mac |
| Distribuição pelo link | ✅ botão "Instalar" no próprio site | ✅ arquivo `.apk` (só Android) | ❌ lojas |
| Atualizações | Automáticas a cada deploy na Vercel | Conteúdo automático (TWA); casca exige reinstalar | Novo build + revisão da loja |
| Push com app fechado | ✅ Web Push (Android; iOS 16.4+ com app instalado) | ✅ | ✅ |
| Esforço/manutenção | Baixo | Médio (keystore, assetlinks, builds) | Alto |

**Por que não um app nativo no iPhone:** a Apple só permite instalar apps nativos fora da App Store com conta paga. Pela conta gratuita do Xcode o app expira em 7 dias e precisa de Mac e cabo em cada aparelho. Mesmo onde a Apple passou a aceitar lojas alternativas, a distribuição exige Apple Developer Program e notarização. **No iPhone, a única opção gratuita é o PWA.**

**Por que não um APK próprio no Android:** o Google está implantando a [verificação obrigatória de desenvolvedores](https://developer.android.com/developer-verification). Desde 30/09/2026 ela vale no Brasil para lojas participantes e, em 2027, se estende a todos os apps em aparelhos certificados, inclusive os baixados de sites. Sem verificação (US$ 25 ou conta de "distribuição limitada" restrita a ~50 aparelhos), cada membro teria de ativar um "fluxo avançado" (modo desenvolvedor, reinício e espera de 24 h), o que não é viável para a equipe. Já o WebAPK do PWA é gerado e assinado pelo próprio Chrome/Google, sem conta de desenvolvedor e sem "fontes desconhecidas".

### Decisão recomendada

**PWA instalável + Web Push**, distribuído pelo próprio link. Reaproveita 100% do código, custo zero, atualização automática e funciona também como app de desktop (Windows/macOS via Chrome/Edge).

### Limitações aceitas

- **iOS:** a instalação é manual (Safari → Compartilhar → "Adicionar à Tela de Início"), pois o iOS não oferece botão de instalação programático. Mitigação: página `/instalar` com passo a passo.
- **iOS:** push só funciona no app instalado na Tela de Início, iOS/iPadOS 16.4+, com permissão pedida a partir de um toque do usuário.
- **iOS:** o app instalado não compartilha login com o Safari, então é preciso entrar uma vez dentro do app.
- **Links de e-mail** (verificação/redefinição de senha) abrem no navegador. No Android, o WebAPK pode capturar links do domínio.
- **Offline:** o app abre sem internet (shell em cache), mas os dados continuam exigindo conexão, como no site atual.
- **Domínio:** o app instalado fica ligado à origem `louvor-hub.vercel.app`. Se o domínio mudar no futuro, os usuários precisarão reinstalar. **Definir o domínio definitivo antes de divulgar.**

---

## 4. Arquitetura proposta

```
Celular (Android / iOS / desktop)
└── App instalado (PWA, modo standalone) → https://louvor-hub.vercel.app
    ├── Service worker do Angular (ngsw-worker.js)
    │     cache do app shell · detecção de novas versões · recepção de push
    ├── Angular 19 (mesmo código atual)
    └── HTTPS → API NestJS (Railway) → PostgreSQL (Supabase)

Fase 2 — Push:
NotificacoesService.criar() → PushService (web-push + VAPID)
    → serviço de push do navegador (Google/Apple/Mozilla, gratuitos)
    → service worker → notificação no aparelho → toque abre o repertório
```

---

## 5. Plano de implementação

### Fase 1 — App instalável (front)

| # | Tarefa | Detalhes |
|---|--------|----------|
| 1.1 | Base PWA | `ng add @angular/pwa`: adiciona `@angular/service-worker` (alinhado ao `@angular/core` 19.2.x), `ngsw-config.json`, `manifest.webmanifest`, `provideServiceWorker` (só em produção) e tags no `index.html` |
| 1.2 | Manifest | `name`, `short_name` (nome na tela inicial), `description`, `id: "/"`, `start_url: "/"`, `scope: "/"`, `display: "standalone"`, `background_color: #F4E7DC` (splash combinando com o logo), `theme_color`, `lang: pt-BR`, ícones `any` e `maskable` e atalhos (Repertórios, Calendário, Notificações) |
| 1.3 | Ícones | Gerados a partir de `logo-recplay.png`: 192 e 512 px, maskable 192/512 com margem de segurança, `apple-touch-icon` 180 px opaco e badge monocromático para notificações; as telas passam a usar o ícone de 192 px em vez do PNG de 1 MB |
| 1.4 | `index.html` | `manifest`, `theme-color`, `apple-touch-icon`, `apple-mobile-web-app-title`, `apple-mobile-web-app-status-bar-style=default`, `description`, `<noscript>`; `crossorigin` nos links do Google Fonts para permitir cache |
| 1.5 | `ngsw-config.json` | Grupo `app` (prefetch: index, JS, CSS, manifest), `assets` (lazy: imagens/ícones) e `fonts` (Google Fonts). A API **não** é cacheada; os dados continuam sempre online |
| 1.6 | Registro do SW | `registerWhenStable:5000` para não esperar 30 s por causa do polling |
| 1.7 | Atualizações | `PwaUpdateService` (`SwUpdate`): aviso "Nova versão disponível — Atualizar", checagem ao voltar ao app e a cada 1 h, recarga automática em estado irrecuperável |
| 1.8 | Instalação | `PwaInstallService`: captura `beforeinstallprompt`/`appinstalled`, detecta modo standalone, iOS/iPadOS, Android e navegadores internos (Instagram, Facebook etc.) |
| 1.9 | Página pública `/instalar` | O "link de download" a divulgar. Mostra botão **Instalar** (Android/desktop Chromium), passo a passo ilustrado para iOS, alternativa pelo menu ⋮ no Android, alerta para abrir no Chrome/Safari quando estiver em navegador interno e o estado "app já instalado" |
| 1.10 | Pontos de entrada | Link "Instalar o app" na tela de login e item no menu lateral (somente quando não estiver instalado) |
| 1.11 | Polimento mobile | `100dvh` (com fallback `100vh`) no layout, sidebar e login; `theme-color` dinâmico no `ThemeService` (claro `#FFFFFF` / escuro `#191715`, cor da topbar); validar safe areas e zoom de inputs no iPhone |
| 1.12 | `vercel.json` | `Cache-Control: no-cache` explícito para `ngsw-worker.js`, `ngsw.json` e `manifest.webmanifest` |
| 1.13 | Documentação | Seção PWA no README do front |

> O Chrome só habilita o botão de instalação depois de um engajamento mínimo (um toque e 30 s na página). Enquanto isso, a página `/instalar` mostra as instruções pelo menu do navegador.

**Critérios de aceite da Fase 1**

- DevTools → Application → Manifest sem erros de instalabilidade.
- Android: instalar pelo botão; o app aparece na gaveta de apps e abre sem barra do navegador.
- iPhone: "Adicionar à Tela de Início"; o app abre em tela cheia com ícone e nome corretos.
- Novo deploy na Vercel → aviso de atualização no app instalado.
- Sem internet → o app abre (shell) e as telas exibem erro de conexão em vez de tela branca.

### Fase 2 — Notificações push (Web Push, gratuito)

O Web Push usa chaves **VAPID** geradas por nós e os serviços de push dos próprios navegadores. Não exige conta Firebase nem Apple Developer.

**Back (NestJS)**

| # | Tarefa | Detalhes |
|---|--------|----------|
| 2.1 | Dependência e chaves | `web-push`; chaves geradas uma vez (`npx web-push generate-vapid-keys`) e configuradas na Railway: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:`). Sem chaves, o push fica desativado e o resto do sistema segue normal |
| 2.2 | Banco | Model `InscricaoPush` (tabela `inscricoes_push`: `usuarioId`, `endpoint` único, `p256dh`, `auth`, `userAgent`, `criadoEm`) e migração SQL em `prisma/migrations/` (padrão do projeto), aplicada com `npx prisma migrate deploy` |
| 2.3 | Endpoints (JWT) | `GET /api/notificacoes/push/chave-publica`, `POST /api/notificacoes/push/inscricoes` (upsert por endpoint, reatribuído ao usuário logado), `DELETE /api/notificacoes/push/inscricoes` |
| 2.4 | Segurança | Validar `endpoint` (HTTPS + lista de hosts de push conhecidos: Google, Apple, Mozilla, Microsoft) para evitar SSRF; limites de tamanho nas chaves |
| 2.5 | Envio | `NotificacoesService.criar()` chama `PushService.enviarParaUsuario()` sem bloquear nem quebrar o fluxo. O payload segue o formato do service worker do Angular (`title`, `body`, `icon`, `badge`, `tag`, `data.onActionClick`), com URL de destino pela mesma regra do `getLinkNotificacao` do front. Inscrições expiradas (404/410) são removidas; TTL de 24 h; urgência alta para "Culto em 1 hora" |
| 2.6 | Testes | Jest do `PushService`: no-op sem VAPID, remoção em 404/410, rejeição de endpoint fora da lista |

**Front (Angular)**

| # | Tarefa | Detalhes |
|---|--------|----------|
| 2.7 | `PushNotificationService` | `SwPush`: suporte, permissão e estado; `ativar()` (permissão a partir de um toque → `requestSubscription` → POST); `desativar()`; no logout, `unsubscribe()` local (funciona mesmo com token expirado) + DELETE quando possível |
| 2.8 | Interface | Card "Notificações no celular" em Meu Perfil (Ativar/Desativar, com orientação "no iPhone, instale o app primeiro") e convite discreto após o login no app instalado |
| 2.9 | Clique na notificação | Abre ou foca o app direto na tela do repertório (`onActionClick` + `SwPush.notificationClicks` → Router) |
| 2.10 | Badge no ícone | `navigator.setAppBadge(naoLidas)` onde houver suporte (iOS 16.4+ instalado, desktop) |

O polling continua ativo para atualizar o contador com o app aberto e como alternativa quando o push não for permitido.

**Critério de aceite da Fase 2:** com o app fechado, escalar um músico → a notificação chega no Android e no iPhone (app instalado); o toque abre o repertório; inscrições canceladas ou expiradas somem do banco.

### Fase 3 (opcional, não recomendada agora) — APK Android via TWA

Empacotar o PWA em um `.apk` com Bubblewrap/PWABuilder, publicar `/.well-known/assetlinks.json` e o arquivo em `public/downloads/`. Só faz sentido se surgir uma necessidade real que o WebAPK não atenda, considerando a verificação de desenvolvedor do Google em 2027, a guarda da keystore e o fato de não atender iOS.

### Fora do escopo (evoluções futuras)

- Leitura offline de repertórios (cache das consultas da API), útil na igreja com sinal fraco. Exige limpar o cache no logout para proteger aparelhos compartilhados.
- Splash screens específicas do iOS (`apple-touch-startup-image`) e screenshots no manifest (instalação "rica" no Android).
- Sessão mais longa ou refresh token (ver riscos).

---

## 6. Arquivos alterados

**Fase 1 — front:** `package.json`/`package-lock.json` (`@angular/service-worker`), `angular.json` (`serviceWorker` no build de produção), `ngsw-config.json`, `public/manifest.webmanifest`, `public/icons/*` (gerados a partir de `logo-recplay.png`; o ícone de 192 px também substitui o logo de 1 MB nas telas), `src/index.html`, `src/app/app.config.ts`, `src/app/app.routes.ts`, `src/app/app.component.*`, `services/pwa-install.service.ts`, `services/pwa-update.service.ts`, `layout/pwa-update-banner/*`, `pages/instalar/*`, login, verificar-email, sidebar, main-layout, `theme.service.ts`, `vercel.json` e `README.md`.

**Fase 2 — back:** `package.json`/`package-lock.json` (`web-push` 3.6.x, CommonJS), `prisma/schema.prisma` (model `InscricaoPush` → tabela `inscricoes_push`), `prisma/migrations/20261130_add_inscricoes_push/migration.sql` (gerada com `prisma migrate diff`), `src/notificacoes/push.service.ts` (+ `push.service.spec.ts`), `src/notificacoes/dto/inscricao-push.dto.ts`, controller/service/module de notificações, `.env.example` e `README.md`.
**Fase 2 — front:** `services/push-notification.service.ts`, `layout/main-layout/push-convite/*` (convite no app instalado), `pages/meu-perfil/push-notification-card/*` (card inserido em Meu Perfil), `notificacao.service.ts` (badge no ícone) e sidebar (cancela o push do aparelho no "Sair").

---

## 7. Testes e validação

**Já validado localmente (build de produção servido em `localhost`):**

- Build do front e do back sem erros; 13 testes Jest passando (incluindo os novos do `PushService`); lint sem avisos nos arquivos novos.
- Chrome sem erros de instalabilidade nem de manifest; service worker registrado e controlando a página.
- Offline: com o servidor desligado, o app abre do cache com fontes, ícones e logo.
- Deploy simulado: o aviso "Nova versão do RecPlay disponível" aparece e "Atualizar" carrega a nova versão.
- Telas em viewport de celular: `/instalar` nas variantes iPhone, Android e navegador interno (Instagram), link na tela de login, item "Instalar app" no menu e card de push (tema claro e escuro).
- Modo app instalado: convite de push aparece e "Agora não" o dispensa; "Instalar app" some do menu; `/instalar` mostra "Você já está no app".
- **Push ponta a ponta (Edge):** ativação pelo card → inscrição registrada na API → envio pelo `PushService` do back via serviço de push da Microsoft (HTTP 201) → notificação exibida pelo service worker com título, texto e destino `/repertorios/42` → "Desativar" chama o DELETE.

**Pendente (aparelhos reais, após o deploy):**

1. Android (Chrome e Samsung Internet) e iPhone (Safari, iOS 16.4+): instalar, abrir em tela cheia, login, tema claro/escuro, ativar push, receber push com o app fechado e tocar na notificação.
2. Se for testar em um *preview* da Vercel, inclua temporariamente o domínio de preview em `CORS_ORIGINS` no back para o login funcionar.

---

## 8. Implantação e divulgação

**Ordem recomendada:**

1. **Chaves VAPID (uma única vez):** `cd back && npx web-push generate-vapid-keys`. Guarde a chave privada como segredo e nunca a versione.
2. **Railway:** crie `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT` (ex.: `mailto:contato@suaigreja.com.br`).
3. **Banco:** ✅ concluído em 30/11/2026. A migração `20261130_add_inscricoes_push` foi aplicada em produção. Antes disso foi preciso registrar como aplicadas as migrações antigas, que tinham sido executadas à mão pelo SQL Editor (detalhes no README do back).
4. **Back:** publique na Railway. O log deve mostrar `🔔 Web Push configurado`.
5. **Front:** publique na Vercel (merge na branch de produção).
6. **Teste** em um Android e em um iPhone (seção 7).
7. **Divulgue** https://louvor-hub.vercel.app/instalar nos grupos da igreja. Mensagem modelo:
   > *"O RecPlay agora pode ser instalado como aplicativo! Abra https://louvor-hub.vercel.app/instalar no Chrome (Android) ou no Safari (iPhone) e siga o passo a passo. Depois é só entrar com seu e-mail e senha e tocar em 'Ativar notificações'."*

> A Fase 1 funciona mesmo que o back ainda não tenha as chaves VAPID: nesse caso o card de push informa que as notificações ainda não foram configuradas no servidor.

**Plano de reversão:** se o service worker causar problemas, publicar o `safety-worker.js` do Angular no lugar do `ngsw-worker.js`. Isso remove o cache dos aparelhos sem ação do usuário.

---

## 9. Custos

| Item | Custo |
|------|-------|
| Front (Vercel), back (Railway) e banco (Supabase) | Já existentes, sem alteração |
| Distribuição pelo link (sem lojas) | R$ 0 |
| Web Push (VAPID + serviços de push dos navegadores) | R$ 0 |
| **Evitado:** Apple Developer (US$ 99/ano) + Google Play/Android Developer Console (US$ 25) + Mac para build iOS | — |

---

## 10. Riscos e mitigação

| Risco | Mitigação |
|-------|-----------|
| Usuários de iPhone não encontrarem "Adicionar à Tela de Início" | Página `/instalar` com passo a passo e mensagem modelo |
| iOS anterior ao 16.4 sem push | Notificações dentro do app (polling) continuam funcionando |
| Usuário preso em versão antiga | `SwUpdate` com aviso de atualização + plano de reversão |
| Permissão de push negada | Central de notificações e polling seguem ativos; reativação pelo Meu Perfil |
| Sessão expira em 7 dias e obriga novo login no app | Avaliar `JWT_EXPIRES_IN=30d` (só variável de ambiente) ou refresh token no futuro |
| Troca futura de domínio | Decidir o domínio definitivo antes da divulgação |

---

## 11. Estimativa

| Fase | Esforço estimado |
|------|------------------|
| Fase 1 — App instalável | 1 a 2 dias |
| Fase 2 — Push | 2 a 3 dias |
| Testes em aparelhos reais | 0,5 a 1 dia |

---

## Referências

- [Angular — Service workers e PWA](https://angular.dev/ecosystem/service-workers)
- [Angular — Push notifications](https://angular.dev/ecosystem/service-workers/push-notifications)
- [web.dev — Critérios de instalação](https://web.dev/articles/install-criteria)
- [WebKit — Web Push para web apps no iOS e iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
- [Android — Verificação de desenvolvedores](https://developer.android.com/developer-verification)
