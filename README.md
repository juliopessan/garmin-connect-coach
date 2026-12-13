# ⌚ Garmin Coach

**Um treinador pessoal com IA que lê os seus dados do Garmin Connect e conversa com você sobre o treino.**

Sono, HRV, Body Battery, frequência cardíaca de repouso e atividades viram um painel de
prontidão e carga de treino. Um coach (Claude) responde perguntas como *"estou treinando demais?"*
ou *"monte meu treino de amanhã"*, sempre consultando os números antes de opinar.

🔗 **Produção:** https://garmin-connect-coach.vercel.app

---

## ✨ O que ele faz

| | |
|---|---|
| 📅 **Plano semanal adaptativo** | Monta 7 dias pelo seu objetivo e volume real; todo dia, se houver fadiga, o treino forte vira leve, com o motivo |
| ❓ **"Por quê?" em cada número** | Toque num card para ver a conta, as parcelas e a tendência; o app avisa quando os dados se contradizem |
| ☀️ **Briefing matinal** | Resumo do dia com o treino, como notificação no celular (grátis, sem conta) e no topo do painel |
| 🍎 **Apple Health** | Pelo app Atalhos do iPhone, sem instalar nada; mesclado com o Garmin sem duplicar |
| 🟢 **Prontidão do dia** | Nota de 0 a 100 combinando sono, Body Battery e HRV, com penalidade se a carga estiver alta |
| ⚖️ **Carga de treino (ACWR)** | Relação entre a carga dos últimos 7 dias e a dos últimos 28; zona segura entre 0,8 e 1,3 |
| 📈 **Gráfico de 28 dias** | Carga diária (TRIMP) interativa |
| 💬 **Coach com IA** | Chat com Claude Haiku 5.5 que consulta seus dados por ferramentas e explica o "porquê" com números, com respostas formatadas (negrito, listas, tabelas) |
| 📍 **GPS do celular** | Grava corridas pelo navegador, para pulseiras sem GPS (ex.: Cirqa Band) |
| 🔄 **Sincronização automática** | GitHub Actions puxa os dados do Garmin Connect de hora em hora, e o botão **↻ Sincronizar Garmin** busca na hora |
| 🔒 **Protegido por senha** | Login com senha única; na Vercel, sem senha configurada, o app fica fechado |
| 🎞️ **Interface animada** | Motion (Framer Motion), verbos giratórios enquanto o coach pensa, e respeito a "reduzir movimento" |

Sem dados sincronizados, o app roda em **modo demo** com 6 semanas de dados simulados.

---

## 🧭 Como funciona

```
                   (seu computador, uma vez)
                   sync/garmin_login.py ──── sessão ───┐
                                                       ▼
 Garmin Connect ◀── sync/garmin_sync.py ──▶ POST /api/ingest ──▶ SQLite (Turso)
                   (GitHub Actions, 1x/hora)                         │
                                                                     │
 Celular (GPS) ─────────────────────────▶ POST /api/activities ──────┤
                                                                     ▼
                                              Painel + Coach (Claude via AI Gateway)
```

- **Banco:** SQLite. Em desenvolvimento, um arquivo em `.data/coach.db`; em produção, o
  [Turso](https://turso.tech) (SQLite hospedado), porque o disco das funções da Vercel é apagado a cada reinício.
- **Garmin:** acesso pessoal pela biblioteca
  [`garminconnect`](https://github.com/cyberjunky/python-garminconnect), com o seu login.
- **Sessão:** a senha do Garmin **nunca sai do seu computador**. O app guarda só a sessão (tokens),
  e o sincronizador grava de volta a versão renovada a cada execução.
- **IA:** Claude Haiku 5.5 com o [AI SDK](https://ai-sdk.dev), pelo
  [Vercel AI Gateway](https://vercel.com/docs/ai-gateway) ou direto pela API da Anthropic.

> ⚠️ **Acesso não oficial.** A `garminconnect` não é autorizada pela Garmin e vai contra os
> termos de uso dela. Use só com a sua própria conta. Ela pode parar de funcionar quando a Garmin
> mudar o login; normalmente a correção é atualizar a versão em `sync/requirements.txt`.

---

## 🚀 Colocando no ar

### 1. Banco de dados (Turso)
Na Vercel: **Storage → Marketplace → Turso → Connect** ao projeto.
Isso cria `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN`. As tabelas são criadas sozinhas no primeiro acesso.

### 2. Variáveis de ambiente (Vercel → Settings → Environment Variables)

| Variável | Obrigatória | Para quê |
|---|---|---|
| `APP_PASSWORD` | ✅ | Senha do painel (mínimo 12 caracteres). **Sem ela o app fica fechado** |
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | ✅ | Banco (criadas pelo passo 1) |
| `INGEST_SECRET` | ✅ | Senha do sincronizador. Gere com `openssl rand -hex 32` (mínimo 24 caracteres) |
| `ANTHROPIC_API_KEY` | ⚠️ um dos dois | Chat do coach direto pela Anthropic (tem prioridade) |
| *(AI Gateway)* | ⚠️ um dos dois | Na Vercel autentica sozinho, mas exige **cartão cadastrado** no AI Gateway, mesmo para os créditos gratuitos. Localmente: `AI_GATEWAY_API_KEY` |
| `APP_URL` | ✅ | `https://garmin-connect-coach.vercel.app` |
| `GITHUB_SYNC_TOKEN` | — | Botão "Sincronizar Garmin" (veja o passo 6) |
| `ATHLETE_TZ` | — | Seu fuso (padrão `America/Sao_Paulo`) |
| `BRIEFING_HOUR` | — | Hora do briefing (padrão 7) |
| `COACH_MODEL` | — | Modelo do coach (padrão: Claude Haiku 5.5). Ex.: `anthropic/claude-sonnet-5.5` |
| `GARMIN_DEMO` | — | `1` força o modo demo |

Depois de mudar variáveis, faça **Redeploy**: elas só valem a partir do deploy seguinte.

### 3. Secrets do GitHub (Settings → Secrets and variables → Actions)
- `APP_URL`: a mesma URL acima
- `INGEST_SECRET`: **o mesmo valor** usado na Vercel

### 4. Conectar a conta Garmin (pelo app)
Entre no app e clique em **🔗 Conectar Garmin** no topo. Informe e-mail e senha do Garmin Connect
e, se você usa verificação em duas etapas, o código que a Garmin enviar.
O app faz o login numa função Python (`api/garmin_login.py`), guarda só a sessão (tokens) no banco
e, se o botão de sincronizar estiver configurado (passo 6), já importa os últimos 28 dias.
A senha não é salva nem registrada em lugar nenhum.

**Plano B (pelo terminal do seu computador)**, se a Garmin recusar o login vindo do servidor:
```bash
git clone https://github.com/juliopessan/garmin-connect-coach.git
cd garmin-connect-coach/sync
python3 -m pip install -r requirements.txt
APP_URL=https://garmin-connect-coach.vercel.app INGEST_SECRET=<o mesmo segredo da Vercel> python3 garmin_login.py
```

### 5. Primeira sincronização
Se conectou pelo app com o botão configurado, ela já começou sozinha. Senão:
GitHub → **Actions → Garmin sync → Run workflow**, com `28` dias.
Depois ele roda sozinho a cada hora (minuto 17, UTC), sincronizando os últimos 3 dias.

### 6. Botão "Sincronizar Garmin" (opcional)
Para buscar os dados na hora, pelo próprio app:
1. GitHub → **Settings → Developer settings → Fine-grained tokens → Generate new token**
2. *Repository access:* **Only select repositories** → este repositório
3. *Permissions → Repository → Actions:* **Read and write** (nenhuma outra)
4. Salve o token como `GITHUB_SYNC_TOKEN` na Vercel e faça redeploy

O botão dispara o workflow, mostra o progresso e atualiza o painel quando os dados chegam
(normalmente em 30 s a 2 min, o tempo de o GitHub subir a máquina).

---

## 💻 Desenvolvimento local

```bash
cp .env.example .env.local     # preencha o que for usar
npm install
npm run dev                    # http://localhost:3000
```

Sem `TURSO_DATABASE_URL`, o banco é um arquivo SQLite em `.data/coach.db`.
Para testar o chat sem gastar com IA: `COACH_MODEL=mock npm run dev` (respostas roteirizadas; nunca ativo na Vercel).
Para testar a sincronização contra o app local:

```bash
cd sync
APP_URL=http://localhost:3000 INGEST_SECRET=<o mesmo do .env.local> python garmin_login.py
APP_URL=http://localhost:3000 INGEST_SECRET=<...> SYNC_DAYS=7 python garmin_sync.py
```

Scripts: `npm run dev` · `npm run build` · `npm run lint`

---

## 🔌 API

| Rota | Método | Autenticação | O que faz |
|---|---|---|---|
| `/api/ingest` | `POST` | `Bearer INGEST_SECRET` | Recebe `dailies`, `sleeps`, `hrv` e `activities` (upsert, sem duplicar) |
| `/api/ingest/session` | `GET` `PUT` `DELETE` | `Bearer INGEST_SECRET` | Lê, grava ou apaga a sessão do Garmin Connect |
| `/api/login`, `/api/logout` | `POST` | — | Entra (senha) e sai |
| `/api/activities` | `POST` | sessão | Salva uma atividade gravada pelo GPS do celular |
| `/api/chat` | `POST` | sessão | Conversa com o coach (stream do AI SDK) |
| `/api/sync` | `GET` `POST` | sessão | Estado da sincronização / dispara o workflow agora |
| `/api/plan` | `GET` `POST` `DELETE` | sessão | Plano da semana (com ajustes do dia) / cria / apaga |
| `/api/health/apple` | `POST` | `Bearer` token do Atalho | Recebe o resumo diário do Apple Health |
| `/api/health/apple/token` | `GET` `POST` `DELETE` | sessão | Estado / gera token novo / desconecta |
| `/api/briefing` | `GET` | sessão, token do Atalho ou `INGEST_SECRET` | Briefing do dia (JSON ou `?format=text`) |
| `/api/briefing/dispatch` | `POST` | `INGEST_SECRET` | Envia o briefing (uma vez por dia; `?force=1` para testar) |
| `/api/push/subscribe` | `GET` `POST` `DELETE` | sessão | Registra o aparelho para notificações |
| `/api/garmin/connect` | `POST` `DELETE` | sessão | Conecta a conta Garmin (e-mail, senha e código) / desconecta |
| `/api/garmin_login` | `POST` | `Bearer INGEST_SECRET` | Função Python que faz o login na Garmin (só o servidor chama) |
| `/api/auth/garmin/*`, `/api/garmin/webhook/*` | | | API **oficial** da Garmin (opcional, veja abaixo) |

---

## 📅 Plano semanal adaptativo

- Escolha objetivo (base, 5 km, 10 km, meia, maratona), dias por semana e dia do longão, no painel ou pedindo ao coach.
- O volume parte da média das últimas 4 semanas (+5%, ou mantém se o ACWR passar de 1,3).
  Se os dias pedidos não couberem com segurança, o plano usa menos dias e explica.
- Treinos fortes nunca caem em dias seguidos, nem na virada da semana.
- **Ajuste diário (só reduz carga):** com prontidão, HRV, sono ou ACWR indicando fadiga, o treino
  forte de hoje vira leve, regenerativo ou descanso, e o longão é encurtado. O motivo aparece com os números.
- Depois de 7 dias, o próximo plano é gerado sozinho, com o volume recalculado pelo que você treinou.

## 🍎 Apple Health (app Atalhos)

O Apple Health não tem API na web; os dados saem do iPhone por um **Atalho** que roda todo dia.
No app: **Fontes de dados → Configurar Apple Health** gera o token (mostrado uma vez) e mostra o passo a passo.

- Envia: passos, FC de repouso, HRV, sono, energia ativa e, opcionalmente, treinos.
- Mesclagem: o Garmin tem prioridade, e o Apple completa o que faltar.
- HRV: Apple (SDNN) e Garmin (RMSSD) usam escalas diferentes, então a base usa só a fonte mais recente.
- Treinos repetidos (mesmo horário, duração parecida) contam uma vez só.
- O Apple Health não tem score de sono: o app estima pela duração e mostra "estimado".

## ☀️ Briefing matinal

- Card "Bom dia" no topo do painel, com prontidão, sono, HRV, treino do dia (e ajuste) e alertas.
- **Notificação no celular** (Web Push, grátis): toque em "Receber todo dia às 7h".
  No iPhone, instale antes: Compartilhar → **Adicionar à Tela de Início**, e ative pelo app instalado.
- Enviado uma vez por dia pelo workflow do GitHub Actions, a partir de `BRIEFING_HOUR` (padrão 7h, fuso `ATHLETE_TZ`).
- Plano B no iPhone: um Atalho pode buscar `GET /api/briefing?format=text` (com o token do Apple Health) e mostrar como notificação.

## 🔒 Segurança

- **Senha única** (`APP_PASSWORD`) protege páginas e APIs. A sessão é um cookie `HttpOnly`
  assinado (HMAC) que vale 30 dias. Trocar a senha derruba todas as sessões.
- **Fechado por padrão na Vercel:** sem `APP_PASSWORD` (ou com menos de 12 caracteres), ninguém entra.
- `src/proxy.ts` barra tudo sem sessão. As rotas sensíveis conferem a sessão de novo (defesa em profundidade).
- Ficam de fora do login só as rotas com autenticação própria: `/api/ingest` (`INGEST_SECRET`)
  e `/api/garmin/webhook` (API oficial).
- Senha errada leva ~0,8 s para responder, o que torna a tentativa e erro lenta.

## 📐 As métricas

- **Carga (TRIMP):** minutos × intensidade relativa da FC (TRIMP de Banister simplificado).
- **ACWR:** carga média dos últimos 7 dias ÷ média dos últimos 28. Só é calculado com **21 dias ou mais de histórico**;
  antes disso aparece como "precisa de 21 dias", para não gerar alarmes falsos.
- **Prontidão:** 35% sono + 35% Body Battery + 30% HRV (comparado com a sua média).
  ACWR acima de 1,3 tira até 30 pontos.

São heurísticas transparentes para orientar o treino, **não diagnóstico médico**. O coach é instruído a recomendar
um profissional diante de dor ou sintomas.

---

## 🗂️ Estrutura

```
api/
  garmin_login.py        função Python da Vercel: login no Garmin (botão "Conectar Garmin")
sync/
  garmin_login.py        plano B: login pelo terminal (com MFA) e envio da sessão ao app
  garmin_sync.py         baixa os dados do Garmin Connect e envia para /api/ingest
.github/workflows/
  garmin-sync.yml        agenda a sincronização (de hora em hora)
src/
  proxy.ts               exige login em todo o app
  app/
    login/               tela de senha
    page.tsx             painel
    gravar/              gravador de GPS do celular
    api/ingest/          entrada do sincronizador (protegida)
    api/chat/            coach com ferramentas sobre os seus dados
  components/
    Dashboard.tsx, Chat.tsx, Header.tsx
    motion/              SpinningVerbs, ReadinessRing, LoadChart, AnimatedNumber
  lib/
    store.ts             SQLite (libSQL/Turso)
    auth.ts              senha e sessão assinada
    data.ts              escolhe dados reais ou demo
    coach/metrics.ts     TRIMP, ACWR, prontidão
    coach/model.ts       escolhe a IA (Anthropic direto ou AI Gateway) e traduz erros
    coach/plan.ts        plano semanal e ajuste diário (regras testáveis, sem IA)
    coach/explain.ts     "por quê?" de cada métrica e detector de contradições
    coach/briefing.ts    briefing matinal
    apple-health.ts      recebimento do Atalho, mesclagem e deduplicação
    push.ts              notificações Web Push (chaves geradas e guardadas no banco)
    garmin/              tipos, dados demo e cliente da API oficial
```

---

## 🛠️ Problemas comuns

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| Workflow: *"O app recusou o INGEST_SECRET (401)"* | Segredo diferente na Vercel e no GitHub, ou sem redeploy | Igualar os dois valores e fazer redeploy |
| Workflow: *"O app ainda não tem sessão"* | Conta não conectada (ou o banco mudou) | Clicar em **Conectar Garmin** |
| Workflow: *"Sessão do Garmin expirada"* | Tokens revogados ou login da Garmin mudou | Conectar de novo; se persistir, atualizar `garminconnect` |
| Tela "Acesso fechado" | `APP_PASSWORD` não definida na Vercel | Definir (mínimo 12 caracteres) e fazer redeploy |
| Botão: *"Botão não configurado"* | Falta `GITHUB_SYNC_TOKEN` | Passo 6 |
| Botão: *"não tem permissão para disparar Actions"* | Token sem *Actions: Read and write* ou de outro repositório | Gerar o token de novo (passo 6) |
| Botão: *"Conta Garmin ainda não conectada"* | Sessão do Garmin não enviada | Clicar em **Conectar Garmin** |
| Conectar: *"A Garmin recusou a conexão vinda do servidor"* | A Garmin bloqueou o login a partir do datacenter | Tentar mais tarde ou usar o plano B (passo 4) |
| Conectar: *"Função de login não encontrada"* | Deploy sem a função Python | Conferir `api/garmin_login.py` e `requirements.txt` na raiz |
| Painel continua em modo demo | Nenhuma sincronização chegou | Ver o log do workflow no GitHub Actions |
| Dados somem depois de um tempo | Turso não conectado (o app caiu no `/tmp`) | Conectar o Turso (passo 1) |
| Chat: *"pede um cartão cadastrado"* | AI Gateway exige cartão para os créditos gratuitos | Cadastrar cartão no AI Gateway **ou** definir `ANTHROPIC_API_KEY` |
| Chat: *"a chave da IA foi recusada"* | Chave inválida ou expirada | Conferir `ANTHROPIC_API_KEY` / `AI_GATEWAY_API_KEY` |

---

## 🧩 API oficial da Garmin (opcional)

Se um dia você tiver acesso ao **Garmin Connect Developer Program** (exige aprovação como empresa),
o código para isso já existe: OAuth 2.0 com PKCE, webhooks de push da Health API e envio de treinos ao
relógio pela Training API. Basta definir `GARMIN_CLIENT_ID` e `GARMIN_CLIENT_SECRET` e cadastrar no portal:

- Redirect URI: `{APP_URL}/api/auth/garmin/callback`
- Push: `{APP_URL}/api/garmin/webhook/{dailies|sleeps|hrv|activities}`

Confira os endpoints em `src/lib/garmin/config.ts` com a documentação que a Garmin fornecer.

---

## 🗺️ Próximos passos

- [ ] Enviar treinos do plano ao relógio pelo acesso pessoal (`garminconnect` também cria treinos)
- [ ] Gravação de GPS em segundo plano (PWA ou app nativo)
- [ ] Histórico do chat salvo no banco

---

Feito com Next.js 16, AI SDK 7, Claude Haiku 5.5, Motion, libSQL/Turso e Tailwind CSS.
